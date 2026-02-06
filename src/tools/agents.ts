import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import { listAgentsSchema, getAgentSchema, listGroupsSchema } from '../schemas/agents.js';
import { formatAgentSummary } from '../utils/formatting.js';
import { formatPaginationFooter } from '../utils/pagination.js';
import { handleToolError } from '../utils/errors.js';

export function registerAgentTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string) {
  server.registerTool(
    'freshdesk_list_agents',
    {
      title: 'List Agents',
      description: 'List all FreshDesk agents, optionally filtered by email or state (fulltime/occasional).',
      inputSchema: listAgentsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const params: Record<string, string | number | boolean | undefined> = {};
        if (args.email) params.email = args.email;
        if (args.state) params.state = args.state;

        const result = await client.get<Array<Record<string, unknown>>>(apiKey, '/agents', {
          params,
          page: args.page,
          perPage: args.per_page,
        });

        const agents = result.data.map(formatAgentSummary);
        let text = agents.length > 0
          ? agents.join('\n\n---\n\n')
          : 'No agents found.';

        if (result.pagination) {
          text += '\n\n' + formatPaginationFooter(result.pagination);
        }

        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_get_agent',
    {
      title: 'Get Agent',
      description: 'Get full details of a FreshDesk agent by ID.',
      inputSchema: getAgentSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const result = await client.get<Record<string, unknown>>(apiKey, `/agents/${args.agent_id}`);
        return { content: [{ type: 'text', text: formatAgentSummary(result.data) }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_list_groups',
    {
      title: 'List Groups',
      description: 'List all FreshDesk agent groups.',
      inputSchema: listGroupsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const result = await client.get<Array<Record<string, unknown>>>(apiKey, '/groups', {
          page: args.page,
          perPage: args.per_page,
        });

        const groups = result.data.map((g) => {
          const lines = [`ID: ${g.id} | ${g.name ?? 'Unnamed'}`];
          if (g.description) lines.push(`Description: ${g.description}`);
          if (g.agent_ids && Array.isArray(g.agent_ids)) {
            lines.push(`Agents: ${(g.agent_ids as number[]).join(', ')}`);
          }
          return lines.join('\n');
        });

        let text = groups.length > 0
          ? groups.join('\n\n---\n\n')
          : 'No groups found.';

        if (result.pagination) {
          text += '\n\n' + formatPaginationFooter(result.pagination);
        }

        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
