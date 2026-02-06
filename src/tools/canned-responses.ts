import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FreshDeskClient } from '../freshdesk-client.js';
import { handleToolError } from '../utils/errors.js';
import { truncateHtml } from '../utils/formatting.js';
import { z } from 'zod';

export function registerCannedResponseTools(server: McpServer, client: FreshDeskClient, getApiKey: (ctx: unknown) => string) {
  // Use an empty input schema so the callback gets (args, ctx) signature
  server.registerTool(
    'freshdesk_list_canned_responses',
    {
      title: 'List Canned Responses',
      description: 'List all available FreshDesk canned response folders and their responses.',
      inputSchema: {
        _placeholder: z.string().optional().describe('No parameters needed'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
      },
    },
    async (_args, ctx) => {
      try {
        const apiKey = getApiKey(ctx);
        // First get folders
        const foldersResult = await client.get<Array<Record<string, unknown>>>(apiKey, '/canned_response_folders');

        if (foldersResult.data.length === 0) {
          return { content: [{ type: 'text', text: 'No canned response folders found.' }] };
        }

        const parts: string[] = [];

        for (const folder of foldersResult.data) {
          const folderLines = [`Folder: ${folder.name} (ID: ${folder.id})`];

          // Get responses in this folder
          const responsesResult = await client.get<Array<Record<string, unknown>>>(
            apiKey,
            `/canned_response_folders/${folder.id}/canned_responses`,
          );

          if (responsesResult.data.length === 0) {
            folderLines.push('  (empty)');
          } else {
            for (const resp of responsesResult.data) {
              folderLines.push(`  - ${resp.title} (ID: ${resp.id})`);
              if (resp.content) {
                folderLines.push(`    Preview: ${truncateHtml(resp.content as string, 150)}`);
              }
            }
          }

          parts.push(folderLines.join('\n'));
        }

        return { content: [{ type: 'text', text: parts.join('\n\n') }] };
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
