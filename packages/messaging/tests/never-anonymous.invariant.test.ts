import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Structural tripwire for OCR_STANDARD_messaging.md: the package reads no
 * visitor IP or location, opens no network connection of its own, and imports
 * nothing. A sender is handed in; the package never reaches out.
 */
const SRC = join(__dirname, '..', 'src');
const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));

// Code only: comments may name what is forbidden.
function code(file: string): string {
  return readFileSync(join(SRC, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('messaging never-anonymous invariant (source scan)', () => {
  it('scans the real source files', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
  });

  it.each(files)('%s reads no IP, geography or request object', (file) => {
    expect(code(file)).not.toMatch(
      /cf-connecting-ip|x-forwarded-for|x-real-ip|request\.cf\b|\.headers\.get\(|geolocation/i,
    );
  });

  it.each(files)('%s opens no network connection and names no outside sender', (file) => {
    expect(code(file)).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|api\.resend|resend\.com/i);
  });

  it.each(files)('%s imports nothing outside this package', (file) => {
    const imports = [...code(file).matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const spec of imports) expect(spec?.startsWith('./')).toBe(true);
  });

  it('the only file that says "named" gates on it exactly once', () => {
    const body = code('messenger.ts');
    expect(body.match(/side\s*!==\s*'named'/g)?.length).toBe(1);
  });
});
