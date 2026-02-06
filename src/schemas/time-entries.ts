import { z } from 'zod';

export const listTimeEntriesSchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID'),
};

export const addTimeEntrySchema = {
  ticket_id: z.number().int().positive().describe('The ticket ID'),
  agent_id: z.number().int().positive().describe('The agent ID'),
  time_spent: z.string().describe('Time spent in HH:MM format (e.g., "01:30" for 1 hour 30 minutes)'),
  billable: z.boolean().optional().describe('Whether the time entry is billable'),
  note: z.string().optional().describe('Note for the time entry'),
};
