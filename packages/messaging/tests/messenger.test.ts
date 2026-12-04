import { describe, expect, it, vi } from 'vitest';
import { createMessenger } from '../src/index';
import type { ConsentRecord, Message, OutgoingEmail, Sender } from '../src/index';

// 2026-12-04 15:00 UTC is 9 AM in Chicago. 03:30 UTC is 9:30 PM the evening before.
const MORNING = () => new Date('2026-12-04T15:00:00Z');
const NIGHT = () => new Date('2026-12-04T03:30:00Z');

function setup(record: ConsentRecord | null = { granted: true, adult: true }, now = MORNING) {
  const sent: OutgoingEmail[] = [];
  const sender: Sender = {
    send: vi.fn(async (email: OutgoingEmail) => {
      sent.push(email);
      return { messageId: 'm1' };
    }),
  };
  const consent = { get: vi.fn(async () => record) };
  const messenger = createMessenger({ sender, consent, now });
  return { messenger, sender, sent, consent };
}

const base: Message = {
  kind: 'transactional',
  side: 'named',
  to: 'reader@example.org',
  from: 'hello@example.org',
  subject: 'Your sign-up is confirmed',
  text: 'Thanks for signing up.',
  timeZone: 'America/Chicago',
};

describe('never an anonymous attendee', () => {
  it('refuses the anonymous side even when a consent record exists', async () => {
    const { messenger, sender } = setup({ granted: true, adult: true });
    const result = await messenger.send({ ...base, side: 'anonymous' });
    expect(result).toEqual({ ok: false, reason: 'anonymous_side' });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('refuses before it even looks up consent', async () => {
    const { messenger, consent } = setup();
    await messenger.send({ ...base, side: 'anonymous' });
    expect(consent.get).not.toHaveBeenCalled();
  });
});

describe('consent', () => {
  it('refuses with no consent record', async () => {
    const { messenger, sender } = setup(null);
    expect(await messenger.send(base)).toEqual({ ok: false, reason: 'no_consent' });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('refuses when consent was not granted', async () => {
    const { messenger } = setup({ granted: false, adult: true });
    expect(await messenger.send(base)).toEqual({ ok: false, reason: 'no_consent' });
  });

  it('asks the product list about this kind, not any kind', async () => {
    const { messenger, consent } = setup();
    await messenger.send(base);
    expect(consent.get).toHaveBeenCalledWith('reader@example.org', 'transactional');
  });

  it('refuses someone under 18', async () => {
    const { messenger, sender } = setup({ granted: true, adult: false });
    expect(await messenger.send(base)).toEqual({ ok: false, reason: 'not_adult' });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('refuses a malformed address', async () => {
    const { messenger } = setup();
    expect(await messenger.send({ ...base, to: 'not-an-address' })).toEqual({
      ok: false,
      reason: 'invalid_address',
    });
  });
});

describe('no tracking', () => {
  it('refuses an image written with an entity a mail client would decode', async () => {
    const { messenger, sender } = setup();
    const html = '<img src="https&#58;//pixel.example.net/o.gif">';
    expect(await messenger.send({ ...base, html })).toEqual({ ok: false, reason: 'remote_content' });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('refuses a style that loads from elsewhere', async () => {
    const { messenger } = setup();
    const html = '<div style="background:url(https://p.example.net/o.gif)">x</div>';
    expect(await messenger.send({ ...base, html })).toEqual({ ok: false, reason: 'remote_content' });
  });

  it('refuses a remote image', async () => {
    const { messenger } = setup();
    const html = '<p>Hi</p><img src="https://pixel.example.net/o.gif" width="1" height="1">';
    expect(await messenger.send({ ...base, html })).toEqual({ ok: false, reason: 'remote_content' });
  });

  it('refuses a protocol-relative remote image', async () => {
    const { messenger } = setup();
    const html = '<img src=//pixel.example.net/o.gif>';
    expect(await messenger.send({ ...base, html })).toEqual({ ok: false, reason: 'remote_content' });
  });

  it('sends plain html without images, and leaves links exactly as written', async () => {
    const { messenger, sent } = setup();
    const html = '<p><a href="https://oursharedevents.com/e/1">Your event</a></p>';
    const result = await messenger.send({ ...base, html });
    expect(result.ok).toBe(true);
    expect(sent[0]?.html).toBe(html);
  });
});

describe('broadcasts', () => {
  const broadcast: Message = {
    ...base,
    kind: 'broadcast',
    subject: 'Corridor note',
    approvedBy: 'editor-1',
    unsubscribeUrl: 'https://oursharedevents.com/u/abc123',
  };

  it('refuses without a human approver', async () => {
    const { messenger, sender } = setup();
    const noApprover: Partial<Message> = { ...broadcast };
    delete noApprover.approvedBy;
    expect(await messenger.send(noApprover as Message)).toEqual({
      ok: false,
      reason: 'broadcast_needs_approval',
    });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('refuses without an unsubscribe link', async () => {
    const { messenger } = setup();
    const noLink: Partial<Message> = { ...broadcast };
    delete noLink.unsubscribeUrl;
    expect(await messenger.send(noLink as Message)).toEqual({
      ok: false,
      reason: 'broadcast_needs_https_unsubscribe',
    });
  });

  it('refuses an unsubscribe link that is not https', async () => {
    const { messenger } = setup();
    expect(
      await messenger.send({ ...broadcast, unsubscribeUrl: 'http://oursharedevents.com/u/1' }),
    ).toEqual({ ok: false, reason: 'broadcast_needs_https_unsubscribe' });
  });

  it.each([
    'https://',
    'https://oursharedevents.com/u/1>, <https://evil.example.net/x',
    'https://oursharedevents.com/u/1\r\nBcc: x@example.org',
  ])('refuses an unsubscribe link that is malformed or could split the header: %j', async (url) => {
    const { messenger, sender } = setup();
    expect(await messenger.send({ ...broadcast, unsubscribeUrl: url })).toEqual({
      ok: false,
      reason: 'broadcast_needs_https_unsubscribe',
    });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('adds one-click unsubscribe headers and nothing else', async () => {
    const { messenger, sent } = setup();
    await messenger.send(broadcast);
    expect(sent[0]?.headers).toEqual({
      'List-Unsubscribe': '<https://oursharedevents.com/u/abc123>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      Precedence: 'bulk',
    });
  });

  it('is never sent in quiet hours, even if marked as requested', async () => {
    const { messenger } = setup({ granted: true, adult: true }, NIGHT);
    const result = await messenger.send({ ...broadcast, requestedByRecipient: true });
    expect(result).toEqual({ ok: false, reason: 'quiet_hours' });
  });
});

describe('quiet hours', () => {
  it('holds a confirmation at 9:30 PM in the reader\'s zone', async () => {
    const { messenger, sender } = setup({ granted: true, adult: true }, NIGHT);
    expect(await messenger.send(base)).toEqual({ ok: false, reason: 'quiet_hours' });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('lets a sign-in link the person just asked for through', async () => {
    const { messenger } = setup({ granted: true, adult: true }, NIGHT);
    const result = await messenger.send({
      ...base,
      purpose: 'sign_in_link',
      requestedByRecipient: true,
    });
    expect(result.ok).toBe(true);
  });

  it('still holds a confirmation or receipt the person triggered, at night', async () => {
    const { messenger, sender } = setup({ granted: true, adult: true }, NIGHT);
    expect(await messenger.send({ ...base, requestedByRecipient: true })).toEqual({
      ok: false,
      reason: 'quiet_hours',
    });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('holds a sign-in message the person did not ask for, at night', async () => {
    const { messenger } = setup({ granted: true, adult: true }, NIGHT);
    expect(await messenger.send({ ...base, purpose: 'sign_in_link' })).toEqual({
      ok: false,
      reason: 'quiet_hours',
    });
  });

  it('sends at 9 AM in the reader\'s zone', async () => {
    const { messenger } = setup();
    expect((await messenger.send(base)).ok).toBe(true);
  });

  it('uses the reader\'s zone, not the server\'s: same instant, Tokyo is awake', async () => {
    const { messenger } = setup({ granted: true, adult: true }, NIGHT);
    // 03:30 UTC is 12:30 PM in Tokyo.
    expect((await messenger.send({ ...base, timeZone: 'Asia/Tokyo' })).ok).toBe(true);
  });

  it('checks the clock after the consent lookup, not before it', async () => {
    // 2026-12-05 02:59:59 UTC is 8:59:59 PM in Chicago. The lookup takes two seconds.
    let clock = new Date('2026-12-05T02:59:59Z').getTime();
    const sender: Sender = { send: vi.fn(async () => ({ messageId: 'm1' })) };
    const consent = {
      get: vi.fn(async () => {
        clock += 2000;
        return { granted: true, adult: true };
      }),
    };
    const messenger = createMessenger({ sender, consent, now: () => new Date(clock) });
    expect(await messenger.send(base)).toEqual({ ok: false, reason: 'quiet_hours' });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('refuses a time zone it does not know', async () => {
    const { messenger } = setup();
    expect(await messenger.send({ ...base, timeZone: 'Mars/Olympus' })).toEqual({
      ok: false,
      reason: 'invalid_time_zone',
    });
  });
});

describe('what leaves the gate', () => {
  it('sends only the declared fields, with no extra data riding along', async () => {
    const { messenger, sent } = setup();
    const dirty = {
      ...base,
      ip: '203.0.113.9',
      userAgent: 'x',
      lat: 41.7,
      anonId: 'anon-1',
    } as unknown as Message;
    await messenger.send(dirty);
    expect(Object.keys(sent[0] ?? {}).sort()).toEqual(['from', 'headers', 'subject', 'text', 'to']);
    expect(JSON.stringify(sent[0])).not.toMatch(/203\.0\.113\.9|anon-1|41\.7/);
  });

  it('keeps only the sender\'s error code, never its text', async () => {
    const sender: Sender = {
      send: async () => {
        throw Object.assign(new Error('could not deliver to reader@example.org'), {
          code: 'E_RECIPIENT_NOT_ALLOWED',
        });
      },
    };
    const messenger = createMessenger({
      sender,
      consent: { get: async () => ({ granted: true, adult: true }) },
      now: MORNING,
    });
    const result = await messenger.send(base);
    expect(result).toEqual({ ok: false, reason: 'sender_failed', code: 'E_RECIPIENT_NOT_ALLOWED' });
    expect(JSON.stringify(result)).not.toContain('reader@example.org');
  });

  it('never lets a free-text error code through', async () => {
    const sender: Sender = {
      send: async () => {
        throw Object.assign(new Error('x'), { code: 'bounced for reader@example.org' });
      },
    };
    const messenger = createMessenger({
      sender,
      consent: { get: async () => ({ granted: true, adult: true }) },
      now: MORNING,
    });
    const result = await messenger.send(base);
    expect(result).toEqual({ ok: false, reason: 'sender_failed', code: 'E_UNKNOWN' });
  });
});
