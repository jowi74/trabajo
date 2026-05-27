import React from 'react';
import { notFound } from 'next/navigation';
import { getInboxThread, checkDomainBlocked } from '../../../../lib/api';
import { ReplyForm } from './ReplyForm';

export default async function ReplyPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ subject?: string; bodyText?: string }> }) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const id = params.id;

  let thread;
  let lastInboundPreview: string | undefined;
  let toEmail = '';
  let isBlocked = false;

  try {
    const result = await getInboxThread(id);
    if (!result) notFound();
    thread = result.thread;

    const lastInbound = result.messages.filter((m) => m.direction === 'inbound').at(-1);
    const lastOutbound = result.messages.filter((m) => m.direction === 'outbound').at(-1);

    toEmail = lastInbound?.fromEmail ?? lastOutbound?.toEmail ?? '';
    lastInboundPreview = lastInbound?.bodyText.slice(0, 200);

    // Check if the lead's domain is blocked
    if (thread.leadDomain) {
      isBlocked = await checkDomainBlocked(thread.leadDomain);
    }
  } catch (e: unknown) {
    const status = (e as { status?: number })?.status;
    if (status === 404) notFound();
    // Fallback: allow the form to render (empty fields)
  }

  const threadId = id;
  const leadId = thread?.leadId ?? '';
  const leadDomain = thread?.leadDomain ?? '';
  const replySubject = searchParams.subject ?? (thread ? `Re: ${thread.subject}` : 'Re: ');
  const initialBodyText = searchParams.bodyText ?? '';

  return (
    <ReplyForm
      threadId={threadId}
      leadId={leadId}
      leadDomain={leadDomain}
      toEmail={toEmail}
      subject={replySubject}
      initialBodyText={initialBodyText}
      contextPreview={lastInboundPreview}
      isBlocked={isBlocked}
    />
  );
}
