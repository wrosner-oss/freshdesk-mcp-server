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
