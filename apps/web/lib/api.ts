// ─── API client for Scraperlead ───────────────────────────────────────────────
// Centralised fetch helper used by all Next.js Server Components and Client
// Components. The base URL comes from the NEXT_PUBLIC_API_URL env variable
// (defaults to http://localhost:4000 for local dev).

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
    // Disable Next.js cache for mutations; use revalidation for lists
    cache: init?.method && init.method !== 'GET' ? 'no-store' : undefined,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, (body as { error?: string }).error ?? res.statusText);
  }

  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type InboxThread = {
  id: string;
  leadId: string;
  leadDomain: string;
  leadName: string;
  leadStatus: string;
  subject: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  lastMessageDirection: 'inbound' | 'outbound';
  messageCount: number;
  createdAt: string;
  updatedAt: string;
};

export type InboxMessage = {
  id: string;
  threadId: string;
  leadId: string;
  direction: 'inbound' | 'outbound';
  messageId: string;
  subject: string;
  bodyText: string;
  bodyHtml: string | null;
  fromEmail: string;
  toEmail: string;
  sentAt: string | null;
  receivedAt: string | null;
};

// ─── Inbox endpoints ──────────────────────────────────────────────────────────

export function getInboxList(q?: string): Promise<{ items: InboxThread[]; total: number }> {
  const params = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiFetch(`/inbox${params}`, { cache: 'no-store' } as RequestInit);
}

export function getInboxThread(id: string): Promise<{
  thread: InboxThread;
  messages: InboxMessage[];
}> {
  return apiFetch(`/inbox/${id}`, { next: { revalidate: 0 } } as RequestInit);
}

// ─── Send email ───────────────────────────────────────────────────────────────

export function sendReply(
  leadId: string,
  payload: { toEmail: string; subject: string; bodyText: string },
): Promise<{ item: { threadId: string; messageId: string; token: string; sentAt: string } }> {
  return apiFetch(`/leads/${leadId}/email`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateAiReply(threadId: string): Promise<{ item: { subject: string; bodyText: string } }> {
  return apiFetch(`/inbox/${threadId}/generate-reply`, {
    method: 'POST',
  });
}

export async function checkDomainBlocked(domain: string): Promise<boolean> {
  try {
    const data = await apiFetch<{ items: { domain: string }[] }>('/domain-blocks', { cache: 'no-store' } as RequestInit);
    return data.items.some((b) => b.domain === domain);
  } catch {
    return false;
  }
}

