import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import {
  listConversationsSchema,
  replyToTicketSchema,
  addNoteSchema,
} from '../schemas/conversations.js';
import { formatConversation } from '../utils/formatting.js';
import { formatPaginationFooter } from '../utils/pagination.js';
import { handleToolError } from '../utils/errors.js';

export function registerConversationTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string) {
  server.registerTool(
    'freshdesk_list_conversations',
    {
      title: 'List Conversations',
      description: 'List all conversations (replies and notes) on a FreshDesk ticket.',
      inputSchema: listConversationsSchema,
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
          `/tickets/${args.ticket_id}/conversations`,
          { page: args.page, perPage: args.per_page },
        );

        const convos = result.data.map(formatConversation);
        let text = convos.length > 0
          ? `Conversations on ticket #${args.ticket_id}:\n\n${convos.join('\n\n---\n\n')}`
          : `No conversations on ticket #${args.ticket_id}.`;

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
    'freshdesk_reply_to_ticket',
    {
      title: 'Reply to Ticket',
      description: 'Send a public reply to a FreshDesk ticket. The reply will be sent to the requester.',
      inputSchema: replyToTicketSchema,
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
          `/tickets/${ticket_id}/reply`,
          body,
        );
        return {
          content: [{
            type: 'text',
            text: `Reply sent on ticket #${ticket_id}.\n\n${formatConversation(result.data)}`,
          }],
        };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_add_note',
    {
      title: 'Add Note',
      description: 'Add a private or public note to a FreshDesk ticket. Notes are private by default.',
      inputSchema: addNoteSchema,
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
          `/tickets/${ticket_id}/notes`,
          body,
        );
        return {
          content: [{
            type: 'text',
            text: `Note added to ticket #${ticket_id}.\n\n${formatConversation(result.data)}`,
          }],
        };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
