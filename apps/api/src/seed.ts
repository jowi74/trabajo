import { db } from './db/client.js';
import { leadsTable, emailThreadsTable, emailMessagesTable } from './db/schema.js';

async function seed() {
  console.log('Seeding dummy conversations...');

  // ─── Conversación 1: Tech Innovation — Respondió (estado: Nuevo / Requiere acción) ───
  const [lead1] = await db.insert(leadsTable).values({
    domain: 'techinnovation.es',
    mainUrl: 'https://techinnovation.es',
    source: 'seed',
    score: 85,
    status: 'NEW',
  }).returning();

  const [thread1] = await db.insert(emailThreadsTable).values({
    leadId: lead1.id,
    subject: 'Dudas sobre la integración en Azure',
  }).returning();

  await db.insert(emailMessagesTable).values({
    threadId: thread1.id,
    leadId: lead1.id,
    direction: 'outbound',
    messageId: 'seed-msg-1',
    subject: 'Integra tus sistemas B2B con Scraperlead',
    bodyText: 'Hola Tech Innovation, he visto que trabajan mucho con cloud y tienen un gran volumen de datos B2B. Nuestro sistemas puede ayudarles a...',
    fromEmail: 'sales@scraperlead.com',
    toEmail: 'info@techinnovation.es',
    sentAt: new Date(Date.now() - 1000 * 60 * 60 * 5),
  });

  await db.insert(emailMessagesTable).values({
    threadId: thread1.id,
    leadId: lead1.id,
    direction: 'inbound',
    messageId: 'seed-msg-2',
    inReplyTo: 'seed-msg-1',
    subject: 'Re: Integra tus sistemas B2B con Scraperlead',
    bodyText: 'Hola! Nos interesa mucho tu propuesta. ¿Esto es compatible de forma nativa con nuestra infraestructura actual en Azure? Podemos agendar llamada el martes si os viene bien.',
    fromEmail: 'info@techinnovation.es',
    toEmail: 'sales@scraperlead.com',
    receivedAt: new Date(),
  });

  // ─── Conversación 2: Logística Pro — Sin respuesta (esperando) ───
  const [lead2] = await db.insert(leadsTable).values({
    domain: 'logistica-pro.com',
    mainUrl: 'https://logistica-pro.com',
    source: 'seed',
    score: 60,
    status: 'WAITING_REPLY',
  }).returning();

  const [thread2] = await db.insert(emailThreadsTable).values({
    leadId: lead2.id,
    subject: 'Optimización de rutas de transporte con IA',
  }).returning();

  await db.insert(emailMessagesTable).values({
    threadId: thread2.id,
    leadId: lead2.id,
    direction: 'outbound',
    messageId: 'seed-msg-3',
    subject: 'Optimización de rutas de transporte con IA',
    bodyText: 'Buenas equipo de Logística Pro, hemos diseñado un sistema algorítmico que consigue ahorrar un 20% en combustible. Les envío un caso de estudio adjunto para que lo valoren.',
    fromEmail: 'sales@scraperlead.com',
    toEmail: 'gerencia@logistica-pro.com',
    sentAt: new Date(Date.now() - 1000 * 60 * 60 * 48),
  });

  // ─── Conversación 3: Dental Clínica — Objeción recibida (MANUAL) ───
  const [lead3] = await db.insert(leadsTable).values({
    domain: 'clinica-dental-salud.es',
    mainUrl: 'https://clinica-dental-salud.es',
    source: 'seed',
    score: 72,
    status: 'MANUAL',
  }).returning();

  const [thread3] = await db.insert(emailThreadsTable).values({
    leadId: lead3.id,
    subject: 'Solución digital para la gestión de pacientes',
  }).returning();

  await db.insert(emailMessagesTable).values({
    threadId: thread3.id,
    leadId: lead3.id,
    direction: 'outbound',
    messageId: 'seed-msg-4',
    subject: 'Solución digital para clínicas dentales',
    bodyText: 'Estimado equipo de Clínica Dental Salud, ¿han considerado automatizar la gestión de citas y seguimientos de pacientes? Nuestra plataforma puede reducir un 40% las cancelaciones.',
    fromEmail: 'sales@scraperlead.com',
    toEmail: 'admin@clinica-dental-salud.es',
    sentAt: new Date(Date.now() - 1000 * 60 * 60 * 72),
  });

  await db.insert(emailMessagesTable).values({
    threadId: thread3.id,
    leadId: lead3.id,
    direction: 'inbound',
    messageId: 'seed-msg-5',
    inReplyTo: 'seed-msg-4',
    subject: 'Re: Solución digital para clínicas dentales',
    bodyText: 'Gracias por contactarnos. En este momento ya tenemos un sistema de gestión y no estamos buscando cambios. Posiblemente el año que viene nos interese, podéis contactar entonces.',
    fromEmail: 'admin@clinica-dental-salud.es',
    toEmail: 'sales@scraperlead.com',
    receivedAt: new Date(Date.now() - 1000 * 60 * 60 * 24),
  });

  console.log('✅ Seeded 3 conversations successfully!');
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
