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
 * Creates a configured McpServer instance with all FreshDesk tools registered.
 *
 * In stateless mode, a new server is created per request. The API key is
 * extracted from the request context (set by the HTTP handler from headers).
 */
export function createServer(domain: string, apiKeyForRequest: string): McpServer {
  const client = new FreshDeskClient(domain);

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

  // In stateless mode, the API key is known at server creation time (one server per request).
  const getApiKey = (_ctx: unknown): string => apiKeyForRequest;

  registerTicketTools(server, client, getApiKey);
  registerConversationTools(server, client, getApiKey);
  registerContactTools(server, client, getApiKey);
  registerAgentTools(server, client, getApiKey);
  registerCompanyTools(server, client, getApiKey);
  registerCannedResponseTools(server, client, getApiKey);
  registerTimeEntryTools(server, client, getApiKey);

  return server;
}
