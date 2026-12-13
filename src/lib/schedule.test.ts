import { describe, expect, it } from 'vitest';
import {
  bangkokLocalToIso,
  calculateEndTimeIso,
  getDefaultWeekdayStartLocal,
  getNextWeekdayDateString,
  isWeekend,
  suggestPrinterId,
} from './schedule';

describe('isWeekend (Asia/Bangkok timezone)', () => {
  it('allows Monday through Friday date strings', () => {
    expect(isWeekend('2026-04-27')).toBe(false); // Monday
    expect(isWeekend('2026-04-28')).toBe(false); // Tuesday
    expect(isWeekend('2026-04-29')).toBe(false); // Wednesday
    expect(isWeekend('2026-04-30')).toBe(false); // Thursday
    expect(isWeekend('2026-05-01')).toBe(false); // Friday
  });

  it('blocks Saturday and Sunday date and datetime-local strings', () => {
    expect(isWeekend('2026-05-02')).toBe(true); // Saturday
    expect(isWeekend('2026-05-03')).toBe(true); // Sunday
    expect(isWeekend('2026-05-02T09:00')).toBe(true); // Saturday morning Bangkok
    expect(isWeekend('2026-05-03T23:59')).toBe(true); // Sunday late night Bangkok
    expect(isWeekend('2026-05-04T00:00')).toBe(false); // Monday midnight Bangkok
  });

  it('respects Asia/Bangkok (UTC+7) midnight boundaries for UTC Date objects', () => {
    // 2026-05-01T16:59:59Z === 2026-05-01 23:59:59+07:00 (Friday in Bangkok)
    expect(isWeekend(new Date('2026-05-01T16:59:59Z'))).toBe(false);
    // 2026-05-01T17:00:00Z === 2026-05-02 00:00:00+07:00 (Saturday in Bangkok)
    expect(isWeekend(new Date('2026-05-01T17:00:00Z'))).toBe(true);
    // 2026-05-03T16:59:59Z === 2026-05-03 23:59:59+07:00 (Sunday in Bangkok)
    expect(isWeekend(new Date('2026-05-03T16:59:59Z'))).toBe(true);
    // 2026-05-03T17:00:00Z === 2026-05-04 00:00:00+07:00 (Monday in Bangkok)
    expect(isWeekend(new Date('2026-05-03T17:00:00Z'))).toBe(false);
  });

  it('handles invalid or empty inputs gracefully', () => {
    expect(isWeekend('')).toBe(false);
    expect(isWeekend('not-a-date')).toBe(false);
    expect(isWeekend('2026-02-31')).toBe(false);
  });
});

describe('weekday defaults & Bangkok scheduling helpers', () => {
  it('advances weekend dates to the following Monday in Asia/Bangkok', () => {
    // Friday afternoon Bangkok -> stays Friday
    expect(getNextWeekdayDateString(new Date('2026-05-01T08:00:00Z'))).toBe('2026-05-01');
    // Friday 17:30Z === Saturday 00:30 Bangkok -> advances to Monday 2026-05-04
    expect(getNextWeekdayDateString(new Date('2026-05-01T17:30:00Z'))).toBe('2026-05-04');
    // Sunday noon Bangkok -> advances to Monday 2026-05-04
    expect(getNextWeekdayDateString(new Date('2026-05-03T05:00:00Z'))).toBe('2026-05-04');
    // Monday morning Bangkok -> stays Monday
    expect(getNextWeekdayDateString(new Date('2026-05-04T02:00:00Z'))).toBe('2026-05-04');
  });

  it('defaults ApproveModal start time to Monday 09:00 when opened on a weekend', () => {
    // Saturday 10:15 Bangkok
    expect(getDefaultWeekdayStartLocal(new Date('2026-05-02T03:15:00Z'))).toBe('2026-05-04T09:00');
    // Wednesday 14:30 Bangkok
    expect(getDefaultWeekdayStartLocal(new Date('2026-04-29T07:30:00Z'))).toBe('2026-04-29T14:30');
  });

  it('converts Bangkok datetime-local strings into UTC ISO timestamps', () => {
    expect(bangkokLocalToIso('2026-05-04T09:00')).toBe('2026-05-04T02:00:00.000Z');
  });

  it('preserves printer tier suggestion and buffer-clamped end time calculation', () => {
    expect(suggestPrinterId(90)).toBe(1);
    expect(suggestPrinterId(240)).toBe(3);
    expect(suggestPrinterId(360)).toBe(4);
    expect(calculateEndTimeIso('2026-05-04T02:00:00.000Z', 60, 20)).toBe('2026-05-04T03:20:00.000Z');
    expect(calculateEndTimeIso('2026-05-04T02:00:00.000Z', 60, 5)).toBe('2026-05-04T03:15:00.000Z');
  });
});
