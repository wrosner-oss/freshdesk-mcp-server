import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import { listTimeEntriesSchema, addTimeEntrySchema } from '../schemas/time-entries.js';
import { formatTimeEntry } from '../utils/formatting.js';
import { handleToolError } from '../utils/errors.js';

export function registerTimeEntryTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string) {
  server.registerTool(
    'freshdesk_list_time_entries',
    {
      title: 'List Time Entries',
      description: 'List all time entries for a FreshDesk ticket.',
      inputSchema: listTimeEntriesSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const result = await client.get<Array<Record<string, unknown>>>(
          apiKey,
          `/tickets/${args.ticket_id}/time_entries`,
        );

        const entries = result.data.map(formatTimeEntry);
        const text = entries.length > 0
          ? `Time entries for ticket #${args.ticket_id}:\n\n${entries.join('\n\n---\n\n')}`
          : `No time entries for ticket #${args.ticket_id}.`;

        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_add_time_entry',
    {
      title: 'Add Time Entry',
      description: 'Add a time entry to a FreshDesk ticket. Time should be in HH:MM format (e.g., "01:30").',
      inputSchema: addTimeEntrySchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const { ticket_id, ...body } = args;
        const result = await client.post<Record<string, unknown>>(
          apiKey,
          `/tickets/${ticket_id}/time_entries`,
          body,
        );
        return {
          content: [{
            type: 'text',
            text: `Time entry added to ticket #${ticket_id}.\n\n${formatTimeEntry(result.data)}`,
          }],
        };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
