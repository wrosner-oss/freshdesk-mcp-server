import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import { listCompaniesSchema, getCompanySchema } from '../schemas/companies.js';
import { formatCompanySummary } from '../utils/formatting.js';
import { formatPaginationFooter } from '../utils/pagination.js';
import { handleToolError } from '../utils/errors.js';

export function registerCompanyTools(server: McpServer, client: FreshDeskClient) {
  server.registerTool(
    'freshdesk_list_companies',
    {
      title: 'List Companies',
      description: 'List all FreshDesk companies with pagination.',
      inputSchema: listCompaniesSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const result = await client.get<Array<Record<string, unknown>>>('/companies', {
          page: args.page,
          perPage: args.per_page,
        });

        const companies = result.data.map(formatCompanySummary);
        let text = companies.length > 0
          ? companies.join('\n\n---\n\n')
          : 'No companies found.';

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
    'freshdesk_get_company',
    {
      title: 'Get Company',
      description: 'Get full details of a FreshDesk company by ID.',
      inputSchema: getCompanySchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const result = await client.get<Record<string, unknown>>(`/companies/${args.company_id}`);
        return { content: [{ type: 'text', text: formatCompanySummary(result.data) }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
