import { z } from 'zod';

export const listTicketsSchema = {
  filter: z.enum(['new_and_my_open', 'watching', 'spam', 'deleted', 'all']).optional()
    .describe('Filter tickets. Options: new_and_my_open, watching, spam, deleted, all'),
  page: z.number().int().positive().optional().describe('Page number (default 1)'),
  per_page: z.number().int().min(1).max(100).optional().describe('Results per page (1-100, default 30)'),
  order_by: z.enum(['created_at', 'due_by', 'updated_at', 'status']).optional()
    .describe('Field to order by'),
  order_type: z.enum(['asc', 'desc']).optional().describe('Sort order'),
  updated_since: z.string().optional().describe('Return tickets updated since this date (ISO 8601)'),
  requester_id: z.number().int().positive().optional().describe('Filter by requester ID'),
  email: z.string().email().optional().describe('Filter by requester email'),
  company_id: z.number().int().positive().optional().describe('Filter by company ID'),
};

export const getTicketSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID'),
  include: z.enum(['conversations', 'requester', 'company', 'stats', 'sla_policy']).optional()
    .describe('Include additional data: conversations, requester, company, stats, or sla_policy'),
};

export const createTicketSchema = {
  subject: z.string().min(1).describe('Ticket subject'),
  description: z.string().min(1).describe('Ticket description (HTML)'),
  email: z.string().email().optional().describe('Requester email (required if requester_id not given)'),
  requester_id: z.number().int().positive().optional().describe('Requester ID (required if email not given)'),
  priority: z.number().int().min(1).max(4).optional()
    .describe('Priority: 1=Low, 2=Medium, 3=High, 4=Urgent'),
  status: z.number().int().min(2).max(5).optional()
    .describe('Status: 2=Open, 3=Pending, 4=Resolved, 5=Closed'),
  type: z.string().optional().describe('Ticket type'),
  group_id: z.number().int().positive().optional().describe('Group to assign the ticket to'),
  agent_id: z.number().int().positive().optional().describe('Agent to assign the ticket to'),
  tags: z.array(z.string()).optional().describe('Tags to apply'),
  cc_emails: z.array(z.string().email()).optional().describe('CC email addresses'),
  custom_fields: z.record(z.unknown()).optional().describe('Custom field values as key-value pairs'),
  source: z.number().int().optional().describe('Source: 1=Email, 2=Portal, 3=Phone, 7=Chat, 9=Feedback Widget, 10=Outbound Email'),
};

export const updateTicketSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID to update'),
  subject: z.string().optional().describe('Updated subject'),
  description: z.string().optional().describe('Updated description (HTML)'),
  priority: z.number().int().min(1).max(4).optional()
    .describe('Priority: 1=Low, 2=Medium, 3=High, 4=Urgent'),
  status: z.number().int().min(2).max(5).optional()
    .describe('Status: 2=Open, 3=Pending, 4=Resolved, 5=Closed'),
  type: z.string().nullable().optional().describe('Ticket type (null to clear)'),
  group_id: z.number().int().positive().nullable().optional().describe('Group ID (null to unassign)'),
  agent_id: z.number().int().positive().nullable().optional().describe('Agent ID (null to unassign)'),
  tags: z.array(z.string()).optional().describe('Tags'),
  custom_fields: z.record(z.unknown()).optional().describe('Custom field values'),
  due_by: z.string().optional().describe('Due date (ISO 8601)'),
};

export const deleteTicketSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID to delete (soft-delete / trash)'),
};

export const searchTicketsSchema = {
  query: z.string().min(1).describe(
    'FreshDesk search query string. Examples: "priority:4 AND status:2", "tag:\'billing\'", "agent_id:123". See FreshDesk search API docs for full syntax.',
  ),
};
