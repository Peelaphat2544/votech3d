import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';
import type {
  Booking,
  BookingOption,
  DriveFileItem,
  DriveFileKind,
} from '../types/database';

const LEGACY_BUCKET = '3d-models';
export const MAX_UPLOAD_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per file (Google Drive Resumable Upload)
export const MAX_FILES_PER_BOOKING = 10;
export const ALLOWED_SLICER_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp'] as const;
export const UPLOAD_TIMEOUT_MS = 180_000; // 180 seconds per large file upload on mobile networks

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
  option: BookingOption;
  fileIndex?: number;
}

export interface DriveUploadResult {
  fileId: string;
  fileUrl: string;
  fileName: string;
  sizeBytes: number;
  kind: DriveFileKind;
  mimeType?: string;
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

export interface SendEstimateEmailPayload {
  bookingId: string;
  estimatedMinutes: number;
  printDate: string;
  pickupDate: string;
  note?: string;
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

/**
 * Formats Google Drive file names strictly as {student_name}_{classroom}_{project_title}_{index}.{ext}
 * while converting classroom slashes (e.g. m5/1) into hyphens.
 */
export function formatDriveFileName(
  studentName: string,
  classroom: string,
  projectTitle: string,
  ext: string,
  fileIndex = 1
): string {
  const safeStudent = sanitizeFileSegment(studentName, 'student');
  const safeClass = sanitizeFileSegment(classroom, 'class');
  const safeProject = sanitizeFileSegment(projectTitle, 'model');
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const safeIndex = Number.isFinite(fileIndex) && fileIndex >= 1 ? Math.floor(fileIndex) : 1;
  return `${safeStudent}_${safeClass}_${safeProject}_${safeIndex}.${safeExt}`;
}

export function getBookingDriveFiles(
  booking: Pick<
    Booking,
    'drive_files' | 'drive_file_url' | 'drive_file_id' | 'slicer_drive_url' | 'slicer_drive_file_id'
  >
): DriveFileItem[] {
  const files: DriveFileItem[] = [];
  const seenUrls = new Set<string>();

  if (Array.isArray(booking.drive_files)) {
    for (const item of booking.drive_files) {
      if (!item || typeof item !== 'object') continue;
      const fileUrl = typeof item.fileUrl === 'string' ? item.fileUrl.trim() : '';
      const fileId = typeof item.fileId === 'string' ? item.fileId.trim() : '';
      if (!fileUrl) continue;
      if (seenUrls.has(fileUrl)) continue;
      seenUrls.add(fileUrl);
      files.push({
        fileId,
        fileUrl,
        fileName:
          typeof item.fileName === 'string' && item.fileName.trim()
            ? item.fileName.trim()
            : item.kind === 'slicer'
              ? 'ภาพ Slicer'
              : `ไฟล์ชิ้นงาน ${files.length + 1}`,
        sizeBytes: typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) ? item.sizeBytes : 0,
        kind: item.kind === 'slicer' ? 'slicer' : 'model',
        mimeType: typeof item.mimeType === 'string' ? item.mimeType : undefined,
      });
    }
  }

  if (booking.slicer_drive_url && !seenUrls.has(booking.slicer_drive_url)) {
    seenUrls.add(booking.slicer_drive_url);
    files.push({
      fileId: booking.slicer_drive_file_id ?? '',
      fileUrl: booking.slicer_drive_url,
      fileName: 'ภาพหน้าจอ Slicer',
      sizeBytes: 0,
      kind: 'slicer',
    });
  }

  if (booking.drive_file_url && !seenUrls.has(booking.drive_file_url)) {
    seenUrls.add(booking.drive_file_url);
    files.push({
      fileId: booking.drive_file_id ?? '',
      fileUrl: booking.drive_file_url,
      fileName: 'ไฟล์โมเดล 3 มิติ',
      sizeBytes: 0,
      kind: 'model',
    });
  }

  return files;
}

export function validateSingleBookingFile(
  kind: DriveFileKind,
  option: BookingOption,
  file: File
): string | null {
  if (file.size <= 0) {
    return kind === 'slicer' ? 'ภาพ Slicer ที่เลือกไม่มีข้อมูล' : 'ไฟล์โมเดลที่เลือกไม่มีข้อมูล';
  }

  if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    return kind === 'slicer'
      ? 'ขนาดไฟล์ภาพ Slicer ต้องไม่เกิน 50 MB'
      : 'ขนาดไฟล์ต้องไม่เกิน 50 MB';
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
      return 'โหมดทราบเวลาพิมพ์รองรับเฉพาะไฟล์ .stl หรือ .gcode';
    }
  } else if (ext !== 'stl') {
    return 'โหมดประเมินเวลาพิมพ์รองรับเฉพาะไฟล์ .stl เท่านั้น';
  }

  return null;
}

