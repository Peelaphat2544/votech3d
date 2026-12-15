import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOOKING_PROGRESS_RANGES,
  formatDriveFileName,
  formatUploadBytes,
  getBookingDriveFiles,
  mapUploadBytesToProgress,
  MAX_FILES_PER_BOOKING,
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

describe('Drive filename sanitization & indexed formatting', () => {
  it('replaces slashes in classroom names like m5/1 -> m5-1 and ม.5/1 -> ม.5-1', () => {
    expect(sanitizeFileSegment('m5/1')).toBe('m5-1');
    expect(sanitizeFileSegment('ม.5/1')).toBe('ม.5-1');
    expect(sanitizeFileSegment('m6\\2')).toBe('m6-2');
  });

  it('strips invalid filesystem characters and collapses whitespace', () => {
    expect(sanitizeFileSegment('  เคส:เซ็นเซอร์ *Arduino?  ')).toBe('เคสเซ็นเซอร์_Arduino');
    expect(sanitizeFileSegment('///', 'fallback')).toBe('fallback');
  });

  it('formats filenames strictly as {student_name}_{classroom}_{project_title}_{index}.{ext}', () => {
    expect(formatDriveFileName('Somchai Jaidee', 'm5/1', 'Sensor Case', 'STL')).toBe(
      'Somchai_Jaidee_m5-1_Sensor_Case_1.stl'
    );
    expect(formatDriveFileName('นายสมชาย ใจดี', 'ม.5/1', 'เคส Arduino', 'gcode', 3)).toBe(
      'นายสมชาย_ใจดี_ม.5-1_เคส_Arduino_3.gcode'
    );
  });
});

describe('validateBookingFiles (50 MB Resumable Upload & up to 10 files)', () => {
  it('accepts valid files up to 50 MB and up to 10 files per booking', () => {
    const exactLimitStl = makeMockFile('part.stl', MAX_UPLOAD_FILE_SIZE_BYTES);
    const exactLimitPng = makeMockFile('slicer.png', MAX_UPLOAD_FILE_SIZE_BYTES, 'image/png');
    const tenStls = Array.from({ length: 10 }, (_, idx) => makeMockFile(`part_${idx + 1}.stl`, 1024));
    const nineStls = Array.from({ length: 9 }, (_, idx) => makeMockFile(`part_${idx + 1}.stl`, 1024));

    expect(validateBookingFiles('A', [exactLimitStl], exactLimitPng, 90)).toBeNull();
    expect(validateBookingFiles('B', [exactLimitStl], null, null)).toBeNull();
    expect(validateBookingFiles('B', tenStls, null, null)).toBeNull();
    expect(validateBookingFiles('A', nineStls, exactLimitPng, 45)).toBeNull();
  });

  it('rejects bookings with more than 10 total files', () => {
    const elevenStls = Array.from({ length: 11 }, (_, idx) =>
      makeMockFile(`part_${idx + 1}.stl`, 1024)
    );
    const tenStls = Array.from({ length: 10 }, (_, idx) =>
      makeMockFile(`part_${idx + 1}.stl`, 1024)
    );
    const smallImg = makeMockFile('slicer.png', 1024, 'image/png');

    expect(validateBookingFiles('B', elevenStls, null, null)).toBe(
      `สามารถแนบไฟล์ได้สูงสุด ${MAX_FILES_PER_BOOKING} ไฟล์ต่อคำขอ`
    );
    expect(validateBookingFiles('A', tenStls, smallImg, 30)).toBe(
      `สามารถแนบไฟล์ได้สูงสุด ${MAX_FILES_PER_BOOKING} ไฟล์ต่อคำขอ`
    );
  });

  it('rejects model files larger than 50 MB', () => {
    const oversizedModel = makeMockFile('huge.stl', MAX_UPLOAD_FILE_SIZE_BYTES + 1);
    const smallImg = makeMockFile('slicer.png', 1024, 'image/png');

    expect(validateBookingFiles('A', [oversizedModel], smallImg, 60)).toBe(
      'ขนาดไฟล์ต้องไม่เกิน 50 MB'
    );
    expect(validateBookingFiles('B', [oversizedModel], null, null)).toBe(
      'ขนาดไฟล์ต้องไม่เกิน 50 MB'
    );
  });

  it('rejects slicer images larger than 50 MB for known-duration mode', () => {
    const smallModel = makeMockFile('part.gcode', 4096);
    const oversizedImg = makeMockFile('slicer.png', MAX_UPLOAD_FILE_SIZE_BYTES + 1, 'image/png');

    expect(validateBookingFiles('A', [smallModel], oversizedImg, 45)).toBe(
      'ขนาดไฟล์ภาพ Slicer ต้องไม่เกิน 50 MB'
    );
  });

  it('enforces allowed extensions for ทราบเวลาพิมพ์ (.stl/.gcode) and ประเมินเวลาพิมพ์ (.stl only)', () => {
    const gcodeFile = makeMockFile('model.gcode', 1024);
    const objFile = makeMockFile('model.obj', 1024);
    const img = makeMockFile('slicer.jpg', 1024, 'image/jpeg');

    expect(validateBookingFiles('A', [gcodeFile], img, 30)).toBeNull();
    expect(validateBookingFiles('B', [gcodeFile], null, null)).toBe(
      'โหมดประเมินเวลาพิมพ์รองรับเฉพาะไฟล์ .stl เท่านั้น'
    );
    expect(validateBookingFiles('A', [objFile], img, 30)).toBe(
      'โหมดทราบเวลาพิมพ์รองรับเฉพาะไฟล์ .stl หรือ .gcode'
    );
  });

  it('rejects unsupported slicer image extensions (e.g. .heic or .gif)', () => {
    const stlFile = makeMockFile('model.stl', 1024);
    const heicImg = makeMockFile('slicer.heic', 1024, 'image/heic');
    const gifImg = makeMockFile('slicer.gif', 1024, 'image/gif');
    const webpImg = makeMockFile('slicer.webp', 1024, 'image/webp');

    expect(validateBookingFiles('A', [stlFile], heicImg, 30)).toBe(
      'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP'
    );
    expect(validateBookingFiles('A', [stlFile], gifImg, 30)).toBe(
      'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP'
    );
    expect(validateBookingFiles('A', [stlFile], webpImg, 30)).toBeNull();
  });

  it('allows ทราบเวลาพิมพ์ without 3D model files while requiring .stl for ประเมินเวลาพิมพ์', () => {
    const slicerPng = makeMockFile('slicer.png', 2048, 'image/png');

    expect(validateBookingFiles('A', [], slicerPng, 75)).toBeNull();
    expect(validateBookingFiles('A', [], null, 75)).toBe(
      'โหมดทราบเวลาพิมพ์ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer ด้วย'
    );
    expect(validateBookingFiles('B', [], null, null)).toBe(
      'โหมดประเมินเวลาพิมพ์ต้องอัปโหลดไฟล์ .stl อย่างน้อย 1 ไฟล์'
    );
  });

  it('validates single files immediately on change for Android file pickers', () => {
    const upperStl = makeMockFile('BRACKET.STL', 2048);
    const gcode = makeMockFile('print.gcode', 4096);
    const pdf = makeMockFile('homework.pdf', 1024, 'application/pdf');
    const oversized = makeMockFile('huge.stl', MAX_UPLOAD_FILE_SIZE_BYTES + 10);
    const jpg = makeMockFile('preview.JPG', 4096, 'image/jpeg');
    const heic = makeMockFile('photo.heic', 4096, 'image/heic');

    expect(validateSingleBookingFile('model', 'A', upperStl)).toBeNull();
    expect(validateSingleBookingFile('model', 'A', gcode)).toBeNull();
    expect(validateSingleBookingFile('model', 'B', gcode)).toBe(
      'โหมดประเมินเวลาพิมพ์รองรับเฉพาะไฟล์ .stl เท่านั้น'
    );
    expect(validateSingleBookingFile('model', 'A', pdf)).toBe(
      'โหมดทราบเวลาพิมพ์รองรับเฉพาะไฟล์ .stl หรือ .gcode'
    );
    expect(validateSingleBookingFile('model', 'A', oversized)).toBe('ขนาดไฟล์ต้องไม่เกิน 50 MB');
    expect(validateSingleBookingFile('slicer', 'A', jpg)).toBeNull();
    expect(validateSingleBookingFile('slicer', 'A', heic)).toBe(
      'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP'
    );
  });
});

