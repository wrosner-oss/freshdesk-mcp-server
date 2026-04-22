import express, { type RequestHandler } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  mcpAuthRouter,
  getOAuthProtectedResourceMetadataUrl,
} from '@modelcontextprotocol/sdk/server/auth/router.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import {
  FRESHDESK_DOMAIN,
  FRESHDESK_API_KEY,
  MCP_AUTH_TOKEN,
  MCP_SERVER_URL,
  PORT,
  HOST,
} from './constants.js';
import { SimpleOAuthProvider } from './oauth.js';
import { createServer } from './server.js';

if (!FRESHDESK_DOMAIN) {
  console.error('FRESHDESK_DOMAIN environment variable is required.');
  process.exit(1);
}
if (!FRESHDESK_API_KEY) {
  console.error('FRESHDESK_API_KEY environment variable is required.');
  process.exit(1);
}
if (!MCP_AUTH_TOKEN) {
  console.error('MCP_AUTH_TOKEN environment variable is required.');
  console.error('Generate one with: openssl rand -hex 32');
  process.exit(1);
}
if (!MCP_SERVER_URL) {
  console.error(
    'Warning: MCP_SERVER_URL not set — OAuth flow for Claude Desktop will not work correctly. ' +
      'Set MCP_SERVER_URL to the public HTTPS URL of this server.',
  );
}

const app = express();
// Trust one upstream proxy (Pangolin in front of this container).
// If exposed directly to the internet, remove this line — X-Forwarded-* becomes spoofable.
app.set('trust proxy', 1);
// JSON-RPC envelopes are small; cap well below anything a DoS amplifier would want.
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const issuerUrl = new URL(MCP_SERVER_URL || `http://localhost:${PORT}`);
const mcpServerUrl = new URL(`${issuerUrl.origin}/mcp`);
const persistPath = process.env.OAUTH_STATE_PATH || '/data/oauth-state.json';
const provider = new SimpleOAuthProvider(MCP_AUTH_TOKEN, 'Freshdesk MCP', persistPath);

// Auto-register unknown clients from the /authorize request so cached
// client_ids from Claude Desktop survive server restarts.
app.get('/authorize', (req, res, next) => {
  const clientId = req.query['client_id'] as string | undefined;
  const redirectUri = req.query['redirect_uri'] as string | undefined;
  if (clientId && redirectUri) {
    provider.ensureClient(clientId, redirectUri);
  }
  next();
});

app.use(
  mcpAuthRouter({
    provider,
    issuerUrl,
    resourceServerUrl: mcpServerUrl,
    scopesSupported: ['mcp'],
    resourceName: 'Freshdesk MCP',
  }),
);

app.post('/oauth/login', async (req, res) => {
  const { session_id, token } = req.body as {
    session_id?: string;
    token?: string;
  };
  if (!session_id || !token) {
    res.status(400).send('Missing session_id or token');
    return;
  }
  const result = await provider.handleLogin(session_id, token);
  if (result.success) {
    res.redirect(result.redirectUrl);
  } else {
    res
      .status(401)
      .send(
        `<html><body style="font-family:system-ui;max-width:400px;margin:80px auto;padding:0 20px">` +
          `<p style="color:red">${escapeHtml(result.error)}</p>` +
          `<a href="javascript:history.back()">Try again</a></body></html>`,
      );
  }
});

const mcpHandlers: RequestHandler[] = [
  requireBearerAuth({
    verifier: provider,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpServerUrl),
  }),
];

app.post('/mcp', ...mcpHandlers, async (req, res) => {
  const server = createServer(FRESHDESK_DOMAIN, FRESHDESK_API_KEY);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('Error handling MCP request:', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', domain: FRESHDESK_DOMAIN });
});

app.listen(PORT, HOST, () => {
  console.log(`Freshdesk MCP server listening on http://${HOST}:${PORT}`);
  console.log(`  Freshdesk domain: ${FRESHDESK_DOMAIN}.freshdesk.com`);
  console.log(`  Public URL:       ${MCP_SERVER_URL || '(not set)'}`);
  console.log(`  MCP endpoint:     http://${HOST}:${PORT}/mcp`);
});

process.on('SIGINT', () => {
  console.log('Shutting down...');
  process.exit(0);
});
