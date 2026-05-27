import { and, desc, eq, ilike, gte, lte } from 'drizzle-orm';
import { db } from '../db/client.js';
import { leadsTable } from '../db/schema.js';
import { isLeadStatus, type LeadStatus } from '@scraperlead/types';
import { canTransitionLeadStatus } from './status.js';
import { normalizeImportLeadPayload, type ImportLeadPayload, ValidationError } from './validation.js';
export { ValidationError, normalizeDomain, normalizeImportLeadPayload, type ImportLeadPayload } from './validation.js';

export type LeadSummary = {
  id: string;
  domain: string;
  mainUrl: string;
  source: string;
  score: number;
  status: LeadStatus;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ListLeadsFilters = {
  query?: string;
  status?: string;
  minScore?: string;
  maxScore?: string;
  assignedTo?: string;
};

function toLeadSummary(row: typeof leadsTable.$inferSelect): LeadSummary {
  return {
    id: row.id,
    domain: row.domain,
    mainUrl: row.mainUrl,
    source: row.source,
    score: row.score,
    status: row.status,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeScoreFilter(value: string | undefined, label: string) {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw new ValidationError(`${label} must be a number between 0 and 100`);
  }

  return Math.round(parsed);
}

export async function listLeads(filters: ListLeadsFilters = {}): Promise<LeadSummary[]> {
  const conditions = [];
  const normalizedQuery = filters.query?.trim();
  const normalizedMinScore = normalizeScoreFilter(filters.minScore, 'minScore');
  const normalizedMaxScore = normalizeScoreFilter(filters.maxScore, 'maxScore');

  if (normalizedQuery) {
    conditions.push(ilike(leadsTable.domain, `%${normalizedQuery}%`));
  }

  if (filters.status) {
    if (!isLeadStatus(filters.status)) {
      throw new ValidationError('status filter is invalid');
    }
    conditions.push(eq(leadsTable.status, filters.status));
  }

  if (normalizedMinScore !== undefined) {
    conditions.push(gte(leadsTable.score, normalizedMinScore));
  }

  if (normalizedMaxScore !== undefined) {
    conditions.push(lte(leadsTable.score, normalizedMaxScore));
  }

  if (filters.assignedTo) {
    conditions.push(eq(leadsTable.assignedTo, filters.assignedTo));
  }

  const rows = await db
    .select()
    .from(leadsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(leadsTable.updatedAt), desc(leadsTable.createdAt));
  return rows.map(toLeadSummary);
}

export async function importLead(payload: ImportLeadPayload): Promise<LeadSummary> {
  const newLead = normalizeImportLeadPayload(payload);
  const rows = await db
    .insert(leadsTable)
    .values(newLead)
    .onConflictDoUpdate({
      target: leadsTable.domain,
      set: {
        mainUrl: newLead.mainUrl,
        source: newLead.source,
        score: newLead.score,
        updatedAt: new Date(),
      },
    })
    .returning();

  return toLeadSummary(rows[0]);
}

export async function updateLeadStatus(id: string, nextStatus: LeadStatus): Promise<LeadSummary> {
  const rows = await db
    .select()
    .from(leadsTable)
    .where(eq(leadsTable.id, id))
    .limit(1);

  const currentLead = rows[0];
  if (!currentLead) {
    throw new ValidationError('Lead not found');
  }

  if (!canTransitionLeadStatus(currentLead.status, nextStatus)) {
    throw new ValidationError(`Transition ${currentLead.status} -> ${nextStatus} is not allowed`);
  }

  const updatedRows = await db
    .update(leadsTable)
    .set({
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(leadsTable.id, id))
    .returning();

  return toLeadSummary(updatedRows[0]);
}

export async function assignLeadToUser(id: string, assignedTo: string | null): Promise<LeadSummary> {
  const rows = await db
    .update(leadsTable)
    .set({
      assignedTo,
      updatedAt: new Date(),
    })
    .where(eq(leadsTable.id, id))
    .returning();

  if (!rows[0]) throw new ValidationError('Lead not found');

  return toLeadSummary(rows[0]);
}

export async function getLeadById(id: string): Promise<LeadSummary | null> {
  const rows = await db
    .select()
    .from(leadsTable)
    .where(eq(leadsTable.id, id))
    .limit(1);

  return rows[0] ? toLeadSummary(rows[0]) : null;
}
