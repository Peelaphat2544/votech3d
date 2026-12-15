import { afterEach, describe, expect, it } from 'vitest';
import {
  BOOKING_DRAFT_STORAGE_KEY,
  clearBookingDraft,
  isLineInAppBrowser,
  loadBookingDraft,
  saveBookingDraft,
} from './bookingDraft';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('bookingDraft sessionStorage helpers', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: Window }).window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  function installMockSessionStorage() {
    const sessionStorage = createMemoryStorage();
    (globalThis as { window?: { sessionStorage: Storage } }).window = { sessionStorage };
    return sessionStorage;
  }

  it('saves, loads, and clears booking form drafts cleanly', () => {
    installMockSessionStorage();

    saveBookingDraft({
      option: 'B',
      printMode: 'teacher',
      studentName: 'นายสมชาย ใจดี',
      studentClass: 'ม.5/1',
      projectTitle: 'เคสเซ็นเซอร์',
      requestedDate: '2026-12-18',
      estimatedMinutes: '',
      assignedTeacherEmail: 'teacher@psuwit.ac.th',
      filamentType: 'PLA',
      filamentColor: 'ดำ',
      notes: 'สีดำ',
    });

    expect(loadBookingDraft('2026-12-14')).toEqual({
      option: 'B',
      printMode: 'teacher',
      studentName: 'นายสมชาย ใจดี',
      studentClass: 'ม.5/1',
      projectTitle: 'เคสเซ็นเซอร์',
      requestedDate: '2026-12-18',
      estimatedMinutes: '',
      assignedTeacherEmail: 'teacher@psuwit.ac.th',
      filamentType: 'PLA',
      filamentColor: 'ดำ',
      notes: 'สีดำ',
    });

    clearBookingDraft();
    expect(loadBookingDraft('2026-12-14')).toBeNull();
  });

  it('omits stale past requestedDate values while preserving typed text fields', () => {
    installMockSessionStorage();

    saveBookingDraft({
      option: 'A',
      studentName: 'สมหญิง',
      studentClass: 'ม.6/2',
      projectTitle: 'ฐานตั้งกล้อง',
      requestedDate: '2026-12-01',
      estimatedMinutes: '90',
      notes: '',
    });

    const restored = loadBookingDraft('2026-12-14');
    expect(restored?.requestedDate).toBeUndefined();
    expect(restored?.projectTitle).toBe('ฐานตั้งกล้อง');
    expect(restored?.estimatedMinutes).toBe('90');
  });

  it('returns null safely when sessionStorage contains malformed JSON', () => {
    const storage = installMockSessionStorage();
    storage.setItem(BOOKING_DRAFT_STORAGE_KEY, '{invalid-json');
    expect(loadBookingDraft()).toBeNull();
  });
});

describe('isLineInAppBrowser', () => {
  it('detects LINE Android / iOS in-app browsers accurately', () => {
    expect(
      isLineInAppBrowser(
        'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.19.0'
      )
    ).toBe(true);
    expect(
      isLineInAppBrowser(
        'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
      )
    ).toBe(false);
  });
});
