import { hourIn, isQuietHour } from './quiet-hours';
import type {
  ConsentStore,
  Message,
  OutgoingEmail,
  SendResult,
  Sender,
} from './types';

export interface MessengerOptions {
  sender: Sender;
  /** The calling product's own contact list. */
  consent: ConsentStore;
  /** For tests. */
  now?: () => Date;
}

const ADDRESS = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
/** An image that loads from elsewhere tells the sender when the mail was opened. */
const REMOTE_IMAGE = /<img\b[^>]*\bsrc\s*=\s*["']?\s*(?:https?:)?\/\//i;
const SENDER_CODE = /^E_[A-Z0-9_]+$/;

/**
 * The one gate every OCR product sends through (standard:
 * OCR-docs docs/standards/OCR_STANDARD_messaging.md).
 *
 * Refuses, in order: an anonymous recipient, a bad address or time zone, no
 * consent record for this kind, an under-18, a remote image, a broadcast with
 * no human approval or no https one-click unsubscribe, and quiet hours. It
 * adds the unsubscribe headers itself and sends nothing else: no IP, no device
 * id, no location, no tracking.
 */
export function createMessenger(options: MessengerOptions) {
  const now = options.now ?? (() => new Date());

  async function send(message: Message): Promise<SendResult> {
    if (message.side !== 'named') return refuse('anonymous_side');
    if (!ADDRESS.test(message.to) || !ADDRESS.test(message.from)) {
      return refuse('invalid_address');
    }

    let hour: number;
    try {
      hour = hourIn(message.timeZone, now());
    } catch {
      return refuse('invalid_time_zone');
    }

    const record = await options.consent.get(message.to, message.kind);
    if (!record || !record.granted) return refuse('no_consent');
    if (!record.adult) return refuse('not_adult');

    if (message.html && REMOTE_IMAGE.test(message.html)) {
      return refuse('remote_image');
    }

    const headers: Record<string, string> = {};
    if (message.kind === 'broadcast') {
      if (!message.approvedBy) return refuse('broadcast_needs_approval');
      if (!message.unsubscribeUrl || !message.unsubscribeUrl.startsWith('https://')) {
        return refuse('broadcast_needs_https_unsubscribe');
      }
      headers['List-Unsubscribe'] = `<${message.unsubscribeUrl}>`;
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
      headers['Precedence'] = 'bulk';
    }

    // Only a sign-in link the person just asked for may arrive in quiet hours.
    const mayInterrupt = message.kind === 'transactional' && message.requestedByRecipient === true;
    if (isQuietHour(hour) && !mayInterrupt) return refuse('quiet_hours');

    const email: OutgoingEmail = {
      to: message.to,
      from: message.from,
      subject: message.subject,
      text: message.text,
      headers,
    };
    if (message.html !== undefined) email.html = message.html;

    try {
      const { messageId } = await options.sender.send(email);
      return { ok: true, messageId };
    } catch (error) {
      // The sender's message can hold the address. Keep its code, drop its text.
      const code = (error as { code?: unknown } | null)?.code;
      return {
        ok: false,
        reason: 'sender_failed',
        code: typeof code === 'string' && SENDER_CODE.test(code) ? code : 'E_UNKNOWN',
      };
    }
  }

  return { send };
}

function refuse(reason: Exclude<SendResult, { ok: true }>['reason']): SendResult {
  return { ok: false, reason } as SendResult;
}
