import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import type { Request, Response } from 'express';
import { createServer } from './server.js';

const FRESHDESK_DOMAIN = process.env.FRESHDESK_DOMAIN;
if (!FRESHDESK_DOMAIN) {
  console.error('Error: FRESHDESK_DOMAIN environment variable is required.');
  console.error('Set it to your FreshDesk subdomain (e.g., "mycompany" for mycompany.freshdesk.com).');
  process.exit(1);
}

const PORT = parseInt(process.env.PORT ?? '3000', 10);
const HOST = process.env.HOST ?? '127.0.0.1';

const app = createMcpExpressApp({ host: HOST });

app.post('/mcp', async (req: Request, res: Response) => {
  // Extract API key from request headers
  const apiKey = req.headers['x-freshdesk-api-key'];
  if (!apiKey || typeof apiKey !== 'string') {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Missing X-FreshDesk-Api-Key header. Provide your FreshDesk API key.',
      },
      id: null,
    });
    return;
  }

  // Create a fresh server and transport per request (stateless mode)
  const server = createServer(FRESHDESK_DOMAIN, apiKey);

  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless — no session tracking
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);

    res.on('close', () => {
      transport.close();
      server.close();
    });
  } catch (error) {
    console.error('Error handling MCP request:', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
        },
        id: null,
      });
    }
  }
});

app.get('/mcp', (_req: Request, res: Response) => {
  res.writeHead(405).end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
      id: null,
    }),
  );
});

app.delete('/mcp', (_req: Request, res: Response) => {
  res.writeHead(405).end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
      id: null,
    }),
  );
});

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', domain: FRESHDESK_DOMAIN });
});

app.listen(PORT, HOST, () => {
  console.log(`FreshDesk MCP Server listening on ${HOST}:${PORT}`);
  console.log(`FreshDesk domain: ${FRESHDESK_DOMAIN}.freshdesk.com`);
  console.log(`MCP endpoint: http://${HOST}:${PORT}/mcp`);
});

process.on('SIGINT', () => {
  console.log('Shutting down...');
  process.exit(0);
});
