# Freshdesk MCP — OAuth Architecture (Grafana-Parity Redesign)

**Date:** 2026-04-22
**Status:** Approved, ready for implementation plan
**Reference implementation:** `~/Projects/grafana-mcp`

## Goal

Rearchitect the Freshdesk MCP server to mirror the Grafana MCP pattern so it is reachable from both Claude Code (direct Bearer header) and Claude Desktop (OAuth flow) through a single public HTTPS endpoint, deployed as a Portainer stack behind Pangolin.

## Non-goals

- Per-user Freshdesk attribution (intentionally deferred; see Risks)
- Stdio transport support (HTTP-only deployment matches Grafana)
- Changes to the tool surface, zod schemas, or upstream Freshdesk client behavior
- A DXT / local-install packaging path

## Architectural shift

**Before:** Multi-tenant passthrough. Each request carries `X-FreshDesk-Api-Key` from the caller; the server is stateless.

**After:** Single-tenant service-account model. Server holds one `FRESHDESK_API_KEY` in env. Access to the MCP itself is gated by `MCP_AUTH_TOKEN`, accepted either as a raw Bearer header (Claude Code) or wrapped in an OAuth flow (Claude Desktop). One endpoint, two client shapes.

## Architecture

Single Node/TypeScript service, Docker-packaged, deployed as a Portainer stack alongside `grafana-mcp`. One HTTP endpoint `/mcp` protected by `requireBearerAuth`. The verifier accepts:

- Raw `MCP_AUTH_TOKEN` — Claude Code via `.mcp.json` `Authorization: Bearer ...`
- OAuth-issued opaque token — Claude Desktop after completing the `/authorize` flow

Upstream Freshdesk calls use the single service credential held in env. Public URL `https://freshdesk-mcp.pangolin.showgroundslive.com` is preserved and also serves as the OAuth issuer URL.

## Components and file changes

Mirroring `grafana-mcp/src/` layout.

**New files:**
- `src/oauth.ts` — port of `SimpleOAuthProvider` from grafana-mcp, with `serverName = "Freshdesk MCP"` and `persistPath = /data/oauth-state.json`
- `src/constants.ts` — central env loader: `FRESHDESK_DOMAIN`, `FRESHDESK_API_KEY`, `MCP_AUTH_TOKEN`, `MCP_SERVER_URL`, `PORT`, `TRANSPORT`, `HOST`
- `docker-compose.yml` — Portainer stack with `oauth-data` volume

