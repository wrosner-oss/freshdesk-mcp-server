import { FreshDeskApiError } from './utils/errors.js';
import { parsePaginationHeaders, type PaginationInfo } from './utils/pagination.js';

export interface FreshDeskResponse<T> {
  data: T;
  pagination?: PaginationInfo;
  rateLimitRemaining?: number;
}

export class FreshDeskClient {
  private baseUrl: string;

  constructor(private domain: string) {
    this.baseUrl = `https://${domain}.freshdesk.com/api/v2`;
  }

  private buildAuth(apiKey: string): string {
    return 'Basic ' + Buffer.from(apiKey + ':X').toString('base64');
  }

  async request<T>(
    apiKey: string,
    method: string,
    path: string,
    options?: {
      body?: unknown;
      params?: Record<string, string | number | boolean | undefined>;
      page?: number;
      perPage?: number;
    },
  ): Promise<FreshDeskResponse<T>> {
    const url = new URL(`${this.baseUrl}${path}`);

    if (options?.params) {
      for (const [key, value] of Object.entries(options.params)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const page = options?.page ?? 1;
    const perPage = options?.perPage ?? 30;
    if (options?.page !== undefined) {
      url.searchParams.set('page', String(page));
    }
    if (options?.perPage !== undefined) {
      url.searchParams.set('per_page', String(perPage));
    }

    const headers: Record<string, string> = {
      'Authorization': this.buildAuth(apiKey),
      'Content-Type': 'application/json',
    };

    const fetchOptions: RequestInit = { method, headers };
    if (options?.body !== undefined) {
      fetchOptions.body = JSON.stringify(options.body);
    }

    const response = await fetch(url.toString(), fetchOptions);

    const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');

    if (!response.ok) {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = await response.text().catch(() => undefined);
      }
      throw new FreshDeskApiError(response.status, `FreshDesk API error`, body);
    }

    // 204 No Content
    if (response.status === 204) {
      return {
        data: undefined as T,
        rateLimitRemaining: rateLimitRemaining ? parseInt(rateLimitRemaining, 10) : undefined,
      };
    }

    const data = (await response.json()) as T;
    const pagination = parsePaginationHeaders(response.headers, page, perPage);

    return {
      data,
      pagination,
      rateLimitRemaining: rateLimitRemaining ? parseInt(rateLimitRemaining, 10) : undefined,
    };
  }

  async get<T>(apiKey: string, path: string, options?: {
    params?: Record<string, string | number | boolean | undefined>;
    page?: number;
    perPage?: number;
  }): Promise<FreshDeskResponse<T>> {
    return this.request<T>(apiKey, 'GET', path, options);
  }

  async post<T>(apiKey: string, path: string, body?: unknown): Promise<FreshDeskResponse<T>> {
    return this.request<T>(apiKey, 'POST', path, { body });
  }

  async put<T>(apiKey: string, path: string, body?: unknown): Promise<FreshDeskResponse<T>> {
    return this.request<T>(apiKey, 'PUT', path, { body });
  }

  async delete(apiKey: string, path: string): Promise<FreshDeskResponse<void>> {
    return this.request<void>(apiKey, 'DELETE', path);
  }
}
