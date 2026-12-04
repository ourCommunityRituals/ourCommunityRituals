import { describe, expect, it, vi } from 'vitest';
import { cloudflareEmailSender } from '../src/index';
import type { EmailBinding, OutgoingEmail } from '../src/index';

describe('cloudflareEmailSender', () => {
  it('passes the gate payload to the send_email binding unchanged and returns the message id', async () => {
    const binding: EmailBinding & { send: ReturnType<typeof vi.fn> } = { send: vi.fn(async () => ({ messageId: 'cf-1' })) };
    const email: OutgoingEmail = {
      to: 'reader@example.org',
      from: 'hello@example.org',
      subject: 'Hi',
      text: 'Hello',
      headers: {},
    };
    const result = await cloudflareEmailSender(binding).send(email);
    expect(binding.send).toHaveBeenCalledWith(email);
    expect(result).toEqual({ messageId: 'cf-1' });
  });
});
