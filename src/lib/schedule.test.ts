import { describe, expect, it } from 'vitest';
import {
  addBusinessDaysBangkok,
  bangkokLocalToIso,
  calculateEndTimeIso,
  computeAutoEndTime,
  computeSuggestedEndTime,
  getDefaultWeekdayStartLocal,
  getNextWeekdayDateString,
  hasElapsedBusinessDays,
  isTimeWithinOperatingHours,
  isWeekend,
  suggestPrinterId,
  validateBookingStartTime,
  validateBookingTimeRange,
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

describe('5-business-day expiration (Asia/Bangkok Mon–Fri)', () => {
  it('counts 5 business days across a weekend from a Monday rejection', () => {
    // Rejected Monday 2026-04-27 10:00 ICT (03:00Z)
    // 5 business days -> Monday 2026-05-04 10:00 ICT (03:00Z)
    const rejectedAt = '2026-04-27T03:00:00.000Z';
    const deadline = addBusinessDaysBangkok(rejectedAt, 5);
    expect(deadline.toISOString()).toBe('2026-05-04T03:00:00.000Z');

    // Sunday night before deadline -> not expired
    expect(hasElapsedBusinessDays(rejectedAt, 5, new Date('2026-05-03T16:59:59.000Z'))).toBe(false);
    // 1 second before deadline -> not expired
    expect(hasElapsedBusinessDays(rejectedAt, 5, new Date('2026-05-04T02:59:59.000Z'))).toBe(false);
    // Exact deadline -> expired
    expect(hasElapsedBusinessDays(rejectedAt, 5, new Date('2026-05-04T03:00:00.000Z'))).toBe(true);
  });

  it('skips Saturday and Sunday when rejected on Friday afternoon', () => {
    // Rejected Friday 2026-05-01 15:30 ICT (08:30Z)
    // Sat May 2 & Sun May 3 skipped -> 5 business days end Friday 2026-05-08 15:30 ICT (08:30Z)
    const rejectedAt = '2026-05-01T08:30:00.000Z';
    expect(addBusinessDaysBangkok(rejectedAt, 5).toISOString()).toBe('2026-05-08T08:30:00.000Z');
    expect(hasElapsedBusinessDays(rejectedAt, 5, new Date('2026-05-08T08:29:59.000Z'))).toBe(false);
    expect(hasElapsedBusinessDays(rejectedAt, 5, new Date('2026-05-08T08:30:00.000Z'))).toBe(true);
  });

  it('counts 5 full Mon–Fri business days when rejected on a weekend (Asia/Bangkok boundary)', () => {
    // 2026-05-01T17:00:00Z === Saturday 2026-05-02 00:00 ICT
    // Mon May 4 .. Fri May 8 = 5 full business days -> expires Saturday 2026-05-09 00:00 ICT (2026-05-08T17:00:00Z)
    const saturdayBangkokMidnightUtc = '2026-05-01T17:00:00.000Z';
    expect(addBusinessDaysBangkok(saturdayBangkokMidnightUtc, 5).toISOString()).toBe(
      '2026-05-08T17:00:00.000Z'
    );
    expect(
      hasElapsedBusinessDays(saturdayBangkokMidnightUtc, 5, new Date('2026-05-08T16:59:59.000Z'))
    ).toBe(false);
    expect(
      hasElapsedBusinessDays(saturdayBangkokMidnightUtc, 5, new Date('2026-05-08T17:00:00.000Z'))
    ).toBe(true);
  });

  it('returns false safely for null or invalid timestamps', () => {
    expect(hasElapsedBusinessDays(null, 5)).toBe(false);
    expect(hasElapsedBusinessDays(undefined, 5)).toBe(false);
    expect(hasElapsedBusinessDays('invalid-date', 5)).toBe(false);
  });
});

describe('09:00–18:00 operating hours & time slot validation', () => {
  it('accepts valid time ranges within 09:00 – 18:00', () => {
    expect(validateBookingTimeRange('09:00', '10:30')).toBeNull();
    expect(validateBookingTimeRange('09:00', '18:00')).toBeNull();
    expect(validateBookingTimeRange('13:15', '17:45')).toBeNull();
  });

  it('rejects time ranges outside 09:00 – 18:00 or with end <= start', () => {
    expect(validateBookingTimeRange('08:59', '10:00')).toBe(
      'สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.'
    );
    expect(validateBookingTimeRange('17:00', '18:01')).toBe(
      'สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.'
    );
    expect(validateBookingTimeRange('18:00', '18:30')).toBe(
      'สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.'
    );
    expect(validateBookingTimeRange('14:00', '14:00')).toBe('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
    expect(validateBookingTimeRange('15:00', '13:00')).toBe('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
  });

  it('computes suggested end times and clamps cleanly at 18:00', () => {
    expect(computeSuggestedEndTime('09:00', 95)).toBe('10:35');
    expect(computeSuggestedEndTime('16:30', 180)).toBe('18:00');
  });

  it('auto-calculates exact end times from start time and Slicer minutes', () => {
    expect(computeAutoEndTime('09:00', 10)).toEqual({
      endTime: '09:10',
      exceedsClose: false,
      projectedEndTime: '09:10',
    });
    expect(computeAutoEndTime('13:15', 95)).toEqual({
      endTime: '14:50',
      exceedsClose: false,
      projectedEndTime: '14:50',
    });
    expect(computeAutoEndTime('16:30', 180)).toEqual({
      endTime: '18:00',
      exceedsClose: true,
      projectedEndTime: '19:30',
    });
    expect(computeAutoEndTime('08:30', 60)).toBeNull();
    expect(computeAutoEndTime('18:00', 60)).toBeNull();
    expect(validateBookingStartTime('09:00')).toBeNull();
    expect(validateBookingStartTime('17:59')).toBeNull();
    expect(validateBookingStartTime('18:00')).toBe('สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.');
  });

  it('validates Asia/Bangkok operating hours for scheduled start times', () => {
    expect(isTimeWithinOperatingHours('2026-05-04T09:00')).toBe(true);
    expect(isTimeWithinOperatingHours('2026-05-04T18:00')).toBe(true);
    expect(isTimeWithinOperatingHours('2026-05-04T08:59')).toBe(false);
    expect(isTimeWithinOperatingHours('2026-05-04T18:01')).toBe(false);
  });
});
