import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { isLeadStatus, type LeadStatus } from '@scraperlead/types';
import { getOpsDashboardSummary, listAutomationRules, listEmailThreads, listWorkerJobs } from './bootstrap/repository.js';
import { runDiscovery, listDiscoveryBatches, listDiscoveredUrls, type DiscoveryInput } from './discovery/repository.js';
import { persistLeadProfile } from './enrich/repository.js';
import { getLeadDetail, persistScrapeResult } from './lead-detail/repository.js';
import {
  importLead,
  listLeads,
  updateLeadStatus,
  assignLeadToUser,
  type ImportLeadPayload,
  ValidationError,
} from './leads/repository.js';
import {
  createQuery,
  deleteQuery,
  getQueryDetail,
  listQueries,
  updateQuery,
  type QueryInput,
} from './queries/repository.js';
import {
  getSmtpConfig,
  saveSmtpConfig,
  testSmtpConnection,
  type SmtpConfigInput,
} from './smtp/repository.js';
import {
  getImapConfig,
  saveImapConfig,
  testImapConnection,
  type ImapConfigInput,
} from './imap/repository.js';
import {
  listUnidentifiedEmails,
  assignEmailToLead,
} from './unidentified-emails/repository.js';
import {
  listLeadEmails,
  RateLimitError,
  sendEmailToLead,
  type SendEmailInput,
} from './email/repository.js';
import {
  listInboxThreads,
  getInboxThread,
} from './email/inbox-repository.js';
import {
  getBlockedDomains,
  addBlockedDomain,
} from './domain-blocks/repository.js';
import { generateSuggestedReply } from './ai/repository.js';
import {
  listSequences,
  getSequence,
  createSequence,
  updateSequence,
  deleteSequence,
  assignLeadToSequence,
  unassignLeadFromSequence,
  type SequenceInput,
} from './sequences/repository.js';
import { authenticate, generateToken, AuthError } from './auth/middleware.js';

const MAX_JSON_BODY_BYTES = 1024 * 1024;

class RequestTooLargeError extends Error {
  constructor() {
    super('Request body exceeds the 1 MB limit');
    this.name = 'RequestTooLargeError';
  }
}

function logError(context: string, error: unknown) {
  console.error(`[api] ${context}`, error);
}

function applyCorsHeaders(response: ServerResponse) {
  response.setHeader('access-control-allow-origin', process.env.CORS_ALLOW_ORIGIN ?? '*');
  response.setHeader('access-control-allow-methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  response.setHeader('access-control-allow-headers', 'content-type,accept');
}

function sendJson(response: ServerResponse, statusCode: number, payload: unknown) {
  applyCorsHeaders(response);
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

async function readJsonBody<T>(request: IncomingMessage): Promise<T> {
  let rawBody = '';
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_JSON_BODY_BYTES) {
      throw new RequestTooLargeError();
    }

    rawBody += chunk.toString('utf8');
  }

  if (rawBody.trim().length === 0) {
    throw new ValidationError('Request body is required');
  }

  return JSON.parse(rawBody) as T;
}

