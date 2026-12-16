import type { BookingOption, PrintMode } from '../types/database';

export const BOOKING_DRAFT_STORAGE_KEY = 'votech3d:booking-draft:v1';

export interface BookingFormDraft {
  option: BookingOption;
  printMode?: PrintMode;
  studentName: string;
  studentClass: string;
  projectTitle: string;
  requestedDate: string;
  requestedStartTime?: string;
  requestedEndTime?: string;
  estimatedMinutes: string;
  projectId?: string;
  assignedTeacherEmail?: string;
  filamentType?: string;
  filamentColor?: string;
  notes: string;
}

const DATE_YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HM_RE = /^\d{2}:\d{2}$/;

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function loadBookingDraft(minDate?: string): Partial<BookingFormDraft> | null {
  const storage = getSafeSessionStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(BOOKING_DRAFT_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const draft: Partial<BookingFormDraft> = {};

    if (parsed.option === 'A' || parsed.option === 'B') {
      draft.option = parsed.option;
    }
    if (parsed.printMode === 'self' || parsed.printMode === 'teacher') {
      draft.printMode = parsed.printMode;
    }
    if (typeof parsed.studentName === 'string') {
      draft.studentName = parsed.studentName;
    }
    if (typeof parsed.studentClass === 'string') {
      draft.studentClass = parsed.studentClass;
    }
    if (typeof parsed.projectTitle === 'string') {
      draft.projectTitle = parsed.projectTitle;
    }
    if (typeof parsed.requestedDate === 'string' && DATE_YMD_RE.test(parsed.requestedDate)) {
      if (!minDate || parsed.requestedDate >= minDate) {
        draft.requestedDate = parsed.requestedDate;
      }
    }
    if (typeof parsed.requestedStartTime === 'string' && TIME_HM_RE.test(parsed.requestedStartTime)) {
      draft.requestedStartTime = parsed.requestedStartTime;
    }
    if (typeof parsed.requestedEndTime === 'string' && TIME_HM_RE.test(parsed.requestedEndTime)) {
      draft.requestedEndTime = parsed.requestedEndTime;
    }
    if (typeof parsed.estimatedMinutes === 'string') {
      draft.estimatedMinutes = parsed.estimatedMinutes;
    }
    if (typeof parsed.projectId === 'string') {
      draft.projectId = parsed.projectId;
    }
    if (typeof parsed.assignedTeacherEmail === 'string') {
      draft.assignedTeacherEmail = parsed.assignedTeacherEmail;
    }
    if (typeof parsed.filamentType === 'string') {
      draft.filamentType = parsed.filamentType;
    }
    if (typeof parsed.filamentColor === 'string') {
      draft.filamentColor = parsed.filamentColor;
    }
    if (typeof parsed.notes === 'string') {
      draft.notes = parsed.notes;
    }

    return draft;
  } catch {
    return null;
  }
}

export function saveBookingDraft(draft: BookingFormDraft): void {
  const storage = getSafeSessionStorage();
  if (!storage) return;

  try {
    storage.setItem(BOOKING_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / private WebView restrictions
  }
}

export function clearBookingDraft(): void {
  const storage = getSafeSessionStorage();
  if (!storage) return;

  try {
    storage.removeItem(BOOKING_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

export function isLineInAppBrowser(userAgent?: string): boolean {
  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent
        : '';
  return /\bLine\//i.test(ua);
}
