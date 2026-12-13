import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOOKING_PROGRESS_RANGES,
  formatDriveFileName,
  formatUploadBytes,
  mapUploadBytesToProgress,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  sanitizeFileSegment,
  stepAsymptoticProgress,
  uploadBookingFileToDrive,
  validateBookingFiles,
  validateSingleBookingFile,
} from './storage';

function makeMockFile(name: string, sizeBytes: number, type = 'application/octet-stream'): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

describe('Drive filename sanitization & formatting', () => {
  it('replaces slashes in classroom names like m5/1 -> m5-1 and ม.5/1 -> ม.5-1', () => {
    expect(sanitizeFileSegment('m5/1')).toBe('m5-1');
    expect(sanitizeFileSegment('ม.5/1')).toBe('ม.5-1');
    expect(sanitizeFileSegment('m6\\2')).toBe('m6-2');
  });

  it('strips invalid filesystem characters and collapses whitespace', () => {
    expect(sanitizeFileSegment('  เคส:เซ็นเซอร์ *Arduino?  ')).toBe('เคสเซ็นเซอร์_Arduino');
    expect(sanitizeFileSegment('///', 'fallback')).toBe('fallback');
  });

  it('formats filenames strictly as {student_name}_{classroom}_{project_title}.{ext}', () => {
    expect(formatDriveFileName('Somchai Jaidee', 'm5/1', 'Sensor Case', 'STL')).toBe(
      'Somchai_Jaidee_m5-1_Sensor_Case.stl'
    );
    expect(formatDriveFileName('นายสมชาย ใจดี', 'ม.5/1', 'เคส Arduino', 'gcode')).toBe(
      'นายสมชาย_ใจดี_ม.5-1_เคส_Arduino.gcode'
    );
  });
});

describe('validateBookingFiles (25 MB Apps Script limit)', () => {
  it('accepts valid Option A and Option B files up to exactly 25 MB', () => {
    const exactLimitStl = makeMockFile('part.stl', MAX_UPLOAD_FILE_SIZE_BYTES);
    const exactLimitPng = makeMockFile('slicer.png', MAX_UPLOAD_FILE_SIZE_BYTES, 'image/png');

    expect(validateBookingFiles('A', exactLimitStl, exactLimitPng, 90)).toBeNull();
    expect(validateBookingFiles('B', exactLimitStl, null, null)).toBeNull();
  });

  it('rejects model files larger than 25 MB', () => {
    const oversizedModel = makeMockFile('huge.stl', MAX_UPLOAD_FILE_SIZE_BYTES + 1);
    const smallImg = makeMockFile('slicer.png', 1024, 'image/png');

    expect(validateBookingFiles('A', oversizedModel, smallImg, 60)).toBe('ขนาดไฟล์ต้องไม่เกิน 25 MB');
    expect(validateBookingFiles('B', oversizedModel, null, null)).toBe('ขนาดไฟล์ต้องไม่เกิน 25 MB');
  });

  it('rejects slicer images larger than 25 MB for Option A', () => {
    const smallModel = makeMockFile('part.gcode', 4096);
    const oversizedImg = makeMockFile('slicer.png', MAX_UPLOAD_FILE_SIZE_BYTES + 1, 'image/png');

    expect(validateBookingFiles('A', smallModel, oversizedImg, 45)).toBe(
      'ขนาดไฟล์ภาพ Slicer ต้องไม่เกิน 25 MB'
    );
  });

  it('enforces allowed extensions for Option A (.stl/.gcode) and Option B (.stl only)', () => {
    const gcodeFile = makeMockFile('model.gcode', 1024);
    const objFile = makeMockFile('model.obj', 1024);
    const img = makeMockFile('slicer.jpg', 1024, 'image/jpeg');

    expect(validateBookingFiles('A', gcodeFile, img, 30)).toBeNull();
    expect(validateBookingFiles('B', gcodeFile, null, null)).toBe('แบบ B รองรับเฉพาะไฟล์ .stl เท่านั้น');
    expect(validateBookingFiles('A', objFile, img, 30)).toBe('แบบ A รองรับเฉพาะไฟล์ .stl หรือ .gcode');
  });

  it('rejects unsupported slicer image extensions (e.g. .heic or .gif) to match upload-to-drive', () => {
    const stlFile = makeMockFile('model.stl', 1024);
    const heicImg = makeMockFile('slicer.heic', 1024, 'image/heic');
    const gifImg = makeMockFile('slicer.gif', 1024, 'image/gif');
    const webpImg = makeMockFile('slicer.webp', 1024, 'image/webp');

    expect(validateBookingFiles('A', stlFile, heicImg, 30)).toBe(
      'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP'
    );
    expect(validateBookingFiles('A', stlFile, gifImg, 30)).toBe(
      'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP'
    );
    expect(validateBookingFiles('A', stlFile, webpImg, 30)).toBeNull();
  });

  it('allows Option A without a 3D model file while still requiring model file for Option B', () => {
    const slicerPng = makeMockFile('slicer.png', 2048, 'image/png');

    expect(validateBookingFiles('A', null, slicerPng, 75)).toBeNull();
    expect(validateBookingFiles('A', null, null, 75)).toBe(
      'แบบ A ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer ด้วย'
    );
    expect(validateBookingFiles('B', null, null, null)).toBe('กรุณาอัปโหลดไฟล์โมเดล 3 มิติ');
  });

  it('validates single files immediately on change for Android permissive file pickers', () => {
    const upperStl = makeMockFile('BRACKET.STL', 2048);
    const gcode = makeMockFile('print.gcode', 4096);
    const pdf = makeMockFile('homework.pdf', 1024, 'application/pdf');
    const oversized = makeMockFile('huge.stl', MAX_UPLOAD_FILE_SIZE_BYTES + 10);
    const jpg = makeMockFile('preview.JPG', 4096, 'image/jpeg');
    const heic = makeMockFile('photo.heic', 4096, 'image/heic');

    expect(validateSingleBookingFile('model', 'A', upperStl)).toBeNull();
    expect(validateSingleBookingFile('model', 'A', gcode)).toBeNull();
    expect(validateSingleBookingFile('model', 'B', gcode)).toBe('แบบ B รองรับเฉพาะไฟล์ .stl เท่านั้น');
    expect(validateSingleBookingFile('model', 'A', pdf)).toBe('แบบ A รองรับเฉพาะไฟล์ .stl หรือ .gcode');
    expect(validateSingleBookingFile('model', 'A', oversized)).toBe('ขนาดไฟล์ต้องไม่เกิน 25 MB');
    expect(validateSingleBookingFile('slicer', 'A', jpg)).toBeNull();
    expect(validateSingleBookingFile('slicer', 'A', heic)).toBe(
      'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP'
    );
  });
});

