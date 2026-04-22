# Freshdesk MCP — OAuth Architecture Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rearchitect Freshdesk MCP to mirror the Grafana MCP pattern — single public HTTPS `/mcp` endpoint gated by `MCP_AUTH_TOKEN`, reachable by Claude Code (direct Bearer) and Claude Desktop (OAuth flow), deployed as a Portainer stack.

**Architecture:** Replace header-per-request key passthrough with a single server-side service account (`FRESHDESK_API_KEY`). Access to the MCP itself is gated by a shared `MCP_AUTH_TOKEN`; a `SimpleOAuthProvider` wraps that token so Claude Desktop can complete a browser OAuth dance while Claude Code continues to send the token directly in `Authorization: Bearer ...`. OAuth state persists to a Docker volume.

**Tech Stack:** Node 22, TypeScript 5.7, `@modelcontextprotocol/sdk ^1.26.0`, Express 4, Zod 3, Docker, Portainer, Pangolin.

**Spec:** [`docs/superpowers/specs/2026-04-22-freshdesk-mcp-oauth-architecture-design.md`](../specs/2026-04-22-freshdesk-mcp-oauth-architecture-design.md)
**Reference implementation:** `/Users/wrosner/Projects/grafana-mcp`

---

## Before you start

### Working directory

Do this work on a feature branch (or in a worktree). Do not merge to `main` until Task 10 passes end-to-end.

```bash
cd /Users/wrosner/Projects/FreshDeskMCP
git checkout -b oauth-architecture
```

### Testing reality

This project has no unit-test harness today. Introducing one is out of scope for this plan. "Verification" at each task is:

1. `npm run build` succeeds (TypeScript compiles)
2. Targeted `curl` against a locally running instance where applicable
3. At the end, a full end-to-end smoke with Claude Code + Claude Desktop

Keep commits small anyway — one per task. If a task feels like it needs a test, that's a signal to add a follow-up for introducing Vitest.

### Skills to keep nearby

- `superpowers:verification-before-completion` — run the verification command and read the output before marking any task done
- `superpowers:systematic-debugging` — if the OAuth dance behaves unexpectedly

---

## Chunk 1: Scaffolding (non-breaking additions)

These tasks add new files and update config but do not change existing runtime behavior. The current server keeps working through all of Chunk 1.

### Task 1: Add `dotenv` and central env loader

**Why:** Match Grafana's pattern of reading env in one place. `dotenv` lets local `npm start` load `.env` without manual export.

**Files:**
- Modify: `package.json`
- Create: `src/constants.ts`
- Modify: `.env.example`

- [ ] **Step 1.1:** Install `dotenv`

```bash
npm install dotenv@^16.4.7
```

Expected: `dotenv` appears in `package.json` dependencies.

- [ ] **Step 1.2:** Create `src/constants.ts`

```typescript
import dotenv from 'dotenv';

dotenv.config();

export const FRESHDESK_DOMAIN = process.env.FRESHDESK_DOMAIN || '';
export const FRESHDESK_API_KEY = process.env.FRESHDESK_API_KEY || '';
export const MCP_AUTH_TOKEN = process.env.MCP_AUTH_TOKEN || '';
export const MCP_SERVER_URL = process.env.MCP_SERVER_URL || '';
export const PORT = parseInt(process.env.PORT || '3000', 10);
export const HOST = process.env.HOST || '0.0.0.0';
export const TRANSPORT = process.env.TRANSPORT || 'http';
```

- [ ] **Step 1.3:** Rewrite `.env.example`

```
# Required: Freshdesk subdomain (e.g. "showgroundsonline" for showgroundsonline.freshdesk.com)
FRESHDESK_DOMAIN=

# Required: Freshdesk service-account API key
# This server acts as a single agent in Freshdesk — all writes are attributed to this key's owner.
FRESHDESK_API_KEY=

# Required: Shared secret gating access to this MCP server.
# Generate with: openssl rand -hex 32
# Claude Code sends this as `Authorization: Bearer <token>`.
# Claude Desktop users paste it into the OAuth login form once.
MCP_AUTH_TOKEN=

# Required for Claude Desktop OAuth flow: public HTTPS URL of this server.
# Example: https://freshdesk-mcp.pangolin.showgroundslive.com
# Must match the URL users enter in Claude Desktop.
MCP_SERVER_URL=

# Optional
PORT=3000
HOST=0.0.0.0
TRANSPORT=http
```

