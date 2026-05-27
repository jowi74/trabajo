import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { imapConfigTable } from '../db/schema.js';
import { ValidationError } from '../leads/repository.js';

export type ImapConfigInput = {
  host: string;
  port: number;
  username: string;
  password?: string;
  secure?: boolean;
};

function toPublicConfig(row: typeof imapConfigTable.$inferSelect) {
  return {
    id: row.id,
    host: row.host,
    port: row.port,
    username: row.username,
    secure: row.secure,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    // password is intentionally omitted from responses
  };
}

export async function getImapConfig() {
  const [config] = await db
    .select()
    .from(imapConfigTable)
    .where(eq(imapConfigTable.active, true))
    .limit(1);
  return config ? toPublicConfig(config) : null;
}

export async function saveImapConfig(data: ImapConfigInput) {
  if (!data.host?.trim()) throw new ValidationError('host is required');
  if (!data.port || data.port < 1 || data.port > 65535) throw new ValidationError('port must be between 1 and 65535');
  if (!data.username?.trim()) throw new ValidationError('username is required');
  if (!data.password?.trim()) throw new ValidationError('password is required');

  // Deactivate any existing configs
  await db.update(imapConfigTable).set({ active: false });

  const [newConfig] = await db.insert(imapConfigTable).values({
    host: data.host.trim(),
    port: data.port,
    username: data.username.trim(),
    password: data.password,
    secure: data.secure ?? true,
    active: true,
  }).returning();

  return toPublicConfig(newConfig);
}

export async function testImapConnection(id?: string) {
  let config: typeof imapConfigTable.$inferSelect | undefined;

  if (id) {
    const [row] = await db.select().from(imapConfigTable).where(eq(imapConfigTable.id, id)).limit(1);
    config = row;
  } else {
    const [row] = await db.select().from(imapConfigTable).where(eq(imapConfigTable.active, true)).limit(1);
    config = row;
  }

  if (!config) throw new ValidationError('No IMAP configuration found');

  // Basic TCP connection test using Node.js net module
  const { createConnection } = await import('node:net');
  return new Promise<{ success: boolean; message: string }>((resolve) => {
    const socket = createConnection({ host: config!.host, port: config!.port }, () => {
      socket.destroy();
      resolve({ success: true, message: `Connected to ${config!.host}:${config!.port} successfully` });
    });
    socket.setTimeout(5000);
    socket.on('timeout', () => {
      socket.destroy();
      resolve({ success: false, message: `Connection to ${config!.host}:${config!.port} timed out` });
    });
    socket.on('error', (err) => {
      resolve({ success: false, message: `Connection failed: ${err.message}` });
    });
  });
}
