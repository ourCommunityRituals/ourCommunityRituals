import type { OutgoingEmail, Sender } from './types';

/**
 * The Workers `send_email` binding (Cloudflare Email Sending), as documented:
 * https://developers.cloudflare.com/email-service/api/send-emails/workers-api/
 * Declared here so this package needs no Cloudflare types.
 */
export interface EmailBinding {
  send(message: OutgoingEmail): Promise<{ messageId: string }>;
}

/**
 * Transactional email through Cloudflare. Passes the gate's payload straight
 * through. The header allowlist on Cloudflare's side accepts List-Unsubscribe,
 * List-Unsubscribe-Post and Precedence.
 */
export function cloudflareEmailSender(binding: EmailBinding): Sender {
  return {
    send: (email) => binding.send(email),
  };
}
