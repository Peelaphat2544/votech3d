import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';
import type { BookingOption } from '../types/database';

const LEGACY_BUCKET = '3d-models';
export const MAX_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const ALLOWED_SLICER_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp'] as const;
export const UPLOAD_TIMEOUT_MS = 180_000; // 3 minutes for large files + Apps Script Drive save

export const BOOKING_PROGRESS_RANGES = {
  PREPARE_END: 15,
  UPLOAD_START: 15,
  UPLOAD_END: 70,
  DRIVE_END: 88,
  SAVE_END: 96,
  DONE: 100,
} as const;

export interface DriveUploadMetadata {
  studentName: string;
  classroom: string;
  projectTitle: string;
}

export interface DriveUploadResult {
  fileId: string;
  fileUrl: string;
  rollbackToken?: string;
}

export interface DriveUploadProgressEvent {
  loaded: number;
  total: number;
  percent: number;
}

export interface DriveUploadOptions {
  onProgress?: (progress: DriveUploadProgressEvent) => void;
  onUploadComplete?: () => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  accessToken?: string;
}

export function mapUploadBytesToProgress(
  loadedBytes: number,
  totalBytes: number,
  startPercent: number = BOOKING_PROGRESS_RANGES.UPLOAD_START,
  endPercent: number = BOOKING_PROGRESS_RANGES.UPLOAD_END
): number {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    return startPercent;
  }
  const safeLoaded = Math.max(0, Number.isFinite(loadedBytes) ? loadedBytes : 0);
  const ratio = Math.min(1, safeLoaded / totalBytes);
  return startPercent + ratio * (endPercent - startPercent);
}

export function stepAsymptoticProgress(
  current: number,
  ceiling: number,
  factor = 0.14
): number {
  if (current >= ceiling) return ceiling;
  const remaining = ceiling - current;
  const delta = Math.max(0.25, remaining * factor);
  return Math.min(ceiling, current + delta);
}

