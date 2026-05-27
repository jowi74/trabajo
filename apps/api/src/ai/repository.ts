import OpenAI from 'openai';
import { getInboxThread } from '../email/inbox-repository.js';
import { getLeadDetail } from '../lead-detail/repository.js';
import { ValidationError } from '../leads/repository.js';

export async function generateSuggestedReply(threadId: string): Promise<{ subject: string; bodyText: string }> {
  const threadData = await getInboxThread(threadId);
  if (!threadData) throw new ValidationError('Thread not found');

  const lead = await getLeadDetail(threadData.thread.leadId);

  const messagesContext = threadData.messages
    .map(m => `[${m.direction === 'inbound' ? 'LEAD' : 'NOSOTROS'}] Asunto: ${m.subject}\nCuerpo:\n${m.bodyText}`)
    .join('\n\n---\n\n');

  const prompt = `Eres un analista y copywriter B2B experto en cold email.
Redacta una respuesta óptima a este hilo de comunicación con un lead.

CONTEXTO DEL LEAD:
- Dominio: ${lead.domain}
- Estado actual: ${lead.status}

HISTORIAL DE MENSAJES (Orden progresivo):
${messagesContext}

REGLAS ESTRICTAS:
- Redacta el siguiente mensaje en nombre de "NOSOTROS".
- Responde cualquier duda u objeción en base a un tono "formal" y directo.
- NO uses frases vacías como "espero que esté bien".
- Mantén la longitud entre 50 y 150 palabras.
- Responde SOLO con un objeto JSON válido.

Genera un JSON con exactamente esta estructura:
{
  "subject": "string, Asunto del email (usualmente Re: <anterior>)",
  "bodyText": "string, Cuerpo de la respuesta"
}`;

  // Fallback si no hay API KEY disponible para evitar que el frontend crashee en testing
  if (!process.env.OPENAI_API_KEY) {
    return {
      subject: `Re: ${threadData.thread.subject}`,
      bodyText: '¡Hola! Gracias por continuar la conversación.\n\nQuisiéramos agendar una llamada rápida para entender mejor los detalles mencionados.\n\n¿Qué disponibilidad tienes para la próxima semana?\n\nUn saludo.',
    };
  }

  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.5,
    response_format: { type: 'json_object' },
  });

  const content = response.choices[0].message.content ?? '{}';
  return JSON.parse(content) as { subject: string; bodyText: string };
}
