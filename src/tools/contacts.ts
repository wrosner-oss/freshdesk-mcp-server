import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import {
  listContactsSchema,
  getContactSchema,
  createContactSchema,
  updateContactSchema,
  searchContactsSchema,
} from '../schemas/contacts.js';
import { formatContactSummary } from '../utils/formatting.js';
import { formatPaginationFooter } from '../utils/pagination.js';
import { handleToolError } from '../utils/errors.js';

export function registerContactTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string) {
  server.registerTool(
    'freshdesk_list_contacts',
    {
      title: 'List Contacts',
      description: 'List FreshDesk contacts with optional filtering by email, phone, company, or state.',
      inputSchema: listContactsSchema,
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
        if (args.phone) params.phone = args.phone;
        if (args.company_id) params.company_id = args.company_id;
        if (args.state) params.state = args.state;

        const result = await client.get<Array<Record<string, unknown>>>(apiKey, '/contacts', {
          params,
          page: args.page,
          perPage: args.per_page,
        });

        const contacts = result.data.map(formatContactSummary);
        let text = contacts.length > 0
          ? contacts.join('\n\n---\n\n')
          : 'No contacts found.';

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
    'freshdesk_get_contact',
    {
      title: 'Get Contact',
      description: 'Get full details of a FreshDesk contact by ID.',
      inputSchema: getContactSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const result = await client.get<Record<string, unknown>>(apiKey, `/contacts/${args.contact_id}`);
        return { content: [{ type: 'text', text: formatContactSummary(result.data) }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_create_contact',
    {
      title: 'Create Contact',
      description: 'Create a new FreshDesk contact. Name is required; email, phone, and company are optional.',
      inputSchema: createContactSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        const result = await client.post<Record<string, unknown>>(apiKey, '/contacts', args);
        return {
          content: [{
            type: 'text',
            text: `Contact created successfully.\n\n${formatContactSummary(result.data)}`,
          }],
        };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_update_contact',
    {
      title: 'Update Contact',
      description: 'Update an existing FreshDesk contact\'s name, email, phone, company, or custom fields.',
      inputSchema: updateContactSchema,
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
        const { contact_id, ...body } = args;
        const result = await client.put<Record<string, unknown>>(apiKey, `/contacts/${contact_id}`, body);
        return {
          content: [{
            type: 'text',
            text: `Contact #${contact_id} updated.\n\n${formatContactSummary(result.data)}`,
          }],
        };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );

  server.registerTool(
    'freshdesk_search_contacts',
    {
      title: 'Search Contacts',
      description: 'Search FreshDesk contacts using query syntax. Example: "email:john@example.com", "phone:555-1234".',
      inputSchema: searchContactsSchema,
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
          '/search/contacts',
          { params: { query: `"${args.query}"` } },
        );

        const contacts = result.data.results.map(formatContactSummary);
        const text = contacts.length > 0
          ? `Found ${result.data.total} contact(s).\n\n${contacts.join('\n\n---\n\n')}`
          : 'No contacts matched your search.';

        return { content: [{ type: 'text', text }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