- [ ] **Step 1.4:** Verify build still passes

```bash
npm run build
```

Expected: exit 0, no TypeScript errors.

- [ ] **Step 1.5:** Commit

```bash
git add package.json package-lock.json src/constants.ts .env.example
git commit -m "feat: add central env loader and service-account env vars"
```

---

### Task 2: Port `SimpleOAuthProvider` from grafana-mcp

**Why:** This is the heart of the dual-client auth model. Copy verbatim with the server name changed.

**Files:**
- Create: `src/oauth.ts`

- [ ] **Step 2.1:** Create `src/oauth.ts`

Copy the entire contents of `/Users/wrosner/Projects/grafana-mcp/src/oauth.ts` to `/Users/wrosner/Projects/FreshDeskMCP/src/oauth.ts`, then change exactly two defaults:

```typescript
// Change the default constructor arg from "Grafana MCP" to "Freshdesk MCP"
constructor(authToken: string, serverName = "Freshdesk MCP", persistPath?: string) {
```

Nothing else changes. Do not edit the comment block at the top that references Grafana — update the two places that say "Grafana MCP":

1. Default `serverName` parameter value (shown above)
2. The JSDoc comment above the class that says `Grafana MCP` — change to `Freshdesk MCP`

- [ ] **Step 2.2:** Verify build passes

```bash
npm run build
```

Expected: exit 0. The file is unreferenced so far; TypeScript only checks that imports resolve.

- [ ] **Step 2.3:** Commit

```bash
git add src/oauth.ts
git commit -m "feat: port SimpleOAuthProvider from grafana-mcp"
```

---

### Task 3: Update Dockerfile

**Why:** Match grafana's `node:22-alpine` baseline and surface `TRANSPORT` as an env var.

**Files:**
- Modify: `Dockerfile`

- [ ] **Step 3.1:** Replace `Dockerfile` contents with:

```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
ARG CACHE_BUST=1
COPY src/ ./src/
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist/ ./dist/
ENV TRANSPORT=http
ENV PORT=3000
ENV HOST=0.0.0.0
EXPOSE 3000
ENTRYPOINT ["node", "dist/index.js"]
```

- [ ] **Step 3.2:** Verify image builds locally

```bash
docker build -t freshdesk-mcp:local .
```

Expected: `Successfully built` / `Successfully tagged freshdesk-mcp:local`.

- [ ] **Step 3.3:** Commit

```bash
git add Dockerfile
git commit -m "chore: bump Dockerfile to node:22-alpine, add TRANSPORT env"
```

---

### Task 4: Add `docker-compose.yml`

**Why:** Portainer stack definition. Exposes port 3106 on the host (grafana-mcp already owns 3105).

**Files:**
- Create: `docker-compose.yml`

- [ ] **Step 4.1:** Create `docker-compose.yml`

```yaml
services:
  freshdesk-mcp:
    build: .
    container_name: freshdesk-mcp
    restart: unless-stopped
    ports:
      - "3106:3000"
    volumes:
      - oauth-data:/data
    environment:
      - TRANSPORT=http
      - PORT=3000
      - FRESHDESK_DOMAIN=${FRESHDESK_DOMAIN}
      - FRESHDESK_API_KEY=${FRESHDESK_API_KEY}
      - MCP_AUTH_TOKEN=${MCP_AUTH_TOKEN}
      - MCP_SERVER_URL=${MCP_SERVER_URL}

volumes:
  oauth-data:
```

- [ ] **Step 4.2:** Validate compose syntax

```bash
docker compose config > /dev/null
```

Expected: exit 0, no output (a config-printing dry-run). Any errors mean the YAML is malformed.

- [ ] **Step 4.3:** Commit

```bash
git add docker-compose.yml
git commit -m "feat: add docker-compose.yml for Portainer stack deployment"
```

---

## Chunk 2: Core refactor — remove per-request API key threading

Files in this chunk are tightly coupled through the `apiKey` parameter on `FreshDeskClient` methods. Change them together in a single commit to keep the tree compiling. Do NOT commit partial changes — TypeScript will not compile between sub-steps.

### Task 5: Collapse `apiKey` from parameter to constructor-held

**Why:** Server now holds one service-account key in env. Threading it through every tool call is dead weight.