**Modified files:**
- `src/index.ts` — replace current Express setup with grafana-style handler: `mcpAuthRouter`, `/authorize` client auto-registration, `POST /oauth/login`, `requireBearerAuth` guard on `/mcp`
- `src/server.ts` — `createServer()` drops the `apiKeyForRequest` parameter
- `src/freshdesk-client.ts` — constructor takes `(domain, apiKey)`; remove the `apiKey` parameter from `request/get/post/put/delete`
- `src/tools/*.ts` — drop the `getApiKey` parameter from every `register*Tools` function; call `client.get(path)` instead of `client.get(apiKey, path)`
- `.env.example` — add `FRESHDESK_API_KEY`, `MCP_AUTH_TOKEN`, `MCP_SERVER_URL`; remove header-auth guidance
- `Dockerfile` — bump `node:20-alpine` → `node:22-alpine`; add `ENV TRANSPORT=http`
- `.mcp.json` — swap `X-FreshDesk-Api-Key` for `Authorization: Bearer ${MCP_AUTH_TOKEN}`
- `package.json` — keep `@modelcontextprotocol/sdk ^1.26.0` (newer than grafana's `^1.12.1`, API surface stable for `mcpAuthRouter`)

**Unchanged:** `src/schemas/*`, `src/utils/*`, tool business logic.

## Data flow

### Claude Code path (direct Bearer)

1. `.mcp.json` sends `Authorization: Bearer <MCP_AUTH_TOKEN>` on every `/mcp` POST
2. `requireBearerAuth` middleware calls `provider.verifyAccessToken(token)`
3. `verifyAccessToken` sees `token === authToken` → returns AuthInfo immediately, no state lookup
4. Handler instantiates `FreshDeskClient(domain, FRESHDESK_API_KEY)` and dispatches the tool call

### Claude Desktop path (OAuth)

1. Desktop discovers `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` (served by `mcpAuthRouter`)
2. Desktop `POST /register` → dynamic `client_id`, persisted to `/data/oauth-state.json`
3. Desktop opens browser to `/authorize?client_id=...&redirect_uri=...&code_challenge=...`
4. `ensureClient` middleware registers the client if unseen (survives restarts)
5. Provider renders HTML form: "Paste your MCP_AUTH_TOKEN"
6. User submits → `POST /oauth/login` → if token matches, issues auth code, redirects to Desktop's callback
7. Desktop exchanges code at `/token` (PKCE verified) → receives opaque 365-day access token, persisted
8. Subsequent `/mcp` calls use that opaque token; `verifyAccessToken` hits the in-memory `tokens` map

### Persistence

`/data/oauth-state.json` (Docker volume `oauth-data`) holds `{ clients, tokens }`. Survives container restarts; users do not re-authenticate on redeploy.

### Errors

Upstream Freshdesk errors flow through `FreshDeskApiError` / `formatting.ts` unchanged. OAuth errors surface as HTTP 401/400 from the middleware.

## Deployment

### Portainer stack (`docker-compose.yml`)

```yaml
services:
  freshdesk-mcp:
    build: .
    container_name: freshdesk-mcp
    restart: unless-stopped
    ports:
      - "3106:3000"   # 3105 is grafana-mcp; next slot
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

### Pangolin

Existing `freshdesk-mcp.pangolin.showgroundslive.com` resource stays. Target port inside the stack becomes `3106`. `Authorization` header must pass through untouched (matches current grafana-mcp config).

### Required env

| Var | Value |
|---|---|
| `FRESHDESK_DOMAIN` | Freshdesk subdomain (e.g. `showgroundsonline`) |
| `FRESHDESK_API_KEY` | Service-account Freshdesk API key |
| `MCP_AUTH_TOKEN` | Long random string (`openssl rand -hex 32`) |
| `MCP_SERVER_URL` | `https://freshdesk-mcp.pangolin.showgroundslive.com` |

`MCP_SERVER_URL` must be the public HTTPS URL — it is embedded in OAuth well-known metadata and Desktop's flow will break otherwise.

### Client wiring

**Claude Code** (`.mcp.json`):
```json
{
  "mcpServers": {
    "freshdesk": {
      "type": "http",
      "url": "https://freshdesk-mcp.pangolin.showgroundslive.com/mcp",
      "headers": { "Authorization": "Bearer ${MCP_AUTH_TOKEN}" }
    }
  }
}
```

**Claude Desktop:** Settings → Connectors → Add custom connector → paste the `/mcp` URL. Desktop auto-discovers OAuth, opens a browser, user pastes `MCP_AUTH_TOKEN` once.

## Testing plan

Post-deploy smoke test, in order:

1. `curl https://freshdesk-mcp.pangolin.showgroundslive.com/health` → `200`
2. `curl -H "Authorization: Bearer $MCP_AUTH_TOKEN" -X POST https://.../mcp -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` → tool list
3. Claude Code reload → call a Freshdesk tool end-to-end
4. Claude Desktop add connector → complete OAuth flow → call the same tool
5. Restart the container → Claude Desktop token still works (persistence check)

## Risks and open questions

1. **Single-actor audit trail.** All Freshdesk writes appear from the owner of `FRESHDESK_API_KEY`. Intended tradeoff. If per-user attribution is needed later, revisit per-user key mapping (previously considered as Option 2).

2. **`MCP_AUTH_TOKEN` rotation.** Rotating invalidates the Claude Code direct-Bearer path and the shared secret at the OAuth login form. OAuth-issued opaque tokens in `/data/oauth-state.json` keep working until their 365-day expiry. Document the rotation procedure in the README.

3. **Volume persistence on Portainer.** Verify Portainer's volume pruning policy does not wipe `oauth-data` on stack recreate.

4. **SDK version drift.** Freshdesk is on `@modelcontextprotocol/sdk ^1.26.0`; grafana is on `^1.12.1`. `mcpAuthRouter` / `requireBearerAuth` API surface has been stable across that range — verify import paths during implementation.

## Out of scope for this change

- README rewrite (covered in implementation plan as a follow-on task)
- CI/CD changes
- Monitoring / alerting on the OAuth token store
