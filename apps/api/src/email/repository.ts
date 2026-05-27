import { randomBytes } from 'node:crypto';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { emailMessagesTable, emailThreadsTable, leadsTable, smtpConfigTable } from '../db/schema.js';
import { ValidationError } from '../leads/repository.js';
import { isDomainBlocked } from '../domain-blocks/repository.js';

// ─── Rate limit config ────────────────────────────────────────────────────────
const RATE_LIMIT_PER_DOMAIN_PER_DAY = Number(process.env.EMAIL_RATE_LIMIT_PER_DOMAIN ?? '3');
const GLOBAL_RATE_LIMIT_PER_DAY = Number(process.env.GLOBAL_RATE_LIMIT_PER_DAY ?? '500');

// ─── Token generator ─────────────────────────────────────────────────────────
function generateSendToken(): string {
  const hex = randomBytes(3).toString('hex').toUpperCase();
  return `L-${hex}`;
}

// ─── Custom errors ────────────────────────────────────────────────────────────
export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}

// ─── Rate limit check (P2-06) ─────────────────────────────────────────────────
export async function getDomainEmailCountToday(domain: string): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [result] = await db
    .select({ total: count() })
    .from(emailMessagesTable)
    .innerJoin(leadsTable, eq(emailMessagesTable.leadId, leadsTable.id))
    .where(
      and(
        eq(leadsTable.domain, domain),
        eq(emailMessagesTable.direction, 'outbound'),
        gte(emailMessagesTable.sentAt, startOfDay),
      ),
    );

  return result?.total ?? 0;
}

export async function checkDomainRateLimit(domain: string): Promise<void> {
  const sentCount = await getDomainEmailCountToday(domain);
  if (sentCount >= RATE_LIMIT_PER_DOMAIN_PER_DAY) {
    throw new RateLimitError(
      `Rate limit exceeded: ${sentCount}/${RATE_LIMIT_PER_DOMAIN_PER_DAY} emails sent to domain "${domain}" today`,
    );
  }
}

export async function getGlobalEmailCountToday(): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [result] = await db
    .select({ total: count() })
    .from(emailMessagesTable)
    .where(
      and(
        eq(emailMessagesTable.direction, 'outbound'),
        gte(emailMessagesTable.sentAt, startOfDay),
      ),
    );

  return result?.total ?? 0;
}

export async function checkGlobalRateLimit(): Promise<void> {
  const sentCount = await getGlobalEmailCountToday();
  if (sentCount >= GLOBAL_RATE_LIMIT_PER_DAY) {
    throw new RateLimitError(
      `Global rate limit exceeded: ${sentCount}/${GLOBAL_RATE_LIMIT_PER_DAY} total emails sent today across all leads`,
    );
  }
}

// ─── Send email (P2-05) ───────────────────────────────────────────────────────
export type SendEmailInput = {
  leadId: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
};

export type SendEmailResult = {
  threadId: string;
  messageId: string;
  token: string;
  sentAt: string;
};

export async function sendEmailToLead(input: SendEmailInput): Promise<SendEmailResult> {
  // 1. Validate lead exists
  const [lead] = await db.select().from(leadsTable).where(eq(leadsTable.id, input.leadId)).limit(1);
  if (!lead) throw new ValidationError('Lead not found');

  // 1b. Check if domain is blocked (ST-805)
  const isBlocked = await isDomainBlocked(lead.domain);
  if (isBlocked) {
    throw new ValidationError(`Domain "${lead.domain}" is blocked. Cannot send email.`);
  }

  // 2. Rate limit check (P2-06 and TX-04)
  await checkGlobalRateLimit();
  await checkDomainRateLimit(lead.domain);

  // 3. Get active SMTP config
  const [smtpConfig] = await db.select().from(smtpConfigTable).where(eq(smtpConfigTable.active, true)).limit(1);
  if (!smtpConfig) {
    throw new ValidationError('No active SMTP configuration found. Configure SMTP first via POST /smtp/config');
  }

  // 4. Generate unique token and message-id
  const token = generateSendToken();
  const messageId = `${token}-${Date.now()}@scraperlead`;
  const sentAt = new Date();

  // 5. Create or reuse an existing thread for this lead
  const [existingThread] = await db
    .select()
    .from(emailThreadsTable)
    .where(eq(emailThreadsTable.leadId, input.leadId))
    .orderBy(sql`created_at DESC`)
    .limit(1);

  let threadId: string;
  if (existingThread) {
    threadId = existingThread.id;
    await db.update(emailThreadsTable).set({ updatedAt: sentAt }).where(eq(emailThreadsTable.id, threadId));
  } else {
    const [newThread] = await db
      .insert(emailThreadsTable)
      .values({ leadId: input.leadId, subject: input.subject })
      .returning();
    threadId = newThread.id;
  }

  // 6. Register message in BD (direction=outbound)
  await db.insert(emailMessagesTable).values({
    threadId,
    leadId: input.leadId,
    direction: 'outbound',
    messageId,
    subject: input.subject,
    bodyText: input.bodyText,
    bodyHtml: input.bodyHtml ?? null,
    fromEmail: smtpConfig.fromEmail,
    toEmail: input.toEmail,
    sentAt,
  });

  // 7. Log SMTP action (real nodemailer integration = P3-09)
  console.log(`[email] Token=${token} | ${smtpConfig.fromEmail} → ${input.toEmail} via ${smtpConfig.host}:${smtpConfig.port}`);

  return { threadId, messageId, token, sentAt: sentAt.toISOString() };
}

// ─── List emails for a lead ───────────────────────────────────────────────────
export async function listLeadEmails(leadId: string) {
  return db
    .select()
    .from(emailMessagesTable)
    .where(eq(emailMessagesTable.leadId, leadId))
    .orderBy(sql`COALESCE(sent_at, received_at) DESC`);
}
