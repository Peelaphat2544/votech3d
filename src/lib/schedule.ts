import type { AcademicTerm } from '../types/database';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_DATETIME_NO_SEC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const LOCAL_DATETIME_WITH_SEC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?$/;
const DAY_MS = 86_400_000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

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
  if (isWeekend(from)) {
    return `${getNextWeekdayDateString(from)}T09:00`;
  }
  return getBangkokDateTimeLocal(from);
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

export function suggestPrinterId(estimatedMinutes: number): 1 | 2 | 3 | 4 {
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