async function routeRequest(request: IncomingMessage, response: ServerResponse) {
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://localhost');
  const pathname = url.pathname;
  const pathParts = pathname.split('/').filter(Boolean);
  console.log(`[API_DEBUG] Incoming: ${method} ${pathname}`);

  if (method === 'OPTIONS') {
    applyCorsHeaders(response);
    response.writeHead(204);
    response.end();
    return;
  }

  if (method === 'GET' && pathname === '/health') {
    return sendJson(response, 200, {
      service: 'api',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  }

  // ─── AUTH (TX-03) ───
  if (method === 'POST' && pathname === '/auth/login') {
    try {
      const payload = await readJsonBody<{ userId: string; email: string; role: string }>(request);
      if (!payload.userId || !payload.email || !payload.role) {
        throw new ValidationError('Faltan datos para el login (userId, email, role)');
      }
      const token = generateToken(payload.userId, payload.email, payload.role);
      return sendJson(response, 200, { token });
    } catch (error) {
      logError('Login error', error);
      return sendJson(response, 400, { error: 'Invalid login payload' });
    }
  }

  if (method === 'GET' && pathname === '/') {
    return sendJson(response, 200, {
      service: 'api',
      message: 'Scraperlead API base running',
    });
  }

  if (method === 'GET' && pathname === '/leads') {
    try {
      const items = await listLeads({
        query: url.searchParams.get('q') ?? undefined,
        status: url.searchParams.get('status') ?? undefined,
        minScore: url.searchParams.get('minScore') ?? undefined,
        maxScore: url.searchParams.get('maxScore') ?? undefined,
        assignedTo: url.searchParams.get('assignedTo') ?? undefined,
      });
      return sendJson(response, 200, {
        items,
        total: items.length,
      });
    } catch (error) {
      logError('Could not list leads', error);
      return sendJson(response, 500, {
        error: 'Could not read leads from database',
      });
    }
  }

  if (method === 'GET' && pathParts.length === 2 && pathParts[0] === 'leads') {
    try {
      const item = await getLeadDetail(pathParts[1]);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) {
        return sendJson(response, 404, { error: error.message });
      }

      logError('Could not read lead detail', error);
      return sendJson(response, 500, { error: 'Could not read lead detail' });
    }
  }

  if (method === 'GET' && pathname === '/discovery') {
    const items = await listDiscoveryBatches();
    const discovered = await listDiscoveredUrls(url.searchParams.get('query') ?? undefined);
    return sendJson(response, 200, { items, discovered, total: items.length });
  }

  if (method === 'POST' && pathname === '/discovery/run') {
    try {
      const payload = await readJsonBody<DiscoveryInput>(request);
      const item = await runDiscovery(payload);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) {
        return sendJson(response, 400, { error: 'Invalid JSON payload' });
      }

      if (error instanceof ValidationError) {
        return sendJson(response, 422, { error: error.message });
      }

      logError('Could not run discovery', error);
      return sendJson(response, 500, { error: 'Could not run discovery' });
    }
  }

  if (method === 'GET' && pathname === '/inbox/threads') {
    const items = await listEmailThreads();
    return sendJson(response, 200, { items, total: items.length, mode: 'bootstrap' });
  }

  // GET /inbox — Lista de hilos de email (Inbox real)
  if (method === 'GET' && pathname === '/inbox') {
    try {
      const q = url.searchParams.get('q') ?? undefined;
      const limit = Number(url.searchParams.get('limit') ?? '50');
      const offset = Number(url.searchParams.get('offset') ?? '0');
      const result = await listInboxThreads({ q, limit, offset });
      return sendJson(response, 200, result);
    } catch (error) {
      logError('Could not list inbox threads', error);
      return sendJson(response, 500, { error: 'Could not list inbox threads' });
    }
  }

  // GET /inbox/:id — Detalle de hilo con mensajes
  if (method === 'GET' && pathParts.length === 2 && pathParts[0] === 'inbox') {
    try {
      const result = await getInboxThread(pathParts[1]);
      if (!result) return sendJson(response, 404, { error: 'Thread not found' });
      return sendJson(response, 200, result);
    } catch (error) {
      logError('Could not get inbox thread', error);
      return sendJson(response, 500, { error: 'Could not get inbox thread' });
    }
  }

  // POST /inbox/:id/generate-reply — Borrador IA
  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'inbox' && pathParts[2] === 'generate-reply') {
    try {
      const item = await generateSuggestedReply(pathParts[1]);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not generate AI reply', error);
      return sendJson(response, 500, { error: 'Could not generate AI reply' });
    }
  }

  if (method === 'GET' && pathname === '/queries') {
    try {
      const items = await listQueries();
      return sendJson(response, 200, { items, total: items.length });
    } catch (error) {
      logError('Could not list queries', error);
      return sendJson(response, 500, { error: 'Could not list queries' });
    }
  }

  if (method === 'GET' && pathParts.length === 2 && pathParts[0] === 'queries') {
    try {
      const item = await getQueryDetail(pathParts[1]);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not read query detail', error);
      return sendJson(response, 500, { error: 'Could not read query detail' });
    }
  }

  if (method === 'POST' && pathname === '/queries') {
    try {
      const payload = await readJsonBody<QueryInput>(request);
      const item = await createQuery(payload);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 422, { error: error.message });
      
      logError('Could not create query', error);
      return sendJson(response, 500, { error: 'Could not create query' });
    }
  }

  if (method === 'PUT' && pathParts.length === 2 && pathParts[0] === 'queries') {
    try {
      const payload = await readJsonBody<Partial<QueryInput>>(request);
      const item = await updateQuery(pathParts[1], payload);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) {
        const statusCode = error.message === 'Query not found' ? 404 : 422;
        return sendJson(response, statusCode, { error: error.message });
      }
      
      logError('Could not update query', error);
      return sendJson(response, 500, { error: 'Could not update query' });
    }
  }

  if (method === 'DELETE' && pathParts.length === 2 && pathParts[0] === 'queries') {
    try {
      const item = await deleteQuery(pathParts[1]);
      return sendJson(response, 200, { message: 'Query deleted successfully', item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not delete query', error);
      return sendJson(response, 500, { error: 'Could not delete query' });
    }
  }


  if (method === 'GET' && pathname === '/smtp/config') {
    try {
      authenticate(request, ['admin', 'ops']);
      const item = await getSmtpConfig();
      if (!item) return sendJson(response, 404, { error: 'No SMTP configuration found' });
      return sendJson(response, 200, { item });
    } catch (error: any) {
      if (error instanceof AuthError) return sendJson(response, error.status, { error: error.message });
      logError('Could not read SMTP config', error);
      return sendJson(response, 500, { error: 'Could not read SMTP config' });
    }
  }

  if (method === 'POST' && pathname === '/smtp/config') {
    try {
      const payload = await readJsonBody<SmtpConfigInput>(request);
      const item = await saveSmtpConfig(payload);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 422, { error: error.message });
      logError('Could not save SMTP config', error);
      return sendJson(response, 500, { error: 'Could not save SMTP config' });
    }
  }

  if (method === 'POST' && pathname === '/smtp/test') {
    try {
      const result = await testSmtpConnection();
      return sendJson(response, 200, result);
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not test SMTP connection', error);
      return sendJson(response, 500, { error: 'Could not test SMTP connection' });
    }
  }

  // ─── IMAP Config ───
  if (method === 'GET' && pathname === '/imap/config') {
    try {
      const item = await getImapConfig();
      if (!item) return sendJson(response, 404, { error: 'No IMAP configuration found' });
      return sendJson(response, 200, { item });
    } catch (error) {
      logError('Could not read IMAP config', error);
      return sendJson(response, 500, { error: 'Could not read IMAP config' });
    }
  }

  if (method === 'POST' && pathname === '/imap/config') {
    try {
      const payload = await readJsonBody<ImapConfigInput>(request);
      const item = await saveImapConfig(payload);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 422, { error: error.message });
      logError('Could not save IMAP config', error);
      return sendJson(response, 500, { error: 'Could not save IMAP config' });
    }
  }

  if (method === 'POST' && pathname === '/imap/test') {
    try {
      const result = await testImapConnection();
      return sendJson(response, 200, result);
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not test IMAP connection', error);
      return sendJson(response, 500, { error: 'Could not test IMAP connection' });
    }
  }

  // ─── Unidentified Emails ───
  if (method === 'GET' && pathname === '/unidentified-emails') {
    try {
      const items = await listUnidentifiedEmails();
      return sendJson(response, 200, { items, total: items.length });
    } catch (error) {
      logError('Could not list unidentified emails', error);
      return sendJson(response, 500, { error: 'Could not list unidentified emails' });
    }
  }

  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'unidentified-emails' && pathParts[2] === 'assign') {
    try {
      const payload = await readJsonBody<{ leadId: string }>(request);
      if (!payload.leadId) throw new ValidationError('leadId is required');
      const item = await assignEmailToLead(pathParts[1], payload.leadId);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) {
        const statusCode = error.message === 'Lead not found' || error.message === 'Unidentified email not found' ? 404 : 422;
        return sendJson(response, statusCode, { error: error.message });
      }
      logError('Could not assign email', error);
      return sendJson(response, 500, { error: 'Could not assign email' });
    }
  }

  if (method === 'GET' && pathname === '/automations') {
    const items = await listAutomationRules();
    return sendJson(response, 200, { items, total: items.length, mode: 'bootstrap' });
  }

  if (method === 'GET' && pathname === '/admin/overview') {
    try {
      authenticate(request, ['admin', 'ops']);
      const item = await getOpsDashboardSummary();
      return sendJson(response, 200, { item, mode: 'bootstrap' });
    } catch (error: any) {
      if (error instanceof AuthError) return sendJson(response, error.status, { error: error.message });
    }
  }

  if (method === 'GET' && pathname === '/admin/jobs') {
    try {
      authenticate(request, ['admin', 'ops']);
      const items = await listWorkerJobs();
      return sendJson(response, 200, { items, total: items.length, mode: 'bootstrap' });
    } catch (error: any) {
      if (error instanceof AuthError) return sendJson(response, error.status, { error: error.message });
    }
  }

  if (method === 'PATCH' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'status') {
    try {
      const payload = await readJsonBody<{ status?: string }>(request);
      if (!payload.status || !isLeadStatus(payload.status)) {
        throw new ValidationError('status must be a valid lead status');
      }

      const lead = await updateLeadStatus(pathParts[1], payload.status as LeadStatus);
      return sendJson(response, 200, { item: lead });
    } catch (error) {
      if (error instanceof SyntaxError) {
        return sendJson(response, 400, {
          error: 'Invalid JSON payload',
        });
      }

      if (error instanceof RequestTooLargeError) {
        return sendJson(response, 413, {
          error: error.message,
        });
      }

      if (error instanceof ValidationError) {
        const statusCode = error.message === 'Lead not found' ? 404 : 422;
        return sendJson(response, statusCode, {
          error: error.message,
        });
      }

      logError('Could not update lead status', error);
      return sendJson(response, 500, {
        error: 'Could not update lead status',
      });
    }
  }

  if (method === 'PATCH' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'assign') {
    try {
      const payload = await readJsonBody<{ assignedTo: string | null }>(request);
      if (payload.assignedTo !== null && typeof payload.assignedTo !== 'string') {
        throw new ValidationError('assignedTo must be a string or null');
      }

      const lead = await assignLeadToUser(pathParts[1], payload.assignedTo);
      return sendJson(response, 200, { item: lead });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) {
        const statusCode = error.message === 'Lead not found' ? 404 : 422;
        return sendJson(response, statusCode, { error: error.message });
      }
      logError('Could not assign lead', error);
      return sendJson(response, 500, { error: 'Could not assign lead' });
    }
  }

  if (method === 'POST' && pathname === '/leads/import') {
    try {
      const payload = await readJsonBody<ImportLeadPayload>(request);
      const lead = await importLead(payload);
      const items = await listLeads();

      return sendJson(response, 201, {
        item: lead,
        total: items.length,
      });
    } catch (error) {
      if (error instanceof SyntaxError) {
        return sendJson(response, 400, {
          error: 'Invalid JSON payload',
        });
      }

      if (error instanceof RequestTooLargeError) {
        return sendJson(response, 413, {
          error: error.message,
        });
      }

      if (error instanceof ValidationError) {
        return sendJson(response, 422, {
          error: error.message,
        });
      }

      logError('Could not import lead', error);
      return sendJson(response, 500, {
        error: 'Could not import lead',
      });
    }
  }

  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'scrape') {
    try {
      const lead = await getLeadDetail(pathParts[1]);
      const workerBaseUrl = process.env.WORKER_BASE_URL ?? 'http://127.0.0.1:4500';
      const scrapeResponse = await fetch(`${workerBaseUrl}/scrape/run`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          leadId: lead.id,
          url: lead.mainUrl,
        }),
      });

      if (!scrapeResponse.ok) {
        throw new Error(`Worker scrape failed with status ${scrapeResponse.status}`);
      }

      const scrapePayload = (await scrapeResponse.json()) as {
        item: {
          leadId: string;
          sourceUrl: string;
          contacts: Array<{
            type: 'email' | 'phone' | 'form' | 'linkedin';
            value: string;
            label: string;
            isPrimary: boolean;
            evidenceUrl?: string;
          }>;
        };
      };

      const item = await persistScrapeResult(scrapePayload.item);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) {
        return sendJson(response, 404, { error: error.message });
      }

      logError('Could not scrape lead', error);
      return sendJson(response, 500, { error: 'Could not scrape lead' });
    }
  }

  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'enrich') {
    try {
      const lead = await getLeadDetail(pathParts[1]);
      if (lead.contacts.length === 0) {
        throw new ValidationError('Lead must have contacts before enrichment');
      }

      const workerBaseUrl = process.env.WORKER_BASE_URL ?? 'http://127.0.0.1:4500';
      const enrichResponse = await fetch(`${workerBaseUrl}/enrich/run`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          leadId: lead.id,
          domain: lead.domain,
          contacts: lead.contacts.map((contact) => ({
            type: contact.type,
            value: contact.value,
            label: contact.label,
            isPrimary: contact.isPrimary,
            evidenceUrl: contact.evidenceUrl,
          })),
        }),
      });

      if (!enrichResponse.ok) {
        throw new Error(`Worker enrich failed with status ${enrichResponse.status}`);
      }

      const enrichPayload = (await enrichResponse.json()) as {
        item: {
          leadId: string;
          summary: string;
          niche: string;
          language: string;
          tone: string;
          suggestedPitch: string;
        };
      };

      await persistLeadProfile(enrichPayload.item);
      const item = await getLeadDetail(pathParts[1]);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) {
        const statusCode =
          error.message === 'Lead not found' ? 404 : error.message === 'Lead must have contacts before enrichment' ? 422 : 422;
        return sendJson(response, statusCode, { error: error.message });
      }

      logError('Could not enrich lead', error);
      return sendJson(response, 500, { error: 'Could not enrich lead' });
    }
  }

  // POST /leads/:id/email — Enviar email a un lead (P2-05)
  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'email') {
    try {
      const payload = await readJsonBody<SendEmailInput>(request);
      const result = await sendEmailToLead({ ...payload, leadId: pathParts[1] });
      return sendJson(response, 201, { item: result });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof RateLimitError) return sendJson(response, 429, { error: error.message });
      if (error instanceof ValidationError) {
        const statusCode = error.message === 'Lead not found' ? 404 : 422;
        return sendJson(response, statusCode, { error: error.message });
      }
      logError('Could not send email to lead', error);
      return sendJson(response, 500, { error: 'Could not send email to lead' });
    }
  }

  // POST /leads/:id/sequence — Enrollar lead a secuencia (ST-602)
  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'sequence') {
    try {
      const payload = await readJsonBody<{ sequenceId: string }>(request);
      if (!payload.sequenceId) throw new ValidationError('sequenceId is required');
      const item = await assignLeadToSequence(pathParts[1], payload.sequenceId);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 422, { error: error.message });
      logError('Could not assign sequence', error);
      return sendJson(response, 500, { error: 'Could not assign sequence' });
    }
  }

  // DELETE /leads/:id/sequence — Desuscribir lead de secuencia (ST-602)
  if (method === 'DELETE' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'sequence') {
    try {
      const item = await unassignLeadFromSequence(pathParts[1]);
      return sendJson(response, 200, { message: 'Lead unassigned from sequence', item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not unassign sequence', error);
      return sendJson(response, 500, { error: 'Could not unassign sequence' });
    }
  }

  // GET /leads/:id/emails — Historial de emails de un lead (P2-07 ext)
  if (method === 'GET' && pathParts.length === 3 && pathParts[0] === 'leads' && pathParts[2] === 'emails') {
    try {
      const items = await listLeadEmails(pathParts[1]);
      return sendJson(response, 200, { items, total: items.length });
    } catch (error) {
      logError('Could not list lead emails', error);
      return sendJson(response, 500, { error: 'Could not list lead emails' });
    }
  }

  // GET /inbox — Lista de hilos de email (Inbox)
  if (method === 'GET' && pathname === '/inbox') {
    try {
      const q = url.searchParams.get('q') ?? undefined;
      const limit = Number(url.searchParams.get('limit') ?? '50');
      const offset = Number(url.searchParams.get('offset') ?? '0');
      const result = await listInboxThreads({ q, limit, offset });
      return sendJson(response, 200, result);
    } catch (error) {
      logError('Could not list inbox threads', error);
      return sendJson(response, 500, { error: 'Could not list inbox threads' });
    }
  }

  // GET /inbox/:id — Detalle de hilo con mensajes
  if (method === 'GET' && pathParts.length === 2 && pathParts[0] === 'inbox') {
    try {
      const result = await getInboxThread(pathParts[1]);
      if (!result) return sendJson(response, 404, { error: 'Thread not found' });
      return sendJson(response, 200, result);
    } catch (error) {
      logError('Could not get inbox thread', error);
      return sendJson(response, 500, { error: 'Could not get inbox thread' });
    }
  }

  // POST /inbox/:id/generate-reply — Borrador IA
  if (method === 'POST' && pathParts.length === 3 && pathParts[0] === 'inbox' && pathParts[2] === 'generate-reply') {
    try {
      const item = await generateSuggestedReply(pathParts[1]);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not generate AI reply', error);
      return sendJson(response, 500, { error: 'Could not generate AI reply' });
    }
  }

  // GET /domain-blocks
  if (method === 'GET' && pathname === '/domain-blocks') {
    try {
      const items = await getBlockedDomains();
      return sendJson(response, 200, { items, total: items.length });
    } catch (error) {
      logError('Could not get blocked domains', error);
      return sendJson(response, 500, { error: 'Could not list blocked domains' });
    }
  }

  // POST /domain-blocks
  if (method === 'POST' && pathname === '/domain-blocks') {
    try {
      const payload = await readJsonBody<{ domain: string; reason?: string }>(request);
      if (!payload.domain) throw new ValidationError('Domain is required');
      const item = await addBlockedDomain(payload.domain, payload.reason);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 422, { error: error.message });
      logError('Could not block domain', error);
      return sendJson(response, 500, { error: 'Could not block domain' });
    }
  }

  // ─── Sequences CRUD ───
  if (method === 'GET' && pathname === '/sequences') {
    try {
      const items = await listSequences();
      return sendJson(response, 200, { items, total: items.length });
    } catch (error) {
      logError('Could not get sequences', error);
      return sendJson(response, 500, { error: 'Could not list sequences' });
    }
  }

  if (method === 'GET' && pathParts.length === 2 && pathParts[0] === 'sequences') {
    try {
      const item = await getSequence(pathParts[1]);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not get sequence', error);
      return sendJson(response, 500, { error: 'Could not get sequence' });
    }
  }

  if (method === 'POST' && pathname === '/sequences') {
    try {
      const payload = await readJsonBody<SequenceInput>(request);
      if (!payload.name) throw new ValidationError('Sequence name is required');
      const item = await createSequence(payload);
      return sendJson(response, 201, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 422, { error: error.message });
      logError('Could not create sequence', error);
      return sendJson(response, 500, { error: 'Could not create sequence' });
    }
  }

  if (method === 'PUT' && pathParts.length === 2 && pathParts[0] === 'sequences') {
    try {
      const payload = await readJsonBody<Partial<SequenceInput>>(request);
      const item = await updateSequence(pathParts[1], payload);
      return sendJson(response, 200, { item });
    } catch (error) {
      if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Invalid JSON payload' });
      if (error instanceof RequestTooLargeError) return sendJson(response, 413, { error: error.message });
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not update sequence', error);
      return sendJson(response, 500, { error: 'Could not update sequence' });
    }
  }

  if (method === 'DELETE' && pathParts.length === 2 && pathParts[0] === 'sequences') {
    try {
      const item = await deleteSequence(pathParts[1]);
      return sendJson(response, 200, { message: 'Sequence deleted', item });
    } catch (error) {
      if (error instanceof ValidationError) return sendJson(response, 404, { error: error.message });
      logError('Could not delete sequence', error);
      return sendJson(response, 500, { error: 'Could not delete sequence' });
    }
  }

  return sendJson(response, 404, {
    error: 'Not Found',
  });
}

export function createApiServer() {
  return createServer((request, response) => {
    void routeRequest(request, response).catch((error) => {
      logError('Unhandled server error', error);
      sendJson(response, 500, {
        error: 'Internal server error',
      });
    });
  });
}
