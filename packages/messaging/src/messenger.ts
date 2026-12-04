import { hasRemoteContent, isAddress, safeUnsubscribeUrl } from './checks';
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

const SENDER_CODE = /^E_[A-Z0-9_]+$/;

/**
 * The one gate every OCR product sends through (standard:
 * OCR-docs docs/standards/OCR_STANDARD_messaging.md).
 *
 * Refuses, in order: an anonymous recipient, a bad address or time zone, no
 * consent record for this kind, an under-18, remote content (an image or anything else that loads from elsewhere), a broadcast with
 * no human approval or no https one-click unsubscribe, and quiet hours. It
 * adds the unsubscribe headers itself and sends nothing else: no IP, no device
 * id, no location, no tracking.
 */
export function createMessenger(options: MessengerOptions) {
  const now = options.now ?? (() => new Date());

  async function send(message: Message): Promise<SendResult> {
    if (message.side !== 'named') return refuse('anonymous_side');
    if (!isAddress(message.to) || !isAddress(message.from)) {
      return refuse('invalid_address');
    }

    try {
      hourIn(message.timeZone, now());
    } catch {
      return refuse('invalid_time_zone');
    }

    const record = await options.consent.get(message.to, message.kind);
    if (!record || !record.granted) return refuse('no_consent');
    if (!record.adult) return refuse('not_adult');

    if (message.html && hasRemoteContent(message.html)) {
      return refuse('remote_content');
    }

    const headers: Record<string, string> = {};
    if (message.kind === 'broadcast') {
      if (!message.approvedBy) return refuse('broadcast_needs_approval');
      const unsubscribe = message.unsubscribeUrl ? safeUnsubscribeUrl(message.unsubscribeUrl) : null;
      if (!unsubscribe) return refuse('broadcast_needs_https_unsubscribe');
      headers['List-Unsubscribe'] = `<${unsubscribe}>`;
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
      headers['Precedence'] = 'bulk';
    }

    // Only a sign-in link the person just asked for may arrive in quiet hours.
    // Both must be said: a confirmation or receipt never qualifies.
    const mayInterrupt =
      message.kind === 'transactional' &&
      message.purpose === 'sign_in_link' &&
      message.requestedByRecipient === true;
    // Read the clock now, not before the consent lookup: that lookup can take
    // long enough to cross 9 PM.
    if (isQuietHour(hourIn(message.timeZone, now())) && !mayInterrupt) return refuse('quiet_hours');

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
