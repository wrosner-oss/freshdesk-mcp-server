import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import {
  listTicketsSchema,
  getTicketSchema,
  createTicketSchema,
  updateTicketSchema,
  deleteTicketSchema,
  searchTicketsSchema,
} from '../schemas/tickets.js';
import { formatTicketSummary, formatTicketDetail } from '../utils/formatting.js';
import { formatPaginationFooter } from '../utils/pagination.js';
import { handleToolError } from '../utils/errors.js';

export function registerTicketTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string) {
  server.registerTool(
    'freshdesk_list_tickets',
    {
      title: 'List Tickets',
      description: 'List and filter FreshDesk support tickets with pagination. Priority: 1=Low, 2=Medium, 3=High, 4=Urgent. Status: 2=Open, 3=Pending, 4=Resolved, 5=Closed.',
      inputSchema: listTicketsSchema,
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
        if (args.filter) params.filter = args.filter;
        if (args.order_by) params.order_by = args.order_by;
        if (args.order_type) params.order_type = args.order_type;
        if (args.updated_since) params.updated_since = args.updated_since;
        if (args.requester_id) params.requester_id = args.requester_id;
        if (args.email) params.email = args.email;
        if (args.company_id) params.company_id = args.company_id;

        const result = await client.get<Array<Record<string, unknown>>>(apiKey, '/tickets', {
          params,
          page: args.page,
          perPage: args.per_page,
        });

        const tickets = result.data.map(formatTicketSummary);
        const lines = tickets.length > 0
          ? tickets.join('\n\n---\n\n')
          : 'No tickets found.';

        let text = lines;
        if (result.pagination) {
          text += '\n\n' + formatPaginationFooter(result.pagination);
        }
        if (result.rateLimitRemaining !== undefined && result.rateLimitRemaining < 20) {
          text += `\n\n⚠ Rate limit: ${result.rateLimitRemaining} requests remaining.`;
        }

        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_get_ticket',
    {
      title: 'Get Ticket',
      description: 'Get full details of a FreshDesk ticket by its ID. Optionally include conversations, requester, company, stats, or SLA policy.',
      inputSchema: getTicketSchema,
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
        if (args.include) params.include = args.include;

        const result = await client.get<Record<string, unknown>>(apiKey, `/tickets/${args.ticket_id}`, { params });
        return { content: [{ type: 'text', text: formatTicketDetail(result.data) }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_create_ticket',
    {
      title: 'Create Ticket',
      description: 'Create a new FreshDesk support ticket. Requires subject and description. Provide either email or requester_id. Priority: 1=Low, 2=Medium, 3=High, 4=Urgent. Status: 2=Open, 3=Pending, 4=Resolved, 5=Closed.',
      inputSchema: createTicketSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const { ...body } = args;
        const result = await client.post<Record<string, unknown>>(apiKey, '/tickets', body);
        return { content: [{ type: 'text', text: `Ticket created successfully.\n\n${formatTicketDetail(result.data)}` }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_update_ticket',
    {
      title: 'Update Ticket',
      description: 'Update properties of an existing FreshDesk ticket (status, priority, assignment, tags, custom fields, etc.). Priority: 1=Low, 2=Medium, 3=High, 4=Urgent. Status: 2=Open, 3=Pending, 4=Resolved, 5=Closed.',
      inputSchema: updateTicketSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const { ticket_id, ...body } = args;
        const result = await client.put<Record<string, unknown>>(apiKey, `/tickets/${ticket_id}`, body);
        return { content: [{ type: 'text', text: `Ticket #${ticket_id} updated.\n\n${formatTicketDetail(result.data)}` }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_delete_ticket',
    {
      title: 'Delete Ticket',
      description: 'Soft-delete (trash) a FreshDesk ticket. The ticket can be restored from trash.',
      inputSchema: deleteTicketSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        await client.delete(apiKey, `/tickets/${args.ticket_id}`);
        return { content: [{ type: 'text', text: `Ticket #${args.ticket_id} has been moved to trash.` }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_search_tickets',
    {
      title: 'Search Tickets',
      description: 'Search FreshDesk tickets using query syntax. Examples: "priority:4 AND status:2", "tag:\'billing\'", "agent_id:123", "created_at:>\'2024-01-01\'". See FreshDesk search API docs for full query syntax.',
      inputSchema: searchTicketsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const result = await client.get<{ results: Array<Record<string, unknown>>; total: number }>(
          apiKey,
          '/search/tickets',
          { params: { query: `"${args.query}"` } },
        );

        const tickets = result.data.results.map(formatTicketSummary);
        const text = tickets.length > 0
          ? `Found ${result.data.total} ticket(s).\n\n${tickets.join('\n\n---\n\n')}`
          : 'No tickets matched your search.';

        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
