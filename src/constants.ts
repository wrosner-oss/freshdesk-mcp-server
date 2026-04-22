import dotenv from 'dotenv';

dotenv.config();

export const FRESHDESK_DOMAIN = process.env.FRESHDESK_DOMAIN || '';
export const FRESHDESK_API_KEY = process.env.FRESHDESK_API_KEY || '';
export const MCP_AUTH_TOKEN = process.env.MCP_AUTH_TOKEN || '';
export const MCP_SERVER_URL = process.env.MCP_SERVER_URL || '';
export const PORT = parseInt(process.env.PORT || '3000', 10);
export const HOST = process.env.HOST || '0.0.0.0';
export const TRANSPORT = process.env.TRANSPORT || 'http';