describe('Upload progress helpers (0-100% workflow)', () => {
  it('maps byte transfer progress accurately into the 15-70% range', () => {
    expect(mapUploadBytesToProgress(0, 1000)).toBe(BOOKING_PROGRESS_RANGES.UPLOAD_START);
    expect(mapUploadBytesToProgress(500, 1000)).toBeCloseTo(42.5, 5);
    expect(mapUploadBytesToProgress(1000, 1000)).toBe(BOOKING_PROGRESS_RANGES.UPLOAD_END);
    expect(mapUploadBytesToProgress(1500, 1000)).toBe(BOOKING_PROGRESS_RANGES.UPLOAD_END);
    expect(mapUploadBytesToProgress(-10, 1000)).toBe(BOOKING_PROGRESS_RANGES.UPLOAD_START);
    expect(mapUploadBytesToProgress(0, 0)).toBe(BOOKING_PROGRESS_RANGES.UPLOAD_START);
  });

  it('advances asymptotic progress smoothly toward the ceiling without exceeding it', () => {
    let current = 70;
    for (let i = 0; i < 40; i++) {
      const next = stepAsymptoticProgress(current, 87.5, 0.14);
      expect(next).toBeGreaterThanOrEqual(current);
      expect(next).toBeLessThanOrEqual(87.5);
      current = next;
    }
    expect(current).toBeCloseTo(87.5, 1);
    expect(stepAsymptoticProgress(88, 87.5)).toBe(87.5);
  });

  it('formats byte transfer sizes cleanly in KB and MB', () => {
    expect(formatUploadBytes(0)).toBe('0 KB');
    expect(formatUploadBytes(512 * 1024)).toBe('512 KB');
    expect(formatUploadBytes(12.5 * 1024 * 1024)).toBe('12.5 MB');
  });
});