**Files:**
- Modify: `src/freshdesk-client.ts`
- Modify: `src/server.ts`
- Modify: `src/tools/tickets.ts`
- Modify: `src/tools/conversations.ts`
- Modify: `src/tools/contacts.ts`
- Modify: `src/tools/agents.ts`
- Modify: `src/tools/companies.ts`
- Modify: `src/tools/canned-responses.ts`
- Modify: `src/tools/time-entries.ts`

- [ ] **Step 5.1:** Rewrite `src/freshdesk-client.ts`

```typescript
import { FreshDeskApiError } from './utils/errors.js';
import { parsePaginationHeaders, type PaginationInfo } from './utils/pagination.js';

export interface FreshDeskResponse<T> {
  data: T;
  pagination?: PaginationInfo;
  rateLimitRemaining?: number;
}

export class FreshDeskClient {
  private baseUrl: string;
  private authHeader: string;

  constructor(private domain: string, apiKey: string) {
    this.baseUrl = `https://${domain}.freshdesk.com/api/v2`;
    this.authHeader = 'Basic ' + Buffer.from(apiKey + ':X').toString('base64');
  }

  async request<T>(
    method: string,
    path: string,
    options?: {
      body?: unknown;
      params?: Record<string, string | number | boolean | undefined>;
      page?: number;
      perPage?: number;
    },
  ): Promise<FreshDeskResponse<T>> {
    const url = new URL(`${this.baseUrl}${path}`);

    if (options?.params) {
      for (const [key, value] of Object.entries(options.params)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const page = options?.page ?? 1;
    const perPage = options?.perPage ?? 30;
    if (options?.page !== undefined) {
      url.searchParams.set('page', String(page));
    }
    if (options?.perPage !== undefined) {
      url.searchParams.set('per_page', String(perPage));
    }

    const headers: Record<string, string> = {
      'Authorization': this.authHeader,
      'Content-Type': 'application/json',
    };

    const fetchOptions: RequestInit = { method, headers };
    if (options?.body !== undefined) {
      fetchOptions.body = JSON.stringify(options.body);
    }

    const response = await fetch(url.toString(), fetchOptions);

    const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');

    if (!response.ok) {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = await response.text().catch(() => undefined);
      }
      throw new FreshDeskApiError(response.status, `FreshDesk API error`, body);
    }

    if (response.status === 204) {
      return {
        data: undefined as T,
        rateLimitRemaining: rateLimitRemaining ? parseInt(rateLimitRemaining, 10) : undefined,
      };
    }

    const data = (await response.json()) as T;
    const pagination = parsePaginationHeaders(response.headers, page, perPage);

    return {
      data,
      pagination,
      rateLimitRemaining: rateLimitRemaining ? parseInt(rateLimitRemaining, 10) : undefined,
    };
  }

  async get<T>(path: string, options?: {
    params?: Record<string, string | number | boolean | undefined>;
    page?: number;
    perPage?: number;
  }): Promise<FreshDeskResponse<T>> {
    return this.request<T>('GET', path, options);
  }

  async post<T>(path: string, body?: unknown): Promise<FreshDeskResponse<T>> {
    return this.request<T>('POST', path, { body });
  }

  async put<T>(path: string, body?: unknown): Promise<FreshDeskResponse<T>> {
    return this.request<T>('PUT', path, { body });
  }

  async delete(path: string): Promise<FreshDeskResponse<void>> {
    return this.request<void>('DELETE', path);
  }
}
```

- [ ] **Step 5.2:** Rewrite `src/server.ts`

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { FreshDeskClient } from './freshdesk-client.js';
import { registerTicketTools } from './tools/tickets.js';
import { registerConversationTools } from './tools/conversations.js';
import { registerContactTools } from './tools/contacts.js';
import { registerAgentTools } from './tools/agents.js';
import { registerCompanyTools } from './tools/companies.js';
import { registerCannedResponseTools } from './tools/canned-responses.js';
import { registerTimeEntryTools } from './tools/time-entries.js';

/**
 * Creates a configured McpServer instance with all Freshdesk tools registered.
 *
 * The server holds one service-account API key for its lifetime. Every tool
 * call goes out as that key. Access to this server is gated upstream by
 * MCP_AUTH_TOKEN (raw Bearer for Claude Code, OAuth-wrapped for Desktop).
 */
export function createServer(domain: string, apiKey: string): McpServer {
  const client = new FreshDeskClient(domain, apiKey);

  const server = new McpServer(
    {
      name: 'freshdesk-mcp-server',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  registerTicketTools(server, client);
  registerConversationTools(server, client);
  registerContactTools(server, client);
  registerAgentTools(server, client);
  registerCompanyTools(server, client);
  registerCannedResponseTools(server, client);
  registerTimeEntryTools(server, client);

  return server;
}
```

