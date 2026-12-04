/**
 * The shapes the messaging gate speaks. Nothing here names a person beyond the
 * address being sent to, and no field can carry an IP, a device id or a
 * location: the gate sends only what is declared below.
 */

/** Two kinds go through this gate. Team chat and person-to-person mail do not. */
export type MessageKind = 'transactional' | 'broadcast';

/**
 * Which side of the product the recipient lives on. Only `named` may be
 * messaged. `anonymous` exists so a product that tries is refused, in one place.
 */
export type Side = 'named' | 'anonymous';

export interface Message {
  kind: MessageKind;
  side: Side;
  to: string;
  from: string;
  subject: string;
  text: string;
  /** Optional. Anything that loads from elsewhere is refused: it is how opens are tracked. */
  html?: string;
  /** The reader's IANA time zone, for quiet hours (for example America/Chicago). */
  timeZone: string;
  /** What this message is for. `sign_in_link` is the only purpose that can pass quiet hours. */
  purpose?: 'sign_in_link';
  /** Transactional only: the person just asked for this. With `purpose: 'sign_in_link'`, passes quiet hours. */
  requestedByRecipient?: boolean;
  /** Broadcast only: an opaque id of the human who approved this send. */
  approvedBy?: string;
  /** Broadcast only: an https link that removes the address in one click. */
  unsubscribeUrl?: string;
}

/** What a product's own contact list says about one address and one kind. */
export interface ConsentRecord {
  granted: boolean;
  /** The person is 18 or over (the product records this at sign-up). */
  adult: boolean;
}

/** The product's own list. Each product keeps its own; none is shared. */
export interface ConsentStore {
  get(address: string, kind: MessageKind): Promise<ConsentRecord | null>;
}

/** Exactly what leaves the gate. No other field is ever sent. */
export interface OutgoingEmail {
  to: string;
  from: string;
  subject: string;
  text: string;
  html?: string;
  headers: Record<string, string>;
}

export interface Sender {
  send(email: OutgoingEmail): Promise<{ messageId: string }>;
}

export type RefusalReason =
  | 'anonymous_side'
  | 'invalid_address'
  | 'invalid_time_zone'
  | 'no_consent'
  | 'not_adult'
  | 'remote_content'
  | 'broadcast_needs_approval'
  | 'broadcast_needs_https_unsubscribe'
  | 'quiet_hours';

export type SendResult =
  | { ok: true; messageId: string }
  | { ok: false; reason: RefusalReason }
  /** The sender failed. `code` is the sender's own error code only, never its text. */
  | { ok: false; reason: 'sender_failed'; code: string };
