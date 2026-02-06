import { z } from 'zod';

export const listCompaniesSchema = {
  page: z.number().int().positive().optional().describe('Page number'),
  per_page: z.number().int().min(1).max(100).optional().describe('Results per page (1-100)'),
};

export const getCompanySchema = {
  company_id: z.number().int().positive().describe('The company ID'),
};
