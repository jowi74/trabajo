import { eq, asc } from 'drizzle-orm';
import { db } from '../db/client.js';
import { sequencesTable, sequenceStepsTable, leadSequenceStateTable } from '../db/schema.js';
import { ValidationError } from '../leads/repository.js';

export type SequenceStepInput = {
  stepNumber: number;
  delayHours: number;
  subject: string;
  body: string;
};

export type SequenceInput = {
  name: string;
  active?: boolean;
  steps: SequenceStepInput[];
};

export async function listSequences() {
  const sequences = await db.select().from(sequencesTable).orderBy(sequencesTable.name);
  
  // Para listados ligeros, podríamos retornar solo las secuencias, pero 
  // es conveniente cargar los steps aquí también o en getSequence.
  // Lo haremos en 2 queries simples para mantener compatibilidad Drizzle:
  const allSteps = await db.select().from(sequenceStepsTable).orderBy(asc(sequenceStepsTable.stepNumber));

  return sequences.map((seq) => ({
    ...seq,
    steps: allSteps.filter((step) => step.sequenceId === seq.id),
  }));
}

export async function getSequence(id: string) {
  const [sequence] = await db.select().from(sequencesTable).where(eq(sequencesTable.id, id)).limit(1);
  if (!sequence) throw new ValidationError('Sequence not found');

  const steps = await db
    .select()
    .from(sequenceStepsTable)
    .where(eq(sequenceStepsTable.sequenceId, id))
    .orderBy(asc(sequenceStepsTable.stepNumber));

  return { ...sequence, steps };
}

export async function createSequence(input: SequenceInput) {
  return await db.transaction(async (tx) => {
    const [sequence] = await tx
      .insert(sequencesTable)
      .values({ name: input.name, active: input.active ?? true })
      .returning();

    if (input.steps && input.steps.length > 0) {
      await tx.insert(sequenceStepsTable).values(
        input.steps.map((step) => ({
          sequenceId: sequence.id,
          ...step,
        }))
      );
    }

    return getSequence(sequence.id);
  });
}

export async function updateSequence(id: string, input: Partial<SequenceInput>) {
  return await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(sequencesTable).where(eq(sequencesTable.id, id)).limit(1);
    if (!existing) throw new ValidationError('Sequence not found');

    if (input.name !== undefined || input.active !== undefined) {
      await tx
        .update(sequencesTable)
        .set({
          name: input.name ?? existing.name,
          active: input.active ?? existing.active,
          updatedAt: new Date(),
        })
        .where(eq(sequencesTable.id, id));
    }

    if (input.steps !== undefined) {
      // Reemplazo completo de steps (Borrar actuales y crear nuevos)
      await tx.delete(sequenceStepsTable).where(eq(sequenceStepsTable.sequenceId, id));
      
      if (input.steps.length > 0) {
        await tx.insert(sequenceStepsTable).values(
          input.steps.map((step) => ({
            sequenceId: id,
            ...step,
          }))
        );
      }
    }

    return getSequence(id);
  });
}

export async function deleteSequence(id: string) {
  const [deleted] = await db.delete(sequencesTable).where(eq(sequencesTable.id, id)).returning();
  if (!deleted) throw new ValidationError('Sequence not found');
  return deleted;
}

export async function assignLeadToSequence(leadId: string, sequenceId: string) {
  const [existing] = await db
    .select()
    .from(leadSequenceStateTable)
    .where(eq(leadSequenceStateTable.leadId, leadId))
    .limit(1);

  if (existing) {
    if (existing.status === 'active') {
      throw new ValidationError('Lead is already actively assigned to a sequence');
    }
    // Si estaba terminada o pausada, la eliminaremos para reasignar (o podríamos actualizar). 
    // Por simplicidad, borramos el estado anterior.
    await db.delete(leadSequenceStateTable).where(eq(leadSequenceStateTable.leadId, leadId));
  }

  const [firstStep] = await db
    .select()
    .from(sequenceStepsTable)
    .where(eq(sequenceStepsTable.sequenceId, sequenceId))
    .orderBy(asc(sequenceStepsTable.stepNumber))
    .limit(1);

  if (!firstStep) {
    throw new ValidationError('Sequence has no steps to assign');
  }

  const nextRunAt = new Date();
  nextRunAt.setHours(nextRunAt.getHours() + firstStep.delayHours);

  const [assignment] = await db.insert(leadSequenceStateTable).values({
    leadId,
    sequenceId,
    currentStepId: firstStep.id,
    nextRunAt,
    status: 'active',
  }).returning();

  return assignment;
}

export async function unassignLeadFromSequence(leadId: string) {
  const [deleted] = await db
    .delete(leadSequenceStateTable)
    .where(eq(leadSequenceStateTable.leadId, leadId))
    .returning();
  
  if (!deleted) throw new ValidationError('Lead is not assigned to any sequence');
  return deleted;
}
