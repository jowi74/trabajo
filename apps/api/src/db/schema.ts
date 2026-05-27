import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { LEAD_STATUSES } from '@scraperlead/types';

export const leadStatusEnum = pgEnum('lead_status', LEAD_STATUSES);

export const emailDirectionEnum = pgEnum('email_direction', [
  'inbound',
  'outbound',
]);

export const userRoleEnum = pgEnum('user_role', ['admin', 'sales', 'ops', 'ia_qa']);

export const usersTable = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').default('sales').notNull(),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const queriesTable = pgTable('queries', {
  id: uuid('id').defaultRandom().primaryKey(),
  niche: text('niche').notNull(),
  location: text('location'),
  keywords: text('keywords').array().notNull(),
  language: text('language'),
  intentSignal: text('intent_signal'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const leadsTable = pgTable('leads', {
  id: uuid('id').defaultRandom().primaryKey(),

  domain: text('domain').notNull(),
  mainUrl: text('main_url').notNull(),
  source: text('source').notNull(),

  assignedTo: uuid('assigned_to').references(() => usersTable.id, { onDelete: 'set null' }), // P2-11 Asignación de rol/owner

  score: integer('score').notNull(),
  status: leadStatusEnum('status').notNull(),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  domainUniqueIdx: uniqueIndex('leads_domain_unique_idx').on(table.domain),
  scoreRangeCheck: check(
    'leads_score_range_check',
    sql`${table.score} >= 0 AND ${table.score} <= 100`,
  ),
}));

export const discoveredUrlsTable = pgTable('discovered_urls', {
  id: uuid('id').defaultRandom().primaryKey(),

  queryId: uuid('query_id').references(() => queriesTable.id, { onDelete: 'cascade' }),
  query: text('query').default('').notNull(), // Campo bootstrap restaurado 
  url: text('url').notNull(),
  domain: text('domain').notNull(),

  title: text('title').notNull(),
  snippet: text('snippet').notNull(),

  score: integer('score').notNull(),
  status: text('status').notNull(),

  leadId: uuid('lead_id').references(() => leadsTable.id),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  discoveredUrlUniqueIdx: uniqueIndex('discovered_urls_url_unique_idx').on(table.url),
}));

export const leadContactsTable = pgTable('lead_contacts', {
  id: uuid('id').defaultRandom().primaryKey(),

  leadId: uuid('lead_id')
    .notNull()
    .references(() => leadsTable.id, { onDelete: 'cascade' }),

  type: text('type').notNull(),
  value: text('value').notNull(),
  label: text('label').notNull(),

  isPrimary: boolean('is_primary').default(false).notNull(),

  evidenceUrl: text('evidence_url'),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const activitiesTable = pgTable('activities', {
  id: uuid('id').defaultRandom().primaryKey(),

  leadId: uuid('lead_id')
    .notNull()
    .references(() => leadsTable.id, { onDelete: 'cascade' }),

  type: text('type').notNull(),
  message: text('message').notNull(),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const leadProfileTable = pgTable('lead_profile', {
  leadId: uuid('lead_id')
    .primaryKey()
    .references(() => leadsTable.id, { onDelete: 'cascade' }),

  summary: text('summary').notNull(),
  niche: text('niche').notNull(),

  language: text('language').notNull(),
  tone: text('tone').notNull(),

  suggestedPitch: text('suggested_pitch').notNull(),

  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const emailThreadsTable = pgTable('email_threads', {
  id: uuid('id').defaultRandom().primaryKey(),

  leadId: uuid('lead_id')
    .notNull()
    .references(() => leadsTable.id, { onDelete: 'cascade' }),

  subject: text('subject').notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const emailMessagesTable = pgTable('email_messages', {
  id: uuid('id').defaultRandom().primaryKey(),

  threadId: uuid('thread_id')
    .notNull()
    .references(() => emailThreadsTable.id, { onDelete: 'cascade' }),

  leadId: uuid('lead_id')
    .notNull()
    .references(() => leadsTable.id, { onDelete: 'cascade' }),

  direction: emailDirectionEnum('direction').notNull(),

  messageId: text('message_id').notNull(),

  inReplyTo: text('in_reply_to'),
  references: text('references').array(),

  subject: text('subject').notNull(),
  bodyText: text('body_text').notNull(),
  bodyHtml: text('body_html'),

  fromEmail: text('from_email').notNull(),
  toEmail: text('to_email').notNull(),

  sentAt: timestamp('sent_at'),
  receivedAt: timestamp('received_at'),

  processed: boolean('processed').default(false).notNull(),
});

export const smtpConfigTable = pgTable('smtp_config', {
  id: uuid('id').defaultRandom().primaryKey(),

  host: text('host').notNull(),
  port: integer('port').notNull(),
  username: text('username').notNull(),
  // NOTE: In production, encrypt this value before storing
  password: text('password').notNull(),
  fromEmail: text('from_email').notNull(),
  fromName: text('from_name'),

  secure: boolean('secure').default(true).notNull(),
  active: boolean('active').default(true).notNull(),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const blockedDomainsTable = pgTable('blocked_domains', {
  id: uuid('id').defaultRandom().primaryKey(),
  domain: text('domain').notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  domainUniqueIdx: uniqueIndex('blocked_domains_unique_idx').on(table.domain),
}));

export const sequencesTable = pgTable('sequences', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sequenceStepsTable = pgTable('sequence_steps', {
  id: uuid('id').defaultRandom().primaryKey(),
  
  sequenceId: uuid('sequence_id')
    .notNull()
    .references(() => sequencesTable.id, { onDelete: 'cascade' }),
    
  stepNumber: integer('step_number').notNull(),
  delayHours: integer('delay_hours').notNull(),
  
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const leadSequenceStateTable = pgTable('lead_sequence_state', {
  id: uuid('id').defaultRandom().primaryKey(),
  
  leadId: uuid('lead_id')
    .notNull()
    .references(() => leadsTable.id, { onDelete: 'cascade' }),
    
  sequenceId: uuid('sequence_id')
    .notNull()
    .references(() => sequencesTable.id, { onDelete: 'cascade' }),
    
  currentStepId: uuid('current_step_id')
    .references(() => sequenceStepsTable.id), // nullable para indicar completado si el step = null, o se usa status
    
  nextRunAt: timestamp('next_run_at', { withTimezone: true }),
  status: text('status').default('active').notNull(), // e.g., 'active', 'paused', 'finished'
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  leadUniqueSequenceIdx: uniqueIndex('lead_sequence_unique').on(table.leadId),
}));

export const imapConfigTable = pgTable('imap_config', {
  id: uuid('id').defaultRandom().primaryKey(),
  host: text('host').notNull(),
  port: integer('port').notNull(),
  username: text('username').notNull(),
  password: text('password').notNull(),
  secure: boolean('secure').default(true).notNull(),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const unidentifiedEmailsTable = pgTable('unidentified_emails', {
  id: uuid('id').defaultRandom().primaryKey(),
  messageId: text('message_id').notNull(),
  subject: text('subject').notNull(),
  bodyText: text('body_text').notNull(),
  bodyHtml: text('body_html'),
  fromEmail: text('from_email').notNull(),
  toEmail: text('to_email').notNull(),
  receivedAt: timestamp('received_at').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});