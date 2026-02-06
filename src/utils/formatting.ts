const PRIORITY_MAP: Record<number, string> = {
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Urgent',
};

const STATUS_MAP: Record<number, string> = {
  2: 'Open',
  3: 'Pending',
  4: 'Resolved',
  5: 'Closed',
};

const SOURCE_MAP: Record<number, string> = {
  1: 'Email',
  2: 'Portal',
  3: 'Phone',
  7: 'Chat',
  9: 'Feedback Widget',
  10: 'Outbound Email',
};

export function formatPriority(priority: number): string {
  return PRIORITY_MAP[priority] ?? `Unknown (${priority})`;
}

export function formatStatus(status: number): string {
  return STATUS_MAP[status] ?? `Unknown (${status})`;
}

export function formatSource(source: number): string {
  return SOURCE_MAP[source] ?? `Unknown (${source})`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  return d.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

export function truncateHtml(html: string | null | undefined, maxLength = 500): string {
  if (!html) return '';
  const text = html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '... [truncated]';
}

export function formatTicketSummary(ticket: Record<string, unknown>): string {
  const lines = [
    `#${ticket.id}: ${ticket.subject}`,
    `Status: ${formatStatus(ticket.status as number)} | Priority: ${formatPriority(ticket.priority as number)}`,
  ];
  if (ticket.type) lines.push(`Type: ${ticket.type}`);
  if (ticket.agent_id) lines.push(`Agent ID: ${ticket.agent_id}`);
  if (ticket.group_id) lines.push(`Group ID: ${ticket.group_id}`);
  if (ticket.requester_id) lines.push(`Requester ID: ${ticket.requester_id}`);
  if (ticket.source) lines.push(`Source: ${formatSource(ticket.source as number)}`);
  if (ticket.tags && Array.isArray(ticket.tags) && ticket.tags.length > 0) {
    lines.push(`Tags: ${(ticket.tags as string[]).join(', ')}`);
  }
  lines.push(`Created: ${formatDate(ticket.created_at as string)}`);
  lines.push(`Updated: ${formatDate(ticket.updated_at as string)}`);
  if (ticket.due_by) lines.push(`Due by: ${formatDate(ticket.due_by as string)}`);
  return lines.join('\n');
}

export function formatTicketDetail(ticket: Record<string, unknown>): string {
  const lines = [formatTicketSummary(ticket)];
  if (ticket.description_text || ticket.description) {
    lines.push('');
    lines.push('--- Description ---');
    lines.push(truncateHtml((ticket.description_text ?? ticket.description) as string, 2000));
  }
  if (ticket.cc_emails && Array.isArray(ticket.cc_emails) && ticket.cc_emails.length > 0) {
    lines.push(`CC: ${(ticket.cc_emails as string[]).join(', ')}`);
  }
  if (ticket.custom_fields && typeof ticket.custom_fields === 'object') {
    const cf = ticket.custom_fields as Record<string, unknown>;
    const entries = Object.entries(cf).filter(([, v]) => v != null);
    if (entries.length > 0) {
      lines.push('');
      lines.push('--- Custom Fields ---');
      for (const [k, v] of entries) {
        lines.push(`${k}: ${v}`);
      }
    }
  }
  return lines.join('\n');
}

export function formatContactSummary(contact: Record<string, unknown>): string {
  const lines = [
    `ID: ${contact.id} | ${contact.name ?? 'Unnamed'}`,
  ];
  if (contact.email) lines.push(`Email: ${contact.email}`);
  if (contact.phone) lines.push(`Phone: ${contact.phone}`);
  if (contact.company_id) lines.push(`Company ID: ${contact.company_id}`);
  if (contact.active !== undefined) lines.push(`Active: ${contact.active}`);
  return lines.join('\n');
}

export function formatAgentSummary(agent: Record<string, unknown>): string {
  const contact = (agent.contact ?? {}) as Record<string, unknown>;
  const lines = [
    `ID: ${agent.id} | ${contact.name ?? 'Unnamed'}`,
  ];
  if (contact.email) lines.push(`Email: ${contact.email}`);
  if (agent.ticket_scope) lines.push(`Scope: ${agent.ticket_scope}`);
  if (agent.available !== undefined) lines.push(`Available: ${agent.available}`);
  if (agent.group_ids && Array.isArray(agent.group_ids)) {
    lines.push(`Groups: ${(agent.group_ids as number[]).join(', ')}`);
  }
  return lines.join('\n');
}

export function formatCompanySummary(company: Record<string, unknown>): string {
  const lines = [
    `ID: ${company.id} | ${company.name ?? 'Unnamed'}`,
  ];
  if (company.domains && Array.isArray(company.domains)) {
    lines.push(`Domains: ${(company.domains as string[]).join(', ')}`);
  }
  if (company.description) lines.push(`Description: ${truncateHtml(company.description as string, 200)}`);
  return lines.join('\n');
}

export function formatConversation(conv: Record<string, unknown>): string {
  const lines = [
    `[${conv.incoming ? 'Incoming' : 'Outgoing'}] ID: ${conv.id}`,
    `From: ${conv.from_email ?? 'N/A'} | Created: ${formatDate(conv.created_at as string)}`,
    `Private: ${conv.private ?? false}`,
  ];
  if (conv.body_text || conv.body) {
    lines.push(truncateHtml((conv.body_text ?? conv.body) as string, 1000));
  }
  return lines.join('\n');
}

export function formatTimeEntry(entry: Record<string, unknown>): string {
  const lines = [
    `ID: ${entry.id} | Agent ID: ${entry.agent_id}`,
    `Time spent: ${entry.time_spent ?? 'N/A'}`,
    `Billable: ${entry.billable ?? false}`,
  ];
  if (entry.note) lines.push(`Note: ${entry.note}`);
  lines.push(`Created: ${formatDate(entry.created_at as string)}`);
  return lines.join('\n');
}