export function validateBookingFiles(
  option: BookingOption,
  modelInput: File | File[] | null,
  slicerImage: File | null,
  estimatedMinutes: number | null
): string | null {
  const modelFiles = Array.isArray(modelInput)
    ? modelInput
    : modelInput
      ? [modelInput]
      : [];

  const totalFiles = modelFiles.length + (slicerImage ? 1 : 0);
  if (totalFiles > MAX_FILES_PER_BOOKING) {
    return `สามารถแนบไฟล์ได้สูงสุด ${MAX_FILES_PER_BOOKING} ไฟล์ต่อคำขอ`;
  }

  for (const modelFile of modelFiles) {
    const modelError = validateSingleBookingFile('model', option, modelFile);
    if (modelError) {
      return modelError;
    }
  }

  if (option === 'A') {
    if (!slicerImage) {
      return 'โหมดทราบเวลาพิมพ์ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer ด้วย';
    }
    const slicerError = validateSingleBookingFile('slicer', option, slicerImage);
    if (slicerError) {
      return slicerError;
    }
    if (!estimatedMinutes || estimatedMinutes <= 0) {
      return 'โหมดทราบเวลาพิมพ์ต้องระบุเวลาพิมพ์เป็นนาที';
    }
    return null;
  }

  if (modelFiles.length === 0) {
    return 'โหมดประเมินเวลาพิมพ์ต้องอัปโหลดไฟล์ .stl อย่างน้อย 1 ไฟล์';
  }

  return null;
}

function parseJsonSafe<T>(rawText: string): T | null {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as T;
  } catch {
    return null;
  }
}

export class SessionExpiredError extends Error {
  constructor(message = 'เซสชันการเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่') {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

class XhrNetworkUploadError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'XhrNetworkUploadError';
    this.status = status;
  }
}

export async function getFreshUploadAccessToken(): Promise<string> {
  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw new SessionExpiredError('เซสชันการเข้าสู่ระบบไม่สมบูรณ์ กรุณาเข้าสู่ระบบใหม่');
  }

  let session = sessionData.session;
  const nowSec = Math.floor(Date.now() / 1000);
  if (!session?.access_token || (session.expires_at && session.expires_at - nowSec < 60)) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed.session?.access_token) {
      session = refreshed.session;
    }
  }

  let token = session?.access_token?.trim();
  if (!token) {
    throw new SessionExpiredError();
  }

  // Verify the session is still alive on Supabase Auth before initializing Google Drive upload.
  const { data: userCheck, error: userCheckErr } = await supabase.auth.getUser(token);
  if (!userCheckErr && userCheck?.user) {
    return token;
  }

  const { data: retryRefresh } = await supabase.auth.refreshSession();
  token = retryRefresh.session?.access_token?.trim();
  if (token) {
    const { data: retryUser, error: retryErr } = await supabase.auth.getUser(token);
    if (!retryErr && retryUser?.user) {
      return token;
    }
  }

  throw new SessionExpiredError();
}

function inferMimeType(file: File): string {
  if (file.type && file.type.trim()) return file.type.trim();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  return 'application/octet-stream';
}

async function callInitDriveUploadEndpoint(
  payload: Record<string, unknown>,
  accessToken: string,
  signal?: AbortSignal
): Promise<{
  uploadUrl?: string;
  fileName?: string;
  mimeType?: string;
  fileId?: string;
  fileUrl?: string;
  rollbackToken?: string;
}> {
  const endpoint = `${SUPABASE_URL}/functions/v1/init-drive-upload`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('ยกเลิกการอัปโหลดไฟล์แล้ว');
    }
    throw new Error('ไม่สามารถเชื่อมต่อระบบเตรียมอัปโหลด Google Drive ได้ กรุณาลองใหม่อีกครั้ง');
  }

  const rawText = await res.text();
  const parsed = parseJsonSafe<{
    uploadUrl?: string;
    fileName?: string;
    mimeType?: string;
    fileId?: string;
    fileUrl?: string;
    rollbackToken?: string;
    error?: string;
  }>(rawText);

  if (!res.ok) {
    if (parsed?.error) {
      throw new Error(`อัปโหลดไม่สำเร็จ HTTP ${res.status}: ${parsed.error}`);
    }
    if (res.status === 401) {
      throw new SessionExpiredError();
    }
    if (res.status === 413) {
      throw new Error('อัปโหลดไม่สำเร็จ HTTP 413: ขนาดไฟล์ต้องไม่เกิน 50 MB');
    }
    const rawSnippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
    throw new Error(
      rawSnippet
        ? `อัปโหลดไม่สำเร็จ HTTP ${res.status}: ${rawSnippet}`
        : `อัปโหลดไม่สำเร็จ รหัส HTTP ${res.status}`
    );
  }

  return parsed ?? {};
}