- [ ] **Step 5.3:** Refactor each tool file

For EACH of the seven files in `src/tools/`, apply the same mechanical transformation:

1. Change the signature: `registerXxxTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string)` → `registerXxxTools(server: McpServer, client: FreshDeskClient)`
2. Delete every `const apiKey = getApiKey(ctx);` line
3. Change every `client.get(apiKey, ...)` → `client.get(...)` (same for `.post`, `.put`, `.delete`)
4. Change every callback `async (args, ctx) => {` where `ctx` is now unused → `async (args) => {` (the MCP SDK accepts the one-arg form)

Files to touch in order:

- `src/tools/tickets.ts`
- `src/tools/conversations.ts`
- `src/tools/contacts.ts`
- `src/tools/agents.ts`
- `src/tools/companies.ts`
- `src/tools/canned-responses.ts`
- `src/tools/time-entries.ts`

**Concrete example — `src/tools/tickets.ts` list handler:**

Before:
```typescript
async (args, ctx) => {
  try {
    const apiKey = getApiKey(ctx);
    // ...
    const result = await client.get<Array<Record<string, unknown>>>(apiKey, '/tickets', {
```

After:
```typescript
async (args) => {
  try {
    // ...
    const result = await client.get<Array<Record<string, unknown>>>('/tickets', {
```

- [ ] **Step 5.4:** Verify build passes

```bash
npm run build
```

Expected: exit 0, no errors. If you see "Expected N arguments, but got N+1" or "`ctx` is declared but never used," you missed a file. Use:

```bash
grep -rn "getApiKey\|const apiKey = " src/tools/ src/server.ts src/freshdesk-client.ts
```

Expected: no matches.

- [ ] **Step 5.5:** Commit

```bash
git add src/freshdesk-client.ts src/server.ts src/tools/
git commit -m "refactor: collapse per-request apiKey to constructor-held service account"
```

---

## Chunk 3: HTTP handler rewrite

### Task 6: Rewrite `src/index.ts` with OAuth + Bearer guard

**Why:** Replace the current `X-FreshDesk-Api-Key` header extraction with `mcpAuthRouter` + `requireBearerAuth`. This is where the dual-client model lives.

**Files:**
- Modify: `src/index.ts`

- [ ] **Step 6.1:** Replace `src/index.ts` with:

```typescript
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
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false }));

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
          `<p style="color:red">${result.error}</p>` +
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
```

- [ ] **Step 6.2:** Verify build passes

```bash
npm run build
```

Expected: exit 0.

If `mcpAuthRouter` / `requireBearerAuth` imports fail, the SDK version is off. Check:

```bash
node -e "console.log(require('@modelcontextprotocol/sdk/package.json').version)"
```

Expected: `1.26.x` or higher. If lower, `npm install @modelcontextprotocol/sdk@^1.26.0` and retry.

- [ ] **Step 6.3:** Commit

```bash
git add src/index.ts
git commit -m "feat: rewrite HTTP handler with mcpAuthRouter + Bearer guard"
```

---

## Chunk 4: Client wiring, local verification, deploy

### Task 7: Update `.mcp.json`

**Why:** The project-local `.mcp.json` still sends `X-FreshDesk-Api-Key`. After deploy it must send `Authorization: Bearer ${MCP_AUTH_TOKEN}`.

**Files:**
- Modify: `.mcp.json`

- [ ] **Step 7.1:** Replace `.mcp.json` contents with:

```json
{
  "mcpServers": {
    "freshdesk": {
      "type": "http",
      "url": "https://freshdesk-mcp.pangolin.showgroundslive.com/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_AUTH_TOKEN}"
      }
    }
  }
}
```

- [ ] **Step 7.2:** Commit

```bash
git add .mcp.json
git commit -m "chore: switch .mcp.json to Bearer auth"
```

---

### Task 8: Local smoke test

