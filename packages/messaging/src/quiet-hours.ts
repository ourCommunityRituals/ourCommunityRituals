/** Nothing is sent between 9 PM and 8 AM in the reader's time zone. */
export const QUIET_START_HOUR = 21;
export const QUIET_END_HOUR = 8;

/** The hour (0 to 23) at `when` in `timeZone`. Throws RangeError on a bad zone. */
export function hourIn(timeZone: string, when: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(when);
  const hour = parts.find((p) => p.type === 'hour')?.value;
  return Number(hour);
}

export function isQuietHour(hour: number): boolean {
  return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}