export function formatUploadBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const mb = 1024 * 1024;
  if (bytes >= mb) {
    return `${(bytes / mb).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function sanitizeFileSegment(value: string, fallback = 'item'): string {
  const cleaned = value
    .trim()
    .replace(/[/\\]+/g, '-')
    .replace(/[:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[_-]+|[_-]+$/g, '');

  return cleaned || fallback;
}

export function formatDriveFileName(
  studentName: string,
  classroom: string,
  projectTitle: string,
  ext: string
): string {
  const safeStudent = sanitizeFileSegment(studentName, 'student');
  const safeClass = sanitizeFileSegment(classroom, 'class');
  const safeProject = sanitizeFileSegment(projectTitle, 'model');
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  return `${safeStudent}_${safeClass}_${safeProject}.${safeExt}`;
}

export function validateSingleBookingFile(
  kind: 'model' | 'slicer',
  option: BookingOption,
  file: File
): string | null {
  if (file.size <= 0) {
    return kind === 'slicer' ? 'ภาพ Slicer ที่เลือกไม่มีข้อมูล' : 'ไฟล์โมเดลที่เลือกไม่มีข้อมูล';
  }

  if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    return kind === 'slicer'
      ? 'ขนาดไฟล์ภาพ Slicer ต้องไม่เกิน 25 MB'
      : 'ขนาดไฟล์ต้องไม่เกิน 25 MB';
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (kind === 'slicer') {
    if (!(ALLOWED_SLICER_IMAGE_EXTS as readonly string[]).includes(ext)) {
      return 'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP';
    }
    return null;
  }

  if (option === 'A') {
    if (!['stl', 'gcode'].includes(ext)) {
      return 'แบบ A รองรับเฉพาะไฟล์ .stl หรือ .gcode';
    }
  } else if (ext !== 'stl') {
    return 'แบบ B รองรับเฉพาะไฟล์ .stl เท่านั้น';
  }

  return null;
}

export function validateBookingFiles(
  option: BookingOption,
  modelFile: File | null,
  slicerImage: File | null,
  estimatedMinutes: number | null
): string | null {
  if (!modelFile) {
    return 'กรุณาอัปโหลดไฟล์โมเดล 3 มิติ';
  }

  const modelError = validateSingleBookingFile('model', option, modelFile);
  if (modelError) {
    return modelError;
  }

  if (option === 'A') {
    if (!slicerImage) {
      return 'แบบ A ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer ด้วย';
    }
    const slicerError = validateSingleBookingFile('slicer', option, slicerImage);
    if (slicerError) {
      return slicerError;
    }
    if (!estimatedMinutes || estimatedMinutes <= 0) {
      return 'แบบ A ต้องระบุเวลาพิมพ์เป็นนาที';
    }
  }

  return null;
}

function parseUploadJsonResponse(rawText: string): {
  fileId?: string;
  fileUrl?: string;
  rollbackToken?: string;
  error?: string;
} | null {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as {
      fileId?: string;
      fileUrl?: string;
      rollbackToken?: string;
      error?: string;
    };
  } catch {
    return null;
  }
}

export async function uploadBookingFileToDrive(
  file: File,
  kind: 'model' | 'slicer',
  metadata: DriveUploadMetadata,
  options?: DriveUploadOptions
): Promise<DriveUploadResult> {
  if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    throw new Error('ขนาดไฟล์ต้องไม่เกิน 25 MB');
  }

  let accessToken = options?.accessToken?.trim();
  if (!accessToken) {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr || !sessionData.session?.access_token) {
      throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
    }
    accessToken = sessionData.session.access_token;
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('kind', kind);
  formData.append('student_name', metadata.studentName.trim());
  formData.append('classroom', metadata.classroom.trim());
  formData.append('project_title', metadata.projectTitle.trim());

  const endpoint = `${SUPABASE_URL}/functions/v1/upload-to-drive`;

  return new Promise<DriveUploadResult>((resolve, reject) => {
    if (options?.signal?.aborted) {
      reject(new Error('ยกเลิกการอัปโหลดไฟล์แล้ว'));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;
    let lastKnownTotal = Math.max(1, file.size);
    let uploadCompletedNotified = false;

    const cleanup = () => {
      if (options?.signal) {
        options.signal.removeEventListener('abort', handleAbortSignal);
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = (result: DriveUploadResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const handleAbortSignal = () => {
      xhr.abort();
    };

    if (options?.signal) {
      options.signal.addEventListener('abort', handleAbortSignal, { once: true });
    }

    xhr.open('POST', endpoint, true);
    xhr.timeout = options?.timeoutMs ?? UPLOAD_TIMEOUT_MS;
    xhr.responseType = 'text';
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);

    xhr.upload.onprogress = (event: ProgressEvent) => {
      const total = event.lengthComputable && event.total > 0 ? event.total : lastKnownTotal;
      lastKnownTotal = Math.max(lastKnownTotal, total);
      const loaded = Math.min(Math.max(0, event.loaded), lastKnownTotal);
      const percent = lastKnownTotal > 0 ? Math.min(100, (loaded / lastKnownTotal) * 100) : 0;

      options?.onProgress?.({
        loaded,
        total: lastKnownTotal,
        percent,
      });
    };

    xhr.upload.onload = () => {
      if (uploadCompletedNotified) return;
      uploadCompletedNotified = true;
      options?.onProgress?.({
        loaded: lastKnownTotal,
        total: lastKnownTotal,
        percent: 100,
      });
      options?.onUploadComplete?.();
    };

    xhr.onload = () => {
      if (!uploadCompletedNotified) {
        uploadCompletedNotified = true;
        options?.onUploadComplete?.();
      }

      const rawText = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      const result = parseUploadJsonResponse(rawText);

      if (xhr.status < 200 || xhr.status >= 300) {
        if (result?.error) {
          fail(new Error(result.error));
          return;
        }
        if (xhr.status === 413) {
          fail(new Error('ขนาดไฟล์ต้องไม่เกิน 25 MB'));
          return;
        }
        if (xhr.status === 401) {
          fail(new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'));
          return;
        }
        fail(new Error(`อัปโหลดไฟล์ไม่สำเร็จ รหัสข้อผิดพลาด ${xhr.status}`));
        return;
      }

      if (!result?.fileId || !result?.fileUrl) {
        fail(new Error(result?.error ?? 'อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ'));
        return;
      }

      succeed({
        fileId: result.fileId,
        fileUrl: result.fileUrl,
        rollbackToken: result.rollbackToken,
      });
    };

    xhr.onerror = () => {
      fail(new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์อัปโหลดไฟล์ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'));
    };

    xhr.ontimeout = () => {
      fail(new Error('หมดเวลาการอัปโหลดไฟล์ กรุณาลองใหม่อีกครั้ง'));
    };

    xhr.onabort = () => {
      fail(new Error('ยกเลิกการอัปโหลดไฟล์แล้ว'));
    };

    try {
      xhr.send(formData);
    } catch {
      fail(new Error('ไม่สามารถเริ่มการอัปโหลดไฟล์ได้ กรุณาลองใหม่อีกครั้ง'));
    }
  });
}

/**
 * Legacy fallback for pre-Google-Drive bookings that only have Supabase Storage paths.
 */
export async function getSignedModelUrl(path: string, expiresInSeconds = 300): Promise<string> {
  const { data, error } = await supabase.storage
    .from(LEGACY_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'ไม่สามารถสร้างลิงก์ดาวน์โหลดได้');
  }
  return data.signedUrl;
}

export async function deleteBookingDriveFiles(bookingId: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('delete-drive-files', {
    body: { bookingId },
  });

  if (error) {
    let serverMessage: string | null = null;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = (await ctx.json()) as { error?: string };
        if (errBody?.error) serverMessage = errBody.error;
      }
    } catch {
      // ignore body parsing failure
    }
    throw new Error(serverMessage ?? `ลบไฟล์ใน Google Drive ไม่สำเร็จ: ${error.message}`);
  }

  const result = data as { ok?: boolean; error?: string } | null;
  if (result && result.ok === false) {
    throw new Error(result.error ?? 'ลบไฟล์ใน Google Drive ไม่สำเร็จ');
  }
}

export async function rollbackUploadedDriveFiles(
  uploads: Array<Pick<DriveUploadResult, 'fileId' | 'rollbackToken'>>
): Promise<void> {
  const rollbackFiles = uploads.filter(
    (u): u is { fileId: string; rollbackToken: string } =>
      Boolean(u.fileId && u.rollbackToken)
  );
  if (rollbackFiles.length === 0) return;

  try {
    await supabase.functions.invoke('delete-drive-files', {
      body: { rollbackFiles },
    });
  } catch {
    // Best-effort rollback so the original booking error is surfaced clearly
  }
}

export async function sendBookingConfirmationEmail(bookingId: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('send-booking-email', {
    body: { bookingId },
  });

  if (error) return false;
  const result = data as { ok?: boolean } | null;
  return Boolean(result?.ok);
}
