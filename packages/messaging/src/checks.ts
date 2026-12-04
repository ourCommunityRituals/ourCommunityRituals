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

/**
 * True when the html has an image that loads from elsewhere (`src` or `srcset`
 * pointing at http:, https: or //). That is how an open is tracked. Images
 * that carry their own data (`data:`, `cid:`) are not remote. It errs toward
 * refusing: a tag with no closing `>` is checked to the end of the text, and
 * `src=http` written inside another attribute's text is also flagged.
 */
export function hasRemoteImage(html: string): boolean {
  const lower = html.toLowerCase();
  let from = 0;
  for (;;) {
    const start = lower.indexOf('<img', from);
    if (start === -1) return false;
    const end = lower.indexOf('>', start);
    const tag = lower.slice(start, end === -1 ? lower.length : end);
    // The next search starts after this tag, so no text is scanned twice.
    from = end === -1 ? lower.length : end + 1;

    let at = 0;
    for (;;) {
      const found = tag.indexOf('src', at);
      if (found === -1) break;
      at = found + 3;
      const isSet = tag.startsWith('set', at);
      let i = skipSpaces(tag, isSet ? at + 3 : at);
      if (tag[i] !== '=') continue;
      i = skipSpaces(tag, i + 1);
      if (tag[i] === '"' || tag[i] === "'") i = skipSpaces(tag, i + 1);
      const value = tag.slice(i);
      if (isSet ? value.includes('//') : startsRemote(value)) return true;
    }
  }
}

function startsRemote(value: string): boolean {
  return value.startsWith('http:') || value.startsWith('https:') || value.startsWith('//');
}
