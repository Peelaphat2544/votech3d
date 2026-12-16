import type { AcademicTerm, Printer } from '../types/database';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_DATETIME_NO_SEC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const LOCAL_DATETIME_WITH_SEC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?$/;
const TIME_HM_RE = /^(\d{2}):(\d{2})(?::\d{2})?$/;
const DAY_MS = 86_400_000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

export const BOOKING_OPEN_TIME = '09:00';
export const BOOKING_CLOSE_TIME = '18:00';
export const BOOKING_OPEN_MINUTES = 9 * 60; // 09:00
export const BOOKING_CLOSE_MINUTES = 18 * 60; // 18:00

function toBangkokDate(input: Date | string): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }

  const trimmed = input.trim();
  if (!trimmed) return null;

  let parsed: Date;
  if (DATE_ONLY_RE.test(trimmed)) {
    parsed = new Date(`${trimmed}T12:00:00+07:00`);
    if (Number.isNaN(parsed.getTime()) || getBangkokDateString(parsed) !== trimmed) {
      return null;
    }
    return parsed;
  }

  if (LOCAL_DATETIME_NO_SEC_RE.test(trimmed)) {
    parsed = new Date(`${trimmed}:00+07:00`);
  } else if (LOCAL_DATETIME_WITH_SEC_RE.test(trimmed)) {
    parsed = new Date(`${trimmed}+07:00`);
  } else {
    parsed = new Date(trimmed);
  }

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getBangkokDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getBangkokDateTimeLocal(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function isWeekend(date: Date | string): boolean {
  const parsed = toBangkokDate(date);
  if (!parsed) return false;

  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Bangkok',
    weekday: 'short',
  }).format(parsed);

  return weekday === 'Sat' || weekday === 'Sun';
}

/**
 * Adds N business days (Monday–Friday, excluding Saturday & Sunday) in Asia/Bangkok (UTC+7).
 */
export function addBusinessDaysBangkok(start: Date | string, businessDays: number): Date {
  const parsed = toBangkokDate(start);
  if (!parsed) {
    throw new Error('รูปแบบวันและเวลาไม่ถูกต้อง');
  }
  if (!Number.isFinite(businessDays) || businessDays <= 0) {
    return new Date(parsed.getTime());
  }

  let cursorMs = parsed.getTime() + BANGKOK_OFFSET_MS;
  let remainingMs = businessDays * DAY_MS;

  while (remainingMs > 0) {
    const dayOfWeek = new Date(cursorMs).getUTCDay(); // 0=Sun, 6=Sat in Asia/Bangkok
    const dayStartMs = Math.floor(cursorMs / DAY_MS) * DAY_MS;
    const nextDayStartMs = dayStartMs + DAY_MS;

    if (dayOfWeek === 0 || dayOfWeek === 6) {
      cursorMs = nextDayStartMs;
      continue;
    }

    const availableTodayMs = nextDayStartMs - cursorMs;
    if (remainingMs <= availableTodayMs) {
      cursorMs += remainingMs;
      remainingMs = 0;
    } else {
      remainingMs -= availableTodayMs;
      cursorMs = nextDayStartMs;
    }
  }

  return new Date(cursorMs - BANGKOK_OFFSET_MS);
}

/**
 * Returns true when at least `businessDays` Mon–Fri days (Asia/Bangkok) have elapsed since `start`.
 */
export function hasElapsedBusinessDays(
  start: Date | string | null | undefined,
  businessDays = 5,
  now = new Date()
): boolean {
  if (!start) return false;
  const parsed = toBangkokDate(start);
  if (!parsed) return false;
  const deadline = addBusinessDaysBangkok(parsed, businessDays);
  return now.getTime() >= deadline.getTime();
}

export function getNextWeekdayDateString(from = new Date()): string {
  const todayStr = getBangkokDateString(from);
  let cursor = new Date(`${todayStr}T12:00:00+07:00`);

  while (isWeekend(cursor)) {
    cursor = new Date(cursor.getTime() + 86_400_000);
  }

  return getBangkokDateString(cursor);
}

export function getDefaultWeekdayStartLocal(from = new Date()): string {
  const datePart = getNextWeekdayDateString(from);
  if (isWeekend(from)) {
    return `${datePart}T${BOOKING_OPEN_TIME}`;
  }
  const nowLocal = getBangkokDateTimeLocal(from);
  const timePart = nowLocal.split('T')[1] ?? BOOKING_OPEN_TIME;
  const mins = parseTimeToMinutes(timePart);
  if (mins === null || mins < BOOKING_OPEN_MINUTES || mins > BOOKING_CLOSE_MINUTES) {
    return `${datePart}T${BOOKING_OPEN_TIME}`;
  }
  return nowLocal;
}

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const m = timeStr.trim().match(TIME_HM_RE);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

export function formatTimeHHMM(timeStr?: string | null): string {
  if (!timeStr) return '';
  const m = timeStr.trim().match(TIME_HM_RE);
  return m ? `${m[1]}:${m[2]}` : '';
}

export function formatTimeRangeThai(start?: string | null, end?: string | null): string {
  const s = formatTimeHHMM(start);
  const e = formatTimeHHMM(end);
  if (s && e) return `${s} – ${e} น.`;
  if (s) return `${s} น.`;
  return '';
}