function executeResumablePutXhr(
  uploadUrl: string,
  fileBlob: Blob,
  mimeType: string,
  options?: DriveUploadOptions
): Promise<{ driveFileId: string }> {
  return new Promise<{ driveFileId: string }>((resolve, reject) => {
    if (options?.signal?.aborted) {
      reject(new Error('ยกเลิกการอัปโหลดไฟล์แล้ว'));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;
    let lastKnownTotal = Math.max(1, fileBlob.size);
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

    const succeed = (driveFileId: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ driveFileId });
    };

    const handleAbortSignal = () => {
      xhr.abort();
    };

    if (options?.signal) {
      options.signal.addEventListener('abort', handleAbortSignal, { once: true });
    }

    xhr.open('PUT', uploadUrl, true);
    xhr.timeout = options?.timeoutMs ?? UPLOAD_TIMEOUT_MS;
    xhr.responseType = 'text';
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');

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
      const parsed = parseJsonSafe<{ id?: string; error?: { message?: string } | string }>(rawText);

      if (xhr.status < 200 || xhr.status >= 300) {
        const googleErr =
          typeof parsed?.error === 'object' ? parsed.error?.message : parsed?.error;
        if (googleErr) {
          fail(new Error(`อัปโหลดไปยัง Google Drive ไม่สำเร็จ HTTP ${xhr.status}: ${googleErr}`));
          return;
        }
        fail(new Error(`อัปโหลดไปยัง Google Drive ไม่สำเร็จ รหัส HTTP ${xhr.status}`));
        return;
      }

      const driveFileId = parsed?.id?.trim();
      if (!driveFileId) {
        fail(new Error('อัปโหลดไม่สำเร็จ: ไม่ได้รับรหัสไฟล์จาก Google Drive'));
        return;
      }

      succeed(driveFileId);
    };

    xhr.onerror = () => {
      fail(
        new XhrNetworkUploadError(
          `อัปโหลดไม่สำเร็จ: ไม่สามารถส่งไฟล์ไปยัง Google Drive ได้ สถานะ ${xhr.status} กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่`,
          xhr.status
        )
      );
    };

    xhr.ontimeout = () => {
      fail(new Error('อัปโหลดไม่สำเร็จ: หมดเวลาการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง'));
    };

    xhr.onabort = () => {
      fail(new Error('ยกเลิกการอัปโหลดไฟล์แล้ว'));
    };

    try {
      xhr.send(fileBlob);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      fail(
        new Error(
          detail
            ? `อัปโหลดไม่สำเร็จ: ไม่สามารถเริ่มส่งไฟล์ได้ ${detail}`
            : 'อัปโหลดไม่สำเร็จ: ไม่สามารถเริ่มส่งไฟล์ได้ กรุณาลองใหม่อีกครั้ง'
        )
      );
    }
  });
}

/**
 * Uploads a single file (up to 50 MB) directly to Google Drive via Resumable Upload:
 * 1. Request pre-authenticated resumable session URL from `init-drive-upload` Edge Function
 * 2. Stream bytes directly from browser to Google Drive with `XMLHttpRequest` progress
 * 3. Finalize file sharing permissions & sign rollback token
 */
