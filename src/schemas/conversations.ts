import { z } from 'zod';

export const listConversationsSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID'),
  page: z.number().int().positive().optional().describe('Page number'),
  per_page: z.number().int().min(1).max(100).optional().describe('Results per page (1-100)'),
};

export const replyToTicketSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID to reply to'),
  body: z.string().min(1).describe('Reply body (HTML)'),
  cc_emails: z.array(z.string().email()).optional().describe('CC email addresses'),
  bcc_emails: z.array(z.string().email()).optional().describe('BCC email addresses'),
};

export const addNoteSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID to add a note to'),
  body: z.string().min(1).describe('Note body (HTML)'),
  private: z.boolean().optional().default(true).describe('Whether the note is private (default true)'),
  notify_emails: z.array(z.string().email()).optional().describe('Email addresses to notify'),
};
