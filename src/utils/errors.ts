export class FreshDeskApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public responseBody?: unknown,
  ) {
    super(message);
    this.name = 'FreshDeskApiError';
  }
}

export function formatApiError(statusCode: number, body?: unknown): string {
  switch (statusCode) {
    case 401:
      return 'Invalid API key. Check your FreshDesk API key.';
    case 403:
      return 'Insufficient permissions. Your FreshDesk role may not allow this action.';
    case 404:
      return 'Resource not found. Verify the ID is correct.';
    case 409:
      return 'Conflict. The resource may have been modified by another request.';
    case 422: {
      if (body && typeof body === 'object' && 'errors' in body) {
        const errors = (body as { errors: Array<{ field: string; message: string }> }).errors;
        const details = errors.map((e) => `${e.field}: ${e.message}`).join('; ');
        return `Validation error: ${details}`;
      }
      return 'Validation error. Check your input parameters.';
    }
    case 429:
      return 'Rate limited by FreshDesk. Try again shortly.';
    default:
      return `FreshDesk API error (HTTP ${statusCode}).`;
  }
}

export function handleToolError(error: unknown): { content: Array<{ type: 'text'; text: string }>; isError: true } {
  if (error instanceof FreshDeskApiError) {
    return {
      content: [{ type: 'text', text: formatApiError(error.statusCode, error.responseBody) }],
      isError: true,
    };
  }
  if (error instanceof Error) {
    return {
      content: [{ type: 'text', text: error.message }],
      isError: true,
    };
  }
  return {
    content: [{ type: 'text', text: 'An unexpected error occurred.' }],
    isError: true,
  };
}
