import { z } from 'zod';

export const listAgentsSchema = {
  email: z.string().email().optional().describe('Filter by agent email'),
  state: z.enum(['fulltime', 'occasional']).optional().describe('Filter by agent state'),
  page: z.number().int().positive().optional().describe('Page number'),
  per_page: z.number().int().min(1).max(100).optional().describe('Results per page (1-100)'),
};

export const getAgentSchema = {
  agent_id: z.number().int().positive().describe('The agent ID'),
};

export const listGroupsSchema = {
  page: z.number().int().positive().optional().describe('Page number'),
  per_page: z.number().int().min(1).max(100).optional().describe('Results per page (1-100)'),
};
