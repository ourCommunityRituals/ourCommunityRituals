# @ocr/messaging

The one gate every OCR product sends email through. Rules:
[OCR_STANDARD_messaging.md](https://github.com/ourCommunityRituals/OCR-docs/blob/main/docs/standards/OCR_STANDARD_messaging.md)
(OCR-docs; data link C3). **Status: built, not used by any product yet.** No
product sends email today.

## What the gate refuses

In this order: an anonymous recipient, a bad address or time zone, no consent
record for this kind, someone under 18, remote content (an image or anything else that loads from elsewhere, which is how opens are tracked; plain text is the default),
a broadcast with no human approver or no https one-click unsubscribe link, and
anything between 9 PM and 8 AM in the reader's time zone. Only a sign-in link
the person just asked for (`purpose: 'sign_in_link'` and `requestedByRecipient: true`,
both) may arrive in quiet hours; a broadcast never does.

It sends only `to`, `from`, `subject`, `text`, optional `html` and its own
headers. No IP, device id or location can ride along, and it rewrites no links.
A sender failure returns the sender's `E_…` code, never its text.

## Use

```ts
import { createMessenger, cloudflareEmailSender } from '@ocr/messaging';

const messenger = createMessenger({
  sender: cloudflareEmailSender(env.EMAIL),   // the send_email binding
  consent: myProductsOwnList,                 // get(address, kind) -> { granted, adult } | null
});

const result = await messenger.send({
  kind: 'transactional', side: 'named',
  to, from: 'hello@oursharedevents.com',
  subject: 'Your sign-up is confirmed', text: '…',
  timeZone: 'America/Chicago',
});
// { ok: true, messageId } | { ok: false, reason } | { ok: false, reason: 'sender_failed', code }
```

Each product keeps its own contact list and passes it as `consent`. No list is
shared between products, and an address never crosses between them.

## Not done here

- **Resend** (broadcasts) is not included. It joins when the first broadcast is
  ready, as a second `Sender`, with a signed data processing agreement first.
- **Cloudflare setup** is the owner's: onboard the sending domain (Compute >
  Email Service > Email Sending) and add the binding in a product's
  `wrangler.toml`: `[[send_email]]`, `name = "EMAIL"`,
  `allowed_sender_addresses = ["hello@…"]`. Sending is public beta; the free
  plan reaches only verified addresses.

## Tests

`pnpm messaging:test`. Every refusal has a test that was watched failing with
its rule removed. `tests/never-anonymous.invariant.test.ts` scans the source for
IP or geography reads, network calls and outside imports.
