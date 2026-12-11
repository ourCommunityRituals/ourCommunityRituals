import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  COUNT_FLOOR,
  PUBLISH_ROUNDING,
  applyCountFloor,
  floorTotalOfParts,
  publishCount,
  roundForPublish,
} from '../src/index';

// A small seeded generator, so the property cases are the same on every run.
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('the one K', () => {
  test('K is 5 and rounding is by 5', () => {
    expect(COUNT_FLOOR).toBe(5);
    expect(PUBLISH_ROUNDING).toBe(COUNT_FLOOR);
  });
});

describe('applyCountFloor (the exact gate)', () => {
  test.each([0, 1, 2, 3, 4])('%i is withheld', (n) => {
    expect(applyCountFloor(n)).toEqual({ count: null, suppressed: true, floor: 5 });
  });
  test.each([5, 6, 12, 42, 1000])('%i is exact', (n) => {
    expect(applyCountFloor(n)).toEqual({ count: n, suppressed: false, floor: 5 });
  });
  test('negative, NaN and Infinity are treated as 0 and withheld', () => {
    for (const bad of [-1, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])
      expect(applyCountFloor(bad)).toEqual({ count: null, suppressed: true, floor: 5 });
  });
  test('4.9 floors to 4 and is withheld; 5.9 gives 5', () => {
    expect(applyCountFloor(4.9).suppressed).toBe(true);
    expect(applyCountFloor(5.9)).toEqual({ count: 5, suppressed: false, floor: 5 });
  });
  test('a custom floor is echoed', () => {
    expect(applyCountFloor(7, 8)).toEqual({ count: null, suppressed: true, floor: 8 });
    expect(applyCountFloor(8, 8)).toEqual({ count: 8, suppressed: false, floor: 8 });
  });
});

describe('the floor can be raised but never lowered', () => {
  test.each([4, 3, 1, 0, -1, Number.NaN, Number.NEGATIVE_INFINITY])('floor %s still withholds 4', (f) => {
    expect(applyCountFloor(4, f)).toEqual({ count: null, suppressed: true, floor: 5 });
    expect(publishCount(4, f)).toEqual({ count: null, suppressed: true, floor: 5 });
    expect(floorTotalOfParts([4, 4, 4], f)).toEqual({ count: null, suppressed: true, floor: 5 });
  });
  test('a lower floor still publishes 5 as 5, with floor echoed as 5', () => {
    expect(publishCount(5, 1)).toEqual({ count: 5, suppressed: false, floor: 5 });
  });
  test('roundForPublish is never a gate: 4 gives 0, not withheld', () => {
    expect(roundForPublish(4)).toBe(0);
  });
});

describe('publishCount (gate on the exact value, then round down)', () => {
  test.each([5, 6, 7, 8, 9])('%i publishes as 5, never withheld', (n) => {
    expect(publishCount(n)).toEqual({ count: 5, suppressed: false, floor: 5 });
  });
  test('12 gives 10; 4 is withheld', () => {
    expect(publishCount(12).count).toBe(10);
    expect(publishCount(4)).toEqual({ count: null, suppressed: true, floor: 5 });
  });
  test('a custom floor is echoed', () => {
    expect(publishCount(20, 10).floor).toBe(10);
  });
});

describe('roundForPublish', () => {
  test('12 gives 10, 5 gives 5, 4 gives 0', () => {
    expect(roundForPublish(12)).toBe(10);
    expect(roundForPublish(5)).toBe(5);
    expect(roundForPublish(4)).toBe(0);
  });
  test('NaN, negative and Infinity give 0', () => {
    for (const bad of [Number.NaN, -3, Number.POSITIVE_INFINITY]) expect(roundForPublish(bad)).toBe(0);
  });
  test('always a multiple of 5, never above the input', () => {
    for (let n = 0; n <= 500; n++) {
      const r = roundForPublish(n);
      expect(r % 5).toBe(0);
      expect(r).toBeLessThanOrEqual(n);
      expect(n - r).toBeLessThan(5);
    }
  });
  test('works straight in .map (one argument)', () => {
    expect([12, 7, 3].map(roundForPublish)).toEqual([10, 5, 0]);
  });
});

describe('floorTotalOfParts (drop before sum)', () => {
  test('6 and 3 give 5 (the 3 never returns)', () => {
    expect(floorTotalOfParts([6, 3]).count).toBe(5);
  });
  test('3 and 3 are withheld, however large together', () => {
    expect(floorTotalOfParts([3, 3])).toEqual({ count: null, suppressed: true, floor: 5 });
  });
  test('7 and 8 give 10', () => {
    expect(floorTotalOfParts([7, 8]).count).toBe(10);
  });
  test('null and undefined count as 0; an empty list is withheld', () => {
    expect(floorTotalOfParts([null, undefined, 9]).count).toBe(5);
    expect(floorTotalOfParts([]).suppressed).toBe(true);
  });
  test('differencing: total minus the published parts is never 1 to 4', () => {
    const next = rng(20261211);
    for (let i = 0; i < 2000; i++) {
      const parts = Array.from({ length: 1 + Math.floor(next() * 6) }, () => Math.floor(next() * 40));
      const published = parts.map((p) => publishCount(p).count ?? 0);
      const total = floorTotalOfParts(parts).count ?? 0;
      const diff = total - published.reduce((a, b) => a + b, 0);
      expect(diff === 0 || diff >= 5 || diff <= -5 || total === 0).toBe(true);
      expect(diff).toBe(0);
    }
  });
});

describe('the exact sub-floor value never appears in the result', () => {
  test.each([0, 1, 2, 3, 4])('raw %i', (raw) => {
    for (const out of [applyCountFloor(raw), publishCount(raw), floorTotalOfParts([raw, raw])]) {
      const text = JSON.stringify(out);
      expect(text).toContain('"count":null');
      if (raw > 0) expect(text.replace('"floor":5', '')).not.toContain(String(raw));
    }
  });
});

describe('isolation: the package knows no app and no identity word', () => {
  const dir = join(__dirname, '..', 'src');
  const text = readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  test('imports nothing from an app or a package', () => {
    expect(code).not.toMatch(/\bimport\b|\brequire\(/);
    expect(code).not.toMatch(/@ocr\/|oursharedevents|ourwkrp/i);
  });
  test('carries no identity word in code', () => {
    expect(code).not.toMatch(/\b(user|contributor|anon|session|email|name)\b/i);
  });
});