describe('uploadBookingFileToDrive via XMLHttpRequest', () => {
  const originalXhr = globalThis.XMLHttpRequest;

  afterEach(() => {
    globalThis.XMLHttpRequest = originalXhr;
    vi.restoreAllMocks();
  });

  it('streams FormData with auth headers and reports byte progress + completion', async () => {
    const progressEvents: number[] = [];
    let uploadDoneCalled = false;
    const capturedHeaders: Record<string, string> = {};
    let capturedUrl = '';
    let capturedMethod = '';

    class MockXMLHttpRequest {
      status = 200;
      responseText = JSON.stringify({
        fileId: 'drive-id-123',
        fileUrl: 'https://drive.google.com/file/d/drive-id-123/view',
        rollbackToken: 'tok-abc',
      });
      responseType = '';
      timeout = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      onabort: (() => void) | null = null;
      upload: {
        onprogress: ((e: ProgressEvent) => void) | null;
        onload: (() => void) | null;
      } = {
        onprogress: null,
        onload: null,
      };

      open(method: string, url: string) {
        capturedMethod = method;
        capturedUrl = url;
      }
      setRequestHeader(key: string, value: string) {
        capturedHeaders[key] = value;
      }
      abort() {
        this.onabort?.();
      }
      send() {
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: 500_000,
          total: 1_000_000,
        } as ProgressEvent);
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: 1_000_000,
          total: 1_000_000,
        } as ProgressEvent);
        this.upload.onload?.();
        this.onload?.();
      }
    }

    globalThis.XMLHttpRequest = MockXMLHttpRequest as unknown as typeof XMLHttpRequest;

    const stlFile = makeMockFile('bracket.stl', 1_000_000);
    const result = await uploadBookingFileToDrive(
      stlFile,
      'model',
      { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ตัวยึดเซ็นเซอร์' },
      {
        accessToken: 'test-jwt-token',
        onProgress: (ev) => progressEvents.push(ev.percent),
        onUploadComplete: () => {
          uploadDoneCalled = true;
        },
      }
    );

    expect(capturedMethod).toBe('POST');
    expect(capturedUrl).toMatch(/\/functions\/v1\/upload-to-drive$/);
    expect(capturedHeaders.Authorization).toBe('Bearer test-jwt-token');
    expect(capturedHeaders.apikey).toBeTruthy();
    expect(capturedHeaders['Content-Type']).toBeUndefined();
    expect(capturedHeaders['content-type']).toBeUndefined();
    expect(progressEvents).toEqual([50, 100, 100]);
    expect(uploadDoneCalled).toBe(true);
    expect(result).toEqual({
      fileId: 'drive-id-123',
      fileUrl: 'https://drive.google.com/file/d/drive-id-123/view',
      rollbackToken: 'tok-abc',
    });
  });

  it('automatically retries with an in-memory Blob when direct File XHR hits status 0 on Android', async () => {
    let attempts = 0;

    class AndroidContentUriFallbackXHR {
      status = 0;
      responseText = '';
      responseType = '';
      timeout = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      onabort: (() => void) | null = null;
      upload: {
        onprogress: ((e: ProgressEvent) => void) | null;
        onload: (() => void) | null;
      } = {
        onprogress: null,
        onload: null,
      };
      open() {}
      setRequestHeader() {}
      abort() {}
      send() {
        attempts += 1;
        if (attempts === 1) {
          this.status = 0;
          this.onerror?.();
          return;
        }
        this.status = 200;
        this.responseText = JSON.stringify({
          fileId: 'drive-fallback-999',
          fileUrl: 'https://drive.google.com/file/d/drive-fallback-999/view',
        });
        this.upload.onload?.();
        this.onload?.();
      }
    }

    globalThis.XMLHttpRequest = AndroidContentUriFallbackXHR as unknown as typeof XMLHttpRequest;

    const stlFile = new File(['solid test\nendsolid test'], 'android_part.stl', {
      type: 'application/octet-stream',
    });
    const result = await uploadBookingFileToDrive(
      stlFile,
      'model',
      { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ชิ้นงานมือถือ' },
      { accessToken: 'test-jwt-token' }
    );

    expect(attempts).toBe(2);
    expect(result.fileId).toBe('drive-fallback-999');
  });

  it('includes HTTP status code and server error message on non-2xx responses', async () => {
    class ServerErrorXHR {
      status = 502;
      responseText = JSON.stringify({ error: 'อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ' });
      responseType = '';
      timeout = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      onabort: (() => void) | null = null;
      upload = { onprogress: null, onload: null };
      open() {}
      setRequestHeader() {}
      abort() {}
      send() {
        this.onload?.();
      }
    }

    globalThis.XMLHttpRequest = ServerErrorXHR as unknown as typeof XMLHttpRequest;

    const stlFile = makeMockFile('part.stl', 2048);
    await expect(
      uploadBookingFileToDrive(
        stlFile,
        'model',
        { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ทดสอบ' },
        { accessToken: 'test-jwt-token' }
      )
    ).rejects.toThrow('อัปโหลดไม่สำเร็จ HTTP 502: อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ');
  });

  it('sets 120s timeout and rejects cleanly with Thai message on XHR timeout', async () => {
    let seenTimeout = 0;

    class TimeoutXHR {
      status = 0;
      responseText = '';
      responseType = '';
      timeout = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      onabort: (() => void) | null = null;
      upload = { onprogress: null, onload: null };
      open() {}
      setRequestHeader() {}
      abort() {}
      send() {
        seenTimeout = this.timeout;
        this.ontimeout?.();
      }
    }

    globalThis.XMLHttpRequest = TimeoutXHR as unknown as typeof XMLHttpRequest;

    const stlFile = makeMockFile('large.stl', 15 * 1024 * 1024);
    await expect(
      uploadBookingFileToDrive(
        stlFile,
        'model',
        { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ชิ้นงานใหญ่' },
        { accessToken: 'test-jwt-token' }
      )
    ).rejects.toThrow('อัปโหลดไม่สำเร็จ: หมดเวลาการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง');
    expect(seenTimeout).toBe(120_000);
  });
});