describe('getBookingDriveFiles helper', () => {
  it('merges drive_files JSONB and deduplicates legacy URLs cleanly', () => {
    const files = getBookingDriveFiles({
      drive_files: [
        {
          fileId: 'f1',
          fileUrl: 'https://drive.google.com/file/d/f1/view',
          fileName: 'part_1.stl',
          sizeBytes: 2048,
          kind: 'model',
        },
      ],
      drive_file_id: 'f1',
      drive_file_url: 'https://drive.google.com/file/d/f1/view',
      slicer_drive_file_id: 's1',
      slicer_drive_url: 'https://drive.google.com/file/d/s1/view',
    });

    expect(files).toHaveLength(2);
    expect(files[0].fileName).toBe('part_1.stl');
    expect(files[1].kind).toBe('slicer');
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

describe('uploadBookingFileToDrive via Google Drive Resumable Upload', () => {
  const originalXhr = globalThis.XMLHttpRequest;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.XMLHttpRequest = originalXhr;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('calls init-drive-upload (init -> PUT uploadUrl -> finalize) and reports byte progress', async () => {
    const progressEvents: number[] = [];
    let uploadDoneCalled = false;
    const fetchCalls: Array<{ url: string; body: Record<string, unknown>; auth?: string }> = [];
    const capturedXhrHeaders: Record<string, string> = {};
    let capturedPutUrl = '';
    let capturedPutMethod = '';

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      fetchCalls.push({ url, body, auth: headers.Authorization });

      if (body.action === 'init') {
        return new Response(
          JSON.stringify({
            uploadUrl: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc',
            fileName: 'สมชาย_ม.5-1_ตัวยึดเซ็นเซอร์_2.stl',
            mimeType: 'application/octet-stream',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          fileId: 'drive-id-123',
          fileUrl: 'https://drive.google.com/file/d/drive-id-123/view',
          rollbackToken: 'tok-abc',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    class MockResumablePutXHR {
      status = 200;
      responseText = JSON.stringify({ id: 'drive-id-123' });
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
        capturedPutMethod = method;
        capturedPutUrl = url;
      }
      setRequestHeader(key: string, value: string) {
        capturedXhrHeaders[key] = value;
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

    globalThis.XMLHttpRequest = MockResumablePutXHR as unknown as typeof XMLHttpRequest;

    const stlFile = makeMockFile('bracket.stl', 1_000_000);
    const result = await uploadBookingFileToDrive(
      stlFile,
      'model',
      {
        studentName: 'สมชาย',
        classroom: 'ม.5/1',
        projectTitle: 'ตัวยึดเซ็นเซอร์',
        option: 'B',
        fileIndex: 2,
      },
      {
        accessToken: 'test-jwt-token',
        onProgress: (ev) => progressEvents.push(ev.percent),
        onUploadComplete: () => {
          uploadDoneCalled = true;
        },
      }
    );

    expect(fetchCalls).toHaveLength(2);
    expect(fetchCalls[0].url).toMatch(/\/functions\/v1\/init-drive-upload$/);
    expect(fetchCalls[0].auth).toBe('Bearer test-jwt-token');
    expect(fetchCalls[0].body.action).toBe('init');
    expect(fetchCalls[0].body.fileIndex).toBe(2);
    expect(fetchCalls[1].body).toEqual({ action: 'finalize', fileId: 'drive-id-123' });

    expect(capturedPutMethod).toBe('PUT');
    expect(capturedPutUrl).toContain('uploadType=resumable');
    expect(capturedXhrHeaders['Content-Type']).toBe('application/octet-stream');
    expect(capturedXhrHeaders.Authorization).toBeUndefined();
    expect(progressEvents).toEqual([50, 100, 100]);
    expect(uploadDoneCalled).toBe(true);
    expect(result).toEqual({
      fileId: 'drive-id-123',
      fileUrl: 'https://drive.google.com/file/d/drive-id-123/view',
      fileName: 'สมชาย_ม.5-1_ตัวยึดเซ็นเซอร์_2.stl',
      sizeBytes: 1_000_000,
      kind: 'model',
      mimeType: 'application/octet-stream',
      rollbackToken: 'tok-abc',
    });
  });

  it('automatically retries with an in-memory Blob when direct File PUT XHR hits status 0 on Android', async () => {
    let putAttempts = 0;

    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (body.action === 'init') {
        return new Response(
          JSON.stringify({
            uploadUrl: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=retry',
            fileName: 'สมชาย_ม.5-1_ชิ้นงานมือถือ_1.stl',
            mimeType: 'application/octet-stream',
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          fileId: 'drive-fallback-999',
          fileUrl: 'https://drive.google.com/file/d/drive-fallback-999/view',
        }),
        { status: 200 }
      );
    }) as typeof fetch;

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
        putAttempts += 1;
        if (putAttempts === 1) {
          this.status = 0;
          this.onerror?.();
          return;
        }
        this.status = 200;
        this.responseText = JSON.stringify({ id: 'drive-fallback-999' });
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
      { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ชิ้นงานมือถือ', option: 'B' },
      { accessToken: 'test-jwt-token' }
    );

    expect(putAttempts).toBe(2);
    expect(result.fileId).toBe('drive-fallback-999');
  });

  it('includes HTTP status code and server error message on non-2xx init-drive-upload responses', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'ไม่สามารถเตรียมพื้นที่อัปโหลดบน Google Drive ได้' }), {
        status: 502,
      })
    ) as typeof fetch;

    const stlFile = makeMockFile('part.stl', 2048);
    await expect(
      uploadBookingFileToDrive(
        stlFile,
        'model',
        { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ทดสอบ', option: 'B' },
        { accessToken: 'test-jwt-token' }
      )
    ).rejects.toThrow('อัปโหลดไม่สำเร็จ HTTP 502: ไม่สามารถเตรียมพื้นที่อัปโหลดบน Google Drive ได้');
  });

  it('sets 180s timeout and rejects cleanly with Thai message on PUT XHR timeout', async () => {
    let seenTimeout = 0;

    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          uploadUrl: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=t1',
          fileName: 'สมชาย_ม.5-1_ชิ้นงานใหญ่_1.stl',
          mimeType: 'application/octet-stream',
        }),
        { status: 200 }
      )
    ) as typeof fetch;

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

    const stlFile = makeMockFile('large.stl', 45 * 1024 * 1024);
    await expect(
      uploadBookingFileToDrive(
        stlFile,
        'model',
        { studentName: 'สมชาย', classroom: 'ม.5/1', projectTitle: 'ชิ้นงานใหญ่', option: 'B' },
        { accessToken: 'test-jwt-token' }
      )
    ).rejects.toThrow('อัปโหลดไม่สำเร็จ: หมดเวลาการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง');
    expect(seenTimeout).toBe(180_000);
  });
});
