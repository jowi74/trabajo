import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { blockedDomainsTable } from '../db/schema.js';

export async function getBlockedDomains() {
  const records = await db
    .select()
    .from(blockedDomainsTable)
    .orderBy(blockedDomainsTable.createdAt);

  return records;
}

export async function addBlockedDomain(domain: string, reason?: string) {
  const [record] = await db
    .insert(blockedDomainsTable)
    .values({
      domain,
      reason,
    })
    .onConflictDoNothing({ target: blockedDomainsTable.domain })
    .returning();

  return record;
}

export async function isDomainBlocked(domain: string): Promise<boolean> {
  const record = await db
    .select({ id: blockedDomainsTable.id })
    .from(blockedDomainsTable)
    .where(eq(blockedDomainsTable.domain, domain))
    .limit(1);

  return record.length > 0;
}
