export interface PaginationInfo {
  page: number;
  per_page: number;
  has_more: boolean;
}

export function parsePaginationHeaders(headers: Headers, currentPage: number, perPage: number): PaginationInfo {
  const linkHeader = headers.get('link');
  const hasMore = linkHeader != null && linkHeader.includes('rel="next"');
  return {
    page: currentPage,
    per_page: perPage,
    has_more: hasMore,
  };
}

export function formatPaginationFooter(info: PaginationInfo): string {
  const parts = [`Page ${info.page} (${info.per_page} per page)`];
  if (info.has_more) {
    parts.push(`More results available — request page ${info.page + 1}`);
  } else {
    parts.push('No more results.');
  }
  return parts.join(' | ');
}
