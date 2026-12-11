/**
 * @ocr/floor: the one count floor for every OCR product.
 *
 * Numbers in, numbers out. This package knows no person, no event and no app,
 * so sharing it crosses no identity boundary (invariants 1 and 22).
 *
 * The rule (OSE-665, OSE-683, OSE-2151; owner rulings 2026-08-08, 2026-11-16
 * and 2026-11-18): a count under K (5) is withheld, with no exceptions. From K
 * up, a published count of people or of their actions is rounded DOWN to a
 * multiple of 5, so two reads a moment apart never show one person's action
 * (12 then 13). `applyCountFloor` stays EXACT: it is the gate (is this shown at
 * all). A total published beside its parts drops the small parts before it
 * sums them (`floorTotalOfParts`).
 *
 * What stays in each app on purpose: OSE's row lists (a list of people is
 * returned whole or not at all) and OW's bucket lists (rows drop one by one).
 * They differ because their rows differ, and they import these five names.
 */

/** Uniform K. The one place the number lives. */
export const COUNT_FLOOR = 5;

/** Every published count is rounded down to a multiple of this. */
export const PUBLISH_ROUNDING = COUNT_FLOOR;

export interface FlooredCount {
  /** The count when it clears the floor; null when withheld. */
  count: number | null;
  /** True when the true count is under the floor (0 to floor - 1). */
  suppressed: boolean;
  /** The floor applied, echoed so a client can say "fewer than N" without hardcoding. */
  floor: number;
}

/**
 * A count rounded down to a multiple of PUBLISH_ROUNDING (12 gives 10). One argument,
 * so it can go to `.map`. NEVER A GATE: 4 gives 0, it is not withheld. Gate with
 * `applyCountFloor` or `publishCount`.
 */
export function roundForPublish(n: number): number {
  const v = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return v - (v % PUBLISH_ROUNDING);
}

/**
 * The floor in force: a caller may raise it, never lower it. Passing 4, 0, -1 or
 * NaN still gives K, so no surface can quietly weaken the floor.
 */
function effectiveFloor(floor: number): number {
  return Number.isFinite(floor) ? Math.max(floor, COUNT_FLOOR) : COUNT_FLOOR;
}

/** The exact gate: under the floor is withheld, otherwise the whole number is kept. */
export function applyCountFloor(raw: number, requestedFloor: number = COUNT_FLOOR): FlooredCount {
  const floor = effectiveFloor(requestedFloor);
  const n = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  if (n < floor) return { count: null, suppressed: true, floor };
  return { count: n, suppressed: false, floor };
}

/**
 * The published form of a count: withheld under the floor exactly as
 * `applyCountFloor` withholds it; from the floor up, rounded down to a multiple
 * of 5. The gate is the exact value, so 5 to 9 publish as 5, never as withheld.
 */
export function publishCount(raw: number, requestedFloor: number = COUNT_FLOOR): FlooredCount {
  const floored = applyCountFloor(raw, requestedFloor);
  if (floored.count === null) return floored;
  return { ...floored, count: roundForPublish(floored.count) };
}

/**
 * A total published beside its parts (drop before sum). A part under the floor
 * never joins the sum: with parts 6 and 3, a total of 9 would hand back the 3.
 * Each surviving part is rounded as it is published, so the total is the sum of
 * the parts as a reader sees them (7 and 8 publish as 5 and 5, total 10). With
 * no surviving part the total is withheld, however large the small parts are
 * together (3 + 3 is not 6).
 */
export function floorTotalOfParts(
  parts: readonly (number | null | undefined)[],
  requestedFloor: number = COUNT_FLOOR
): FlooredCount {
  const floor = effectiveFloor(requestedFloor);
  let sum = 0;
  for (const part of parts) sum += publishCount(part ?? 0, floor).count ?? 0;
  return publishCount(sum, floor);
}
