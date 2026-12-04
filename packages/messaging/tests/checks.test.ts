import { describe, expect, it } from 'vitest';
import { hasRemoteImage, isAddress } from '../src/checks';

describe('isAddress', () => {
  it.each(['reader@example.org', 'a.b+tag@mail.example.co.uk'])('accepts %s', (v) => {
    expect(isAddress(v)).toBe(true);
  });

  it.each([
    'not-an-address',
    '@example.org',
    'reader@',
    'reader@example',
    'reader@.org',
    'reader@example.',
    'two@@example.org',
    'a@b@example.org',
    'has space@example.org',
    'angle<@example.org',
    'reader@exa mple.org',
    '',
  ])('refuses %j', (v) => {
    expect(isAddress(v)).toBe(false);
  });

  it('refuses an address over 254 characters', () => {
    expect(isAddress(`${'a'.repeat(250)}@example.org`)).toBe(false);
  });

  it('answers a hostile string quickly (no backtracking)', () => {
    const hostile = `${'!@!.'}${'!.'.repeat(100_000)}`;
    const t = Date.now();
    isAddress(hostile);
    expect(Date.now() - t).toBeLessThan(250);
  });
});

describe('hasRemoteImage', () => {
  it.each([
    '<img src="https://pixel.example.net/o.gif">',
    "<img src='http://pixel.example.net/o.gif'>",
    '<img src=//pixel.example.net/o.gif>',
    '<IMG SRC = "HTTPS://pixel.example.net/o.gif">',
    '<p>hi</p><img alt="x" width="1" src="https://p.example.net/o.gif" height="1">',
    '<img srcset="a.png 1x, https://p.example.net/b.png 2x">',
    '<img alt="x"><img src="https://p.example.net/o.gif">',
    '<img <img src="https://p.example.net/o.gif">',
    '<img src="https://p.example.net/o.gif"',
    '<img alt="src=https://p.example.net">', // fail closed: refused though it is only text
  ])('flags %s', (html) => {
    expect(hasRemoteImage(html)).toBe(true);
  });

  it.each([
    '<p>No images, <a href="https://oursharedevents.com/e/1">a link</a></p>',
    '<img src="cid:logo">',
    '<img src="data:image/png;base64,AAAA">',
    '<img',
    '',
  ])('leaves %s alone', (html) => {
    expect(hasRemoteImage(html)).toBe(false);
  });

  it('answers a hostile string quickly', () => {
    const hostile = '<img src '.repeat(50_000) + '<img '.repeat(50_000) + '>';
    const t = Date.now();
    hasRemoteImage(hostile);
    expect(Date.now() - t).toBeLessThan(500);
  });
});
