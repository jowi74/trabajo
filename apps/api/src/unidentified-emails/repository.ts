import { eq, desc } from 'drizzle-orm';
import { db } from '../db/client.js';
import { unidentifiedEmailsTable, emailThreadsTable, emailMessagesTable, leadsTable } from '../db/schema.js';
import { ValidationError } from '../leads/repository.js';

export async function listUnidentifiedEmails() {
  return db
    .select()
    .from(unidentifiedEmailsTable)
    .orderBy(desc(unidentifiedEmailsTable.receivedAt));
}

export async function assignEmailToLead(unidentifiedEmailId: string, leadId: string) {
  // 1. Validar correo y lead
  const [unidentifiedMail] = await db
    .select()
    .from(unidentifiedEmailsTable)
    .where(eq(unidentifiedEmailsTable.id, unidentifiedEmailId))
    .limit(1);

  if (!unidentifiedMail) throw new ValidationError('Unidentified email not found');

  const [lead] = await db.select().from(leadsTable).where(eq(leadsTable.id, leadId)).limit(1);
  if (!lead) throw new ValidationError('Lead not found');

  // Transacción para asegurar la consistencia del movimiento
  return await db.transaction(async (tx) => {
    // 2. Buscar o crear hilo
    const [existingThread] = await tx
      .select()
      .from(emailThreadsTable)
      .where(eq(emailThreadsTable.leadId, leadId))
      .orderBy(desc(emailThreadsTable.createdAt))
      .limit(1);

    let threadId: string;
    if (existingThread) {
      threadId = existingThread.id;
      await tx.update(emailThreadsTable)
          .set({ updatedAt: new Date() })
          .where(eq(emailThreadsTable.id, threadId));
    } else {
      const [newThread] = await tx
        .insert(emailThreadsTable)
        .values({ leadId: leadId, subject: unidentifiedMail.subject })
        .returning();
      threadId = newThread.id;
    }

    // 3. Crear mensaje dentro del hilo
    const [newMessage] = await tx.insert(emailMessagesTable).values({
      threadId,
      leadId,
      direction: 'inbound',
      messageId: unidentifiedMail.messageId,
      subject: unidentifiedMail.subject,
      bodyText: unidentifiedMail.bodyText,
      bodyHtml: unidentifiedMail.bodyHtml,
      fromEmail: unidentifiedMail.fromEmail,
      toEmail: unidentifiedMail.toEmail,
      receivedAt: unidentifiedMail.receivedAt,
      inReplyTo: null,
    }).returning();

    // 4. Borrar de la cola y finalizar
    await tx.delete(unidentifiedEmailsTable).where(eq(unidentifiedEmailsTable.id, unidentifiedEmailId));

    return newMessage;
  });
}
