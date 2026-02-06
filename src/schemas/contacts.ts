import { z } from 'zod';

export const listContactsSchema = {
  email: z.string().email().optional().describe('Filter by email'),
  phone: z.string().optional().describe('Filter by phone number'),
  company_id: z.number().int().positive().optional().describe('Filter by company ID'),
  state: z.enum(['verified', 'unverified', 'blocked', 'deleted']).optional()
    .describe('Filter by state'),
  page: z.number().int().positive().optional().describe('Page number'),
  per_page: z.number().int().min(1).max(100).optional().describe('Results per page (1-100)'),
};

export const getContactSchema = {
  contact_id: z.number().int().positive().describe('The contact ID'),
};

export const createContactSchema = {
  name: z.string().min(1).describe('Contact name'),
  email: z.string().email().optional().describe('Contact email'),
  phone: z.string().optional().describe('Contact phone number'),
  company_id: z.number().int().positive().optional().describe('Associated company ID'),
  description: z.string().optional().describe('Description of the contact'),
  tags: z.array(z.string()).optional().describe('Tags'),
  custom_fields: z.record(z.unknown()).optional().describe('Custom field values'),
};

export const updateContactSchema = {
  contact_id: z.number().int().positive().describe('The contact ID to update'),
  name: z.string().optional().describe('Updated name'),
  email: z.string().email().optional().describe('Updated email'),
  phone: z.string().optional().describe('Updated phone'),
  company_id: z.number().int().positive().nullable().optional().describe('Company ID (null to unlink)'),
  description: z.string().optional().describe('Updated description'),
  tags: z.array(z.string()).optional().describe('Tags'),
  custom_fields: z.record(z.unknown()).optional().describe('Custom field values'),
};

export const searchContactsSchema = {
  query: z.string().min(1).describe(
    'FreshDesk search query. Example: "email:john@example.com", "phone:555-1234"',
  ),
};
