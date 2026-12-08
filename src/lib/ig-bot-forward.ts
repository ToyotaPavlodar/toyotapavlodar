/** Address of the n8n bot's Direct intake; not a secret. */
export const N8N_DM_WEBHOOK_URL = "https://n8n.zapoinov.com/webhook/ig-dm-incoming";

export type IgMessagingEvent = {
  sender?: { id?: string | undefined } | undefined;
  recipient?: { id?: string | undefined } | undefined;
  timestamp?: number | undefined;
  message?:
    | {
        mid?: string | undefined;
        text?: string | undefined;
        is_echo?: boolean | undefined;
        attachments?: Array<{ type?: string | undefined }> | undefined;
      }
    | undefined;
};

export type BotForwardPayload = {
  ig_account_id: string;
  sender_id: string;
  recipient_id: string;
  sender_username: string;
  text: string;
  mid: string;
  timestamp: number;
  is_echo: boolean;
  attachments: Array<{ type?: string | undefined }> | null;
};

/**
 * What the n8n bot receives for one Direct event. Incoming messages and the
 * salon's own outgoing ones (echo) are both forwarded: by an echo the bot sees
 * that a manager joined and goes quiet. Read and delivery receipts carry no
 * message and are not forwarded.
 */
export function botForwardPayload(
  accountId: string | undefined,
  ev: IgMessagingEvent,
  now = Date.now(),
): BotForwardPayload | null {
  const msg = ev.message;
  const sender = ev.sender?.id;
  const recipient = ev.recipient?.id;
  if (!accountId || !msg?.mid || !sender || !recipient) return null;
  const isEcho = msg.is_echo === true || sender === accountId;
  return {
    ig_account_id: accountId,
    sender_id: sender,
    recipient_id: recipient,
    sender_username: "",
    text: msg.text ?? "",
    mid: msg.mid,
    timestamp: ev.timestamp ?? now,
    is_echo: isEcho,
    attachments: msg.attachments?.length ? msg.attachments : null,
  };
}

/** Lead interest shown to managers: what the bot learned, in one line. */
export function botLeadInterest(input: {
  interest?: string | null | undefined;
  model?: string | null | undefined;
  payment?: string | null | undefined;
}): string | null {
  const parts = [input.interest, input.model, input.payment]
    .map((p) => (p ?? "").trim())
    .filter(Boolean);
  return parts.length ? [...new Set(parts)].join(", ").slice(0, 500) : null;
}

/**
 * A reply a manager sent from the CRM, as the bot receives it: an echo from the
 * salon's account to the client, with the message id Meta returned on sending.
 */
export function managerReplyPayload(
  accountId: string,
  clientId: string,
  mid: string,
  text: string,
  now = Date.now(),
): BotForwardPayload | null {
  return botForwardPayload(
    accountId,
    { sender: { id: accountId }, recipient: { id: clientId }, timestamp: now, message: { mid, text, is_echo: true } },
    now,
  );
}
