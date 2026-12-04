/**
 * @ocr/messaging — the one gate for OCR messages.
 *
 * Rules: OCR-docs docs/standards/OCR_STANDARD_messaging.md.
 * Never an anonymous attendee; consent per kind; no tracking; one-click
 * unsubscribe on every broadcast; quiet hours 9 PM to 8 AM; a person approves
 * every broadcast. Each product keeps its own contact list.
 */
export { createMessenger } from './messenger';
export type { MessengerOptions } from './messenger';
export { cloudflareEmailSender } from './cloudflare';
export type { EmailBinding } from './cloudflare';
export { QUIET_START_HOUR, QUIET_END_HOUR } from './quiet-hours';
export type {
  ConsentRecord,
  ConsentStore,
  Message,
  MessageKind,
  OutgoingEmail,
  RefusalReason,
  SendResult,
  Sender,
  Side,
} from './types';
