import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { emailMessagesTable, emailThreadsTable, leadsTable } from '../db/schema.js';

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

// ─── List all threads (inbox) ─────────────────────────────────────────────────

export async function listInboxThreads(opts: {
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: InboxThread[]; total: number }> {
  // Get all threads joined with leads + last message
  const rows = await db
    .select({
      threadId: emailThreadsTable.id,
      leadId: emailThreadsTable.leadId,
      subject: emailThreadsTable.subject,
      threadCreatedAt: emailThreadsTable.createdAt,
      threadUpdatedAt: emailThreadsTable.updatedAt,
      leadDomain: leadsTable.domain,
      leadMainUrl: leadsTable.mainUrl,
      leadStatus: leadsTable.status,
    })
    .from(emailThreadsTable)
    .innerJoin(leadsTable, eq(emailThreadsTable.leadId, leadsTable.id))
    .where(
      opts.q
        ? or(
            ilike(leadsTable.domain, `%${opts.q}%`),
            ilike(emailThreadsTable.subject, `%${opts.q}%`),
          )
        : undefined,
    )
    .orderBy(desc(emailThreadsTable.updatedAt))
    .limit(opts.limit ?? 50)
    .offset(opts.offset ?? 0);

  if (rows.length === 0) return { items: [], total: 0 };

  // Fetch last message + count for each thread
  const items: InboxThread[] = await Promise.all(
    rows.map(async (row) => {
      const [lastMsg] = await db
        .select()
        .from(emailMessagesTable)
        .where(eq(emailMessagesTable.threadId, row.threadId))
        .orderBy(desc(sql`COALESCE(sent_at, received_at)`))
        .limit(1);

      const [countResult] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(emailMessagesTable)
        .where(eq(emailMessagesTable.threadId, row.threadId));

      const ts = lastMsg?.sentAt ?? lastMsg?.receivedAt ?? row.threadUpdatedAt;

      return {
        id: row.threadId,
        leadId: row.leadId,
        leadDomain: row.leadDomain,
        leadName: row.leadDomain,
        leadStatus: row.leadStatus,
        subject: row.subject,
        lastMessageAt: new Date(ts).toISOString(),
        lastMessagePreview: lastMsg ? lastMsg.bodyText.slice(0, 120) : '',
        lastMessageDirection: (lastMsg?.direction ?? 'inbound') as 'inbound' | 'outbound',
        messageCount: countResult?.count ?? 0,
        createdAt: new Date(row.threadCreatedAt).toISOString(),
        updatedAt: new Date(row.threadUpdatedAt).toISOString(),
      };
    }),
  );

  const total = items.length;
  return { items, total };
}

// ─── Get single thread with messages ─────────────────────────────────────────

export async function getInboxThread(threadId: string): Promise<{
  thread: InboxThread;
  messages: InboxMessage[];
} | null> {
  const [row] = await db
    .select({
      threadId: emailThreadsTable.id,
      leadId: emailThreadsTable.leadId,
      subject: emailThreadsTable.subject,
      threadCreatedAt: emailThreadsTable.createdAt,
      threadUpdatedAt: emailThreadsTable.updatedAt,
      leadDomain: leadsTable.domain,
      leadMainUrl: leadsTable.mainUrl,
      leadStatus: leadsTable.status,
    })
    .from(emailThreadsTable)
    .innerJoin(leadsTable, eq(emailThreadsTable.leadId, leadsTable.id))
    .where(eq(emailThreadsTable.id, threadId))
    .limit(1);

  if (!row) return null;

  const messages = await db
    .select()
    .from(emailMessagesTable)
    .where(eq(emailMessagesTable.threadId, threadId))
    .orderBy(sql`COALESCE(sent_at, received_at) ASC`);

  const lastMsg = messages.at(-1);
  const ts = lastMsg?.sentAt ?? lastMsg?.receivedAt ?? row.threadUpdatedAt;

  return {
    thread: {
      id: row.threadId,
      leadId: row.leadId,
      leadDomain: row.leadDomain,
      leadName: row.leadDomain,
      leadStatus: row.leadStatus,
      subject: row.subject,
      lastMessageAt: new Date(ts).toISOString(),
      lastMessagePreview: lastMsg ? lastMsg.bodyText.slice(0, 120) : '',
      lastMessageDirection: (lastMsg?.direction ?? 'inbound') as 'inbound' | 'outbound',
      messageCount: messages.length,
      createdAt: new Date(row.threadCreatedAt).toISOString(),
      updatedAt: new Date(row.threadUpdatedAt).toISOString(),
    },
    messages: messages.map((m) => ({
      id: m.id,
      threadId: m.threadId,
      leadId: m.leadId,
      direction: m.direction,
      messageId: m.messageId,
      subject: m.subject,
      bodyText: m.bodyText,
      bodyHtml: m.bodyHtml,
      fromEmail: m.fromEmail,
      toEmail: m.toEmail,
      sentAt: m.sentAt ? new Date(m.sentAt).toISOString() : null,
      receivedAt: m.receivedAt ? new Date(m.receivedAt).toISOString() : null,
    })),
  };
}
