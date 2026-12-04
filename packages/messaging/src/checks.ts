/**
 * Two input checks written as plain scans, not regular expressions: the
 * address and the html come from outside, and a scan runs in linear time on
 * any input, however hostile.
 */

const ADDRESS_MAX = 254;

/** One `@`, text on both sides, a dot inside the domain, no spaces or angle brackets. */
export function isAddress(value: string): boolean {
  if (value.length > ADDRESS_MAX) return false;
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  const domain = value.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  if (dot < 1 || dot === domain.length - 1) return false;
  for (const ch of value) {
    if (ch === '<' || ch === '>' || ch.trim() === '') return false;
  }
  return true;
}

function skipSpaces(text: string, from: number): number {
  let i = from;
  while (i < text.length && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) i++;
  return i;
}

/** Tags and attributes that load something from elsewhere, or can hide a loader. */
const LOADERS = [
  '<link', '<video', '<audio', '<source', '<iframe', '<embed', '<object', '<svg', '<script',
  '<style', '<input', '<image', '<base', 'url(', '@import', 'background=', 'poster=',
];

/**
 * True when the html could load anything from elsewhere, which is how an open
 * is tracked. Written as an allowlist and failing closed:
 *
 * - tags and attributes that load things (`LOADERS`) are refused outright;
 * - an `<img>` may carry only a `cid:` or `data:image/` source, so a remote
 *   URL is refused however it is spelled, and a tag containing `&` (an entity
 *   such as `&#58;` that a mail client would decode) is refused;
 * - `srcset` is refused, and so is any backslash (a CSS escape can hide `url(`).
 *
 * A tag with no closing `>` is checked to the end of the text.
 */
export function hasRemoteContent(html: string): boolean {
  const lower = html.toLowerCase();
  if (lower.includes('\\')) return true;
  for (const token of LOADERS) if (lower.includes(token)) return true;

  let from = 0;
  for (;;) {
    const start = lower.indexOf('<img', from);
    if (start === -1) return false;
    const end = lower.indexOf('>', start);
    const tag = lower.slice(start, end === -1 ? lower.length : end);
    // The next search starts after this tag, so no text is scanned twice.
    from = end === -1 ? lower.length : end + 1;

    if (tag.includes('&')) return true;

    let at = 0;
    for (;;) {
      const found = tag.indexOf('src', at);
      if (found === -1) break;
      at = found + 3;
      if (tag.startsWith('set', at)) return true;
      let i = skipSpaces(tag, at);
      if (tag[i] !== '=') continue;
      i = skipSpaces(tag, i + 1);
      if (tag[i] === '"' || tag[i] === "'") i = skipSpaces(tag, i + 1);
      // startsWith at an offset: no copy of the rest of the tag for each match.
      if (!tag.startsWith('cid:', i) && !tag.startsWith('data:image/', i)) return true;
    }
  }
}

const UNSUBSCRIBE_MAX = 2000;

/**
 * Parses an unsubscribe link and returns the normalised https URL, or null if
 * it cannot safely sit inside a List-Unsubscribe header: not https, no real
 * host, a login in it, too long, or any space, control character or angle
 * bracket in what was given.
 */
export function safeUnsubscribeUrl(value: string): string | null {
  if (value.length > UNSUBSCRIBE_MAX) return null;
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code <= 0x20 || code === 0x7f || ch === '<' || ch === '>' || ch === '"') return null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (!url.hostname.includes('.')) return null;
  if (url.username !== '' || url.password !== '') return null;
  return url.href;
}
