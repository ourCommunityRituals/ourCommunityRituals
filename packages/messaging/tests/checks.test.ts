import { describe, expect, it } from 'vitest';
import { hasRemoteContent, isAddress, safeUnsubscribeUrl } from '../src/checks';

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

describe('hasRemoteContent', () => {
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
    '<img src="logo.png">', // a relative path is not carried by the mail, so it is not allowed
    '<img data-src="https://p.example.net/o.gif">',
    '<img alt="src=https://p.example.net">', // fail closed: refused though it is only text
  ])('flags a plain remote image: %s', (html) => {
    expect(hasRemoteContent(html)).toBe(true);
  });

  it.each([
    '<img src="https&#58;//pixel.example.net/o.gif">',
    '<img src="https&#x3a;//pixel.example.net/o.gif">',
    '<img src="https&colon;//pixel.example.net/o.gif">',
    '<img src="ht&#9;tps://pixel.example.net/o.gif">',
    '<img src="https:&sol;&sol;pixel.example.net/o.gif">',
    '<img src="\fhttps://pixel.example.net/o.gif">',
    '<img src="cid:logo&#58;x">',
  ])('flags an encoded or disguised remote image: %s', (html) => {
    expect(hasRemoteContent(html)).toBe(true);
  });

  it.each([
    '<link rel="stylesheet" href="https://p.example.net/a.css">',
    '<div style="background:url(https://p.example.net/o.gif)">x</div>',
    '<div style="background:u\\72l(https://p.example.net/o.gif)">x</div>',
    '<style>@import "https://p.example.net/a.css";</style>',
    '<body background="https://p.example.net/o.gif">',
    '<video poster="https://p.example.net/o.gif"></video>',
    '<iframe src="https://p.example.net"></iframe>',
    '<svg><image href="https://p.example.net/o.gif"/></svg>',
    '<input type="image" src="https://p.example.net/o.gif">',
  ])('flags other loaders: %s', (html) => {
    expect(hasRemoteContent(html)).toBe(true);
  });

  it.each([
    '<p>No images, <a href="https://oursharedevents.com/e/1">a link</a></p>',
    '<img src="cid:logo">',
    '<img src="data:image/png;base64,AAAA">',
    '<img alt="a logo">',
    '<p>Fish &amp; chips</p>',
    '',
  ])('leaves %s alone', (html) => {
    expect(hasRemoteContent(html)).toBe(false);
  });

  it('answers repeated srcset and repeated allowed src quickly', () => {
    for (const hostile of [
      `<img ${'srcset=a.png '.repeat(50_000)}>`,
      `<img ${'src=cid:x '.repeat(50_000)}>`,
      `<img src="${'srcset=a.png '.repeat(50_000)}">`,
    ]) {
      const t = Date.now();
      hasRemoteContent(hostile);
      expect(Date.now() - t).toBeLessThan(500);
    }
  });

  it('answers a hostile string quickly', () => {
    const hostile = '<img src '.repeat(50_000) + '<img '.repeat(50_000) + '>';
    const t = Date.now();
    hasRemoteContent(hostile);
    expect(Date.now() - t).toBeLessThan(500);
  });
});

describe('safeUnsubscribeUrl', () => {
  it('returns the normalised https url', () => {
    expect(safeUnsubscribeUrl('https://oursharedevents.com/u/abc123?x=1')).toBe(
      'https://oursharedevents.com/u/abc123?x=1',
    );
  });

  it.each([
    'https://',
    'https:///u/1',
    'https://localhost/u/1',
    'http://oursharedevents.com/u/1',
    'ftp://oursharedevents.com/u/1',
    'javascript:alert(1)',
    'https://user:pass@oursharedevents.com/u/1',
    'https://oursharedevents.com/u/1>, <https://evil.example.net/x',
    'https://oursharedevents.com/u/1\r\nBcc: x@example.org',
    'https://oursharedevents.com/u/1\nX-Evil: 1',
    'https://oursharedevents.com/u/ 1',
    'https://oursharedevents.com/u/<1>',
    'not a url',
    '',
  ])('refuses %j', (v) => {
    expect(safeUnsubscribeUrl(v)).toBeNull();
  });

  it('refuses a link too long for a header', () => {
    expect(safeUnsubscribeUrl(`https://oursharedevents.com/${'a'.repeat(2000)}`)).toBeNull();
  });
});