export function validateBookingTimeRange(startTime: string, endTime: string): string | null {
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);

  if (startMins === null || endMins === null) {
    return 'กรุณาระบุเวลาเริ่มต้นและเวลาสิ้นสุดให้ครบถ้วน';
  }

  if (
    startMins < BOOKING_OPEN_MINUTES ||
    startMins >= BOOKING_CLOSE_MINUTES ||
    endMins <= BOOKING_OPEN_MINUTES ||
    endMins > BOOKING_CLOSE_MINUTES
  ) {
    return 'สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.';
  }

  if (endMins <= startMins) {
    return 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น';
  }

  return null;
}

export function computeSuggestedEndTime(startTime: string, durationMinutes: number): string {
  const startMins = parseTimeToMinutes(startTime);
  if (startMins === null || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return '10:30';
  }
  const rawEnd = Math.min(BOOKING_CLOSE_MINUTES, Math.max(startMins + 15, startMins + Math.round(durationMinutes)));
  const hh = String(Math.floor(rawEnd / 60)).padStart(2, '0');
  const mm = String(rawEnd % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface AutoEndTimeResult {
  endTime: string;
  exceedsClose: boolean;
  projectedEndTime: string;
}

export function computeAutoEndTime(
  startTime: string,
  durationMinutes: number
): AutoEndTimeResult | null {
  const startMins = parseTimeToMinutes(startTime);
  if (
    startMins === null ||
    startMins < BOOKING_OPEN_MINUTES ||
    startMins >= BOOKING_CLOSE_MINUTES ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return null;
  }

  const roundedDuration = Math.max(1, Math.round(durationMinutes));
  const rawEndMins = startMins + roundedDuration;
  const clampedEndMins = Math.min(BOOKING_CLOSE_MINUTES, rawEndMins);

  const formatMins = (totalMins: number) => {
    const wrapped = totalMins % (24 * 60);
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  return {
    endTime: formatMins(clampedEndMins),
    exceedsClose: rawEndMins > BOOKING_CLOSE_MINUTES,
    projectedEndTime: formatMins(rawEndMins),
  };
}

export function validateBookingStartTime(startTime: string): string | null {
  const startMins = parseTimeToMinutes(startTime);
  if (startMins === null) {
    return 'กรุณาระบุเวลาเริ่มต้น';
  }
  if (startMins < BOOKING_OPEN_MINUTES || startMins >= BOOKING_CLOSE_MINUTES) {
    return 'สามารถจองเวลาได้เฉพาะช่วง 09:00 – 18:00 น.';
  }
  return null;
}

export function isTimeWithinOperatingHours(dateOrLocal: Date | string): boolean {
  const parsed = toBangkokDate(dateOrLocal);
  if (!parsed) return false;
  const hhmm = getBangkokDateTimeLocal(parsed).split('T')[1] ?? '';
  const mins = parseTimeToMinutes(hhmm);
  return mins !== null && mins >= BOOKING_OPEN_MINUTES && mins <= BOOKING_CLOSE_MINUTES;
}

export function getBangkokDateFromIso(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = toBangkokDate(iso);
  if (!parsed) return null;
  return getBangkokDateString(parsed);
}

export function getBangkokTimeHHMM(iso?: string | null): string {
  if (!iso) return '';
  const parsed = toBangkokDate(iso);
  if (!parsed) return '';
  return getBangkokDateTimeLocal(parsed).split('T')[1] ?? '';
}

export function formatThaiFullDate(dateStr: string): string {
  const parsed = toBangkokDate(dateStr);
  if (!parsed) return dateStr;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function formatThaiMonthYear(year: number, monthIndex: number): string {
  const date = new Date(Date.UTC(year, monthIndex, 15, 5, 0, 0));
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function bangkokLocalToIso(localDateTime: string): string {
  const parsed = toBangkokDate(localDateTime);
  if (!parsed) {
    throw new Error('รูปแบบวันและเวลาไม่ถูกต้อง');
  }
  return parsed.toISOString();
}

export function isWithinActiveTerm(term: AcademicTerm | null, now = new Date()): boolean {
  if (!term || !term.is_active) return false;
  const today = getBangkokDateString(now);
  return today >= term.start_date && today <= term.end_date;
}

export function suggestPrinterId(estimatedMinutes: number, printers?: Printer[]): number {
  if (printers && printers.length > 0) {
    const active = printers.filter((p) => p.status !== 'maintenance');
    const pool = active.length > 0 ? active : printers;
    const tierMatch = pool.find(
      (p) =>
        estimatedMinutes >= p.min_minutes &&
        (p.max_minutes === null || estimatedMinutes <= p.max_minutes)
    );
    if (tierMatch) return tierMatch.id;

    const availableMatch = pool.find((p) => p.status === 'available');
    if (availableMatch) return availableMatch.id;

    return pool[0].id;
  }

  if (estimatedMinutes <= 120) return 1;
  if (estimatedMinutes <= 300) return 3;
  return 4;
}

export function calculateEndTimeIso(
  startTimeIso: string,
  estimatedMinutes: number,
  bufferMinutes: number
): string {
  const clampedBuffer = Math.min(30, Math.max(15, bufferMinutes));
  const startMs = new Date(startTimeIso).getTime();
  const totalMs = (estimatedMinutes + clampedBuffer) * 60_000;
  return new Date(startMs + totalMs).toISOString();
}

export function formatThaiDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const parsed = toBangkokDate(dateStr);
  if (!parsed) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
  }).format(parsed);
}

export function formatThaiDateTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = toBangkokDate(iso);
  if (!parsed) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}