export async function uploadBookingFileToDrive(
  file: File,
  kind: DriveFileKind,
  metadata: DriveUploadMetadata,
  options?: DriveUploadOptions
): Promise<DriveUploadResult> {
  if (file.size <= 0) {
    throw new Error(kind === 'slicer' ? 'ภาพ Slicer ที่เลือกไม่มีข้อมูล' : 'ไฟล์โมเดลที่เลือกไม่มีข้อมูล');
  }
  if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    throw new Error('ขนาดไฟล์ต้องไม่เกิน 50 MB');
  }

  const accessToken = options?.accessToken?.trim() || (await getFreshUploadAccessToken());
  const requestedMime = inferMimeType(file);
  const fileIndex = metadata.fileIndex ?? 1;

  const initData = await callInitDriveUploadEndpoint(
    {
      action: 'init',
      kind,
      option: metadata.option,
      studentName: metadata.studentName.trim(),
      classroom: metadata.classroom.trim(),
      projectTitle: metadata.projectTitle.trim(),
      originalFileName: file.name,
      mimeType: requestedMime,
      sizeBytes: file.size,
      fileIndex,
    },
    accessToken,
    options?.signal
  );

  const uploadUrl = initData.uploadUrl?.trim();
  const resolvedMime = initData.mimeType?.trim() || requestedMime;
  const resolvedFileName =
    initData.fileName?.trim() ||
    formatDriveFileName(
      metadata.studentName,
      metadata.classroom,
      metadata.projectTitle,
      file.name.split('.').pop() ?? 'bin',
      fileIndex
    );

  if (!uploadUrl) {
    throw new Error('อัปโหลดไม่สำเร็จ: ไม่ได้รับลิงก์ Resumable Upload จาก Google Drive');
  }

  let driveFileId: string;
  try {
    const putResult = await executeResumablePutXhr(uploadUrl, file, resolvedMime, options);
    driveFileId = putResult.driveFileId;
  } catch (err) {
    // Android Chromium/WebView often aborts direct File XHR streams from content:// URIs with status 0.
    // Retry once by reading the file into an in-memory Blob (safe up to 50 MB) against a fresh session URL.
    if (
      err instanceof XhrNetworkUploadError &&
      err.status === 0 &&
      !options?.signal?.aborted &&
      typeof file.arrayBuffer === 'function'
    ) {
      let safeBlob: Blob;
      try {
        const buffer = await file.arrayBuffer();
        safeBlob = new Blob([buffer], { type: resolvedMime });
      } catch (readErr) {
        const reason = readErr instanceof Error ? readErr.name : '';
        throw new Error(
          reason
            ? `อัปโหลดไม่สำเร็จ: ไม่สามารถอ่านไฟล์จากอุปกรณ์ได้ ${reason} กรุณาเลือกไฟล์ใหม่อีกครั้ง`
            : 'อัปโหลดไม่สำเร็จ: ไม่สามารถอ่านไฟล์จากอุปกรณ์ได้ กรุณาเลือกไฟล์ใหม่อีกครั้ง'
        );
      }

      const retryInit = await callInitDriveUploadEndpoint(
        {
          action: 'init',
          kind,
          option: metadata.option,
          studentName: metadata.studentName.trim(),
          classroom: metadata.classroom.trim(),
          projectTitle: metadata.projectTitle.trim(),
          originalFileName: file.name,
          mimeType: resolvedMime,
          sizeBytes: safeBlob.size,
          fileIndex,
        },
        accessToken,
        options?.signal
      );

      if (!retryInit.uploadUrl) {
        throw new Error('อัปโหลดไม่สำเร็จ: ไม่ได้รับลิงก์ Resumable Upload จาก Google Drive');
      }

      const retryPut = await executeResumablePutXhr(
        retryInit.uploadUrl,
        safeBlob,
        retryInit.mimeType?.trim() || resolvedMime,
        options
      );
      driveFileId = retryPut.driveFileId;
    } else {
      throw err;
    }
  }

  const finalData = await callInitDriveUploadEndpoint(
    {
      action: 'finalize',
      fileId: driveFileId,
    },
    accessToken,
    options?.signal
  );

  return {
    fileId: finalData.fileId?.trim() || driveFileId,
    fileUrl: finalData.fileUrl?.trim() || `https://drive.google.com/file/d/${driveFileId}/view`,
    fileName: resolvedFileName,
    sizeBytes: file.size,
    kind,
    mimeType: resolvedMime,
    rollbackToken: finalData.rollbackToken,
  };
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

export async function sendEstimateNotificationEmail(
  payload: SendEstimateEmailPayload
): Promise<{ to?: string; estimateSentAt?: string }> {
  const { data, error } = await supabase.functions.invoke('send-estimate-email', {
    body: payload,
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
    throw new Error(serverMessage ?? `ส่งอีเมลแจ้งผลประเมินเวลาไม่สำเร็จ: ${error.message}`);
  }

  const result = data as {
    ok?: boolean;
    error?: string;
    to?: string;
    estimateSentAt?: string;
  } | null;

  if (!result?.ok) {
    throw new Error(result?.error ?? 'ส่งอีเมลแจ้งผลประเมินเวลาไม่สำเร็จ');
  }

  return {
    to: result.to,
    estimateSentAt: result.estimateSentAt,
  };
}