**Why:** Prove the server starts, auth works, tool listing works BEFORE deploying.

**Files:** none (read-only verification)

- [ ] **Step 8.1:** Create a local `.env`

```bash
cat > .env <<EOF
FRESHDESK_DOMAIN=showgroundsonline
FRESHDESK_API_KEY=<paste a valid Freshdesk API key>
MCP_AUTH_TOKEN=$(openssl rand -hex 32)
MCP_SERVER_URL=http://localhost:3000
PORT=3000
HOST=127.0.0.1
OAUTH_STATE_PATH=/tmp/freshdesk-mcp-oauth-state.json
EOF
```

(`OAUTH_STATE_PATH` override points state at `/tmp` since `/data` won't exist locally.)

Expected: `.env` file created. **Verify `.env` is in `.gitignore`** before continuing:

```bash
grep -q '^\.env$' .gitignore && echo "ok" || echo "MISSING"
```

Expected: `ok`. If `MISSING`, add `.env` to `.gitignore` and commit separately.

- [ ] **Step 8.2:** Start the server

```bash
npm run build && node dist/index.js
```

Expected log:
```
Freshdesk MCP server listening on http://127.0.0.1:3000
  Freshdesk domain: showgroundsonline.freshdesk.com
  Public URL:       http://localhost:3000
  MCP endpoint:     http://127.0.0.1:3000/mcp
```

Leave it running in one terminal; use a second terminal for the next steps.

- [ ] **Step 8.3:** Health check

```bash
curl -s http://127.0.0.1:3000/health
```

Expected: `{"status":"ok","domain":"showgroundsonline"}`

- [ ] **Step 8.4:** Unauthenticated `/mcp` — should be rejected

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://127.0.0.1:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Expected: `401`.

- [ ] **Step 8.5:** Authenticated `tools/list`

```bash
TOKEN=$(grep ^MCP_AUTH_TOKEN .env | cut -d= -f2)
curl -s -X POST http://127.0.0.1:3000/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | head -c 500
```

Expected: JSON with a `result.tools` array containing `freshdesk_list_tickets`, `freshdesk_get_ticket`, etc.

- [ ] **Step 8.6:** Authenticated read-only tool call

```bash
curl -s -X POST http://127.0.0.1:3000/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"freshdesk_list_tickets","arguments":{"per_page":1}}}' | head -c 800
```

Expected: JSON response with a `result.content[0].text` containing a ticket summary. If you get a 401 from Freshdesk, your `FRESHDESK_API_KEY` is wrong. If you get the ticket — the refactor works.

- [ ] **Step 8.7:** OAuth discovery works

```bash
curl -s http://127.0.0.1:3000/.well-known/oauth-protected-resource | head -c 300
```

Expected: JSON with `resource`, `authorization_servers`, and `scopes_supported`.

- [ ] **Step 8.8:** Stop the server (Ctrl-C), clean up the local state file

```bash
rm -f /tmp/freshdesk-mcp-oauth-state.json
```

- [ ] **Step 8.9:** No commit needed (verification only).

---

### Task 9: Deploy to Portainer

**Why:** Get the updated server onto the public URL so Claude Desktop's OAuth flow can complete.

**Files:** none (infrastructure changes outside the repo)

Follow `superpowers:verification-before-completion` — confirm each step before moving on.

- [ ] **Step 9.1:** Generate and record a production `MCP_AUTH_TOKEN`

```bash
openssl rand -hex 32
```

Store in your password manager. You will need this value for both the Portainer env AND the Claude Code `.mcp.json` runtime env.

- [ ] **Step 9.2:** In Portainer, update the `freshdesk-mcp` stack (or recreate it) with the new `docker-compose.yml` and these env vars:

| Var | Value |
|---|---|
| `FRESHDESK_DOMAIN` | your Freshdesk subdomain |
| `FRESHDESK_API_KEY` | your service-account Freshdesk key |
| `MCP_AUTH_TOKEN` | the value from 9.1 |
| `MCP_SERVER_URL` | `https://freshdesk-mcp.pangolin.showgroundslive.com` |

- [ ] **Step 9.3:** Confirm the stack comes up, port **3106** is exposed, volume `oauth-data` is mounted at `/data`.

- [ ] **Step 9.4:** Update Pangolin — change the Freshdesk MCP resource's upstream target port to `3106`. Confirm `Authorization` header passthrough is enabled (it already is for grafana-mcp; use the same resource config).

- [ ] **Step 9.5:** Public health check

```bash
curl -s https://freshdesk-mcp.pangolin.showgroundslive.com/health
```

Expected: `{"status":"ok","domain":"..."}`

- [ ] **Step 9.6:** Public unauthenticated `/mcp` — 401

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST \
  https://freshdesk-mcp.pangolin.showgroundslive.com/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Expected: `401`.

- [ ] **Step 9.7:** Public authenticated `tools/list`

```bash
curl -s -X POST https://freshdesk-mcp.pangolin.showgroundslive.com/mcp \
  -H "Authorization: Bearer <PROD_MCP_AUTH_TOKEN>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | head -c 500
```

Expected: tool list JSON.

- [ ] **Step 9.8:** Public OAuth discovery

```bash
curl -s https://freshdesk-mcp.pangolin.showgroundslive.com/.well-known/oauth-protected-resource
```

Expected: JSON containing the public `MCP_SERVER_URL` as the `resource`.

If any of 9.5–9.8 fail, STOP — fix before moving on. Claude Desktop will not work until 9.8 returns valid metadata.

---

### Task 10: End-to-end verification with real clients

**Why:** Build health and smoke curls don't prove the clients talk to it correctly. Actually exercise both paths.

**Files:** none

- [ ] **Step 10.1:** Export the prod token so `.mcp.json` can expand it

```bash
export MCP_AUTH_TOKEN=<PROD_MCP_AUTH_TOKEN>
```

(Or add it to your shell profile. Whatever mechanism Claude Code uses to expand `${MCP_AUTH_TOKEN}` in `.mcp.json` — see https://docs.claude.com/en/docs/claude-code/mcp#remote-http-servers for the current spec.)

- [ ] **Step 10.2:** In a Claude Code session, reload MCP servers. Ask Claude to list a few Freshdesk tickets. It should call `freshdesk_list_tickets` and return real results.

- [ ] **Step 10.3:** In Claude Desktop → Settings → Connectors → Add custom connector:
  - URL: `https://freshdesk-mcp.pangolin.showgroundslive.com/mcp`
  - Desktop should open a browser to the `/authorize` page
  - Paste the `MCP_AUTH_TOKEN` into the form, submit
  - Desktop should report the connector is connected

- [ ] **Step 10.4:** In a Claude Desktop conversation, ask it to list a few Freshdesk tickets. Expected: the same tool runs, results returned.

- [ ] **Step 10.5:** Persistence check — `docker restart freshdesk-mcp` on the host (or via Portainer). After restart, Claude Desktop should still be connected WITHOUT re-prompting for the token. Claude Code should still work.

If Desktop re-prompts after restart, the `oauth-data` volume isn't persisting. Check the volume mount and the contents of `/data/oauth-state.json` inside the container.

- [ ] **Step 10.6:** Merge the branch

```bash
git checkout main
git merge --no-ff oauth-architecture
git push
```

---

## Cleanup / follow-ups (not blocking)

These are noted for later — do not do them as part of this plan unless the user asks.

- Update `README.md` to describe the new auth model, env vars, and token-rotation procedure
- Add Vitest + a minimal smoke test around `SimpleOAuthProvider.verifyAccessToken` (accepts raw token, accepts issued token, rejects unknown token)
- Document the MCP_AUTH_TOKEN rotation runbook (rotating invalidates Claude Code's direct-Bearer config; OAuth-issued tokens keep working until 365-day expiry)
- Verify Portainer's volume-pruning policy does not wipe `oauth-data` on stack recreate

---

## Task summary

| # | Task | Files | Chunk |
|---|---|---|---|
| 1 | dotenv + constants.ts + .env.example | 3 | 1 |
| 2 | Port SimpleOAuthProvider | 1 (new) | 1 |
| 3 | Dockerfile bump | 1 | 1 |
| 4 | docker-compose.yml | 1 (new) | 1 |
| 5 | Collapse apiKey param (atomic) | 9 | 2 |
| 6 | Rewrite src/index.ts | 1 | 3 |
| 7 | Update .mcp.json | 1 | 4 |
| 8 | Local smoke test | 0 | 4 |
| 9 | Deploy to Portainer | 0 | 4 |
| 10 | End-to-end verify | 0 | 4 |
