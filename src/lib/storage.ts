import { supabase } from './supabase';
import type { BookingOption } from '../types/database';

const BUCKET = '3d-models';
export const MAX_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface DriveUploadMetadata {
  studentName: string;
  classroom: string;
  projectTitle: string;
}

export interface DriveUploadResult {
  fileId: string;
  fileUrl: string;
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

export function validateBookingFiles(
  option: BookingOption,
  modelFile: File | null,
  slicerImage: File | null,
  estimatedMinutes: number | null
): string | null {
  if (!modelFile) {
    return 'กรุณาอัปโหลดไฟล์โมเดล 3 มิติ';
  }

  if (modelFile.size <= 0) {
    return 'ไฟล์โมเดลที่เลือกไม่มีข้อมูล';
  }

  if (modelFile.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    return 'ขนาดไฟล์ต้องไม่เกิน 25 MB';
  }

  const ext = modelFile.name.split('.').pop()?.toLowerCase() ?? '';
  if (option === 'A') {
    if (!['stl', 'gcode'].includes(ext)) {
      return 'แบบ A รองรับเฉพาะไฟล์ .stl หรือ .gcode';
    }
    if (!slicerImage) {
      return 'แบบ A ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer ด้วย';
    }
    if (slicerImage.size <= 0) {
      return 'ภาพ Slicer ที่เลือกไม่มีข้อมูล';
    }
    if (slicerImage.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      return 'ขนาดไฟล์ภาพ Slicer ต้องไม่เกิน 25 MB';
    }
    if (!estimatedMinutes || estimatedMinutes <= 0) {
      return 'แบบ A ต้องระบุเวลาพิมพ์เป็นนาที';
    }
  } else {
    if (ext !== 'stl') {
      return 'แบบ B รองรับเฉพาะไฟล์ .stl เท่านั้น';
    }
    // notes is optional for Option B
  }

  return null;
}

export async function uploadBookingFileToDrive(
  file: File,
  kind: 'model' | 'slicer',
  metadata: DriveUploadMetadata
): Promise<DriveUploadResult> {
  if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    throw new Error('ขนาดไฟล์ต้องไม่เกิน 25 MB');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('kind', kind);
  formData.append('student_name', metadata.studentName.trim());
  formData.append('classroom', metadata.classroom.trim());
  formData.append('project_title', metadata.projectTitle.trim());

  const { data, error } = await supabase.functions.invoke('upload-to-drive', {
    body: formData,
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
    throw new Error(serverMessage ?? `อัปโหลดไฟล์ไม่สำเร็จ: ${error.message}`);
  }

  const result = data as { fileId?: string; fileUrl?: string; error?: string } | null;
  if (!result?.fileId || !result?.fileUrl) {
    throw new Error(result?.error ?? 'อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ');
  }

  return {
    fileId: result.fileId,
    fileUrl: result.fileUrl,
  };
}

export async function uploadBookingFile(
  userId: string,
  bookingId: string,
  kind: 'model' | 'slicer',
  file: File
): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'bin';
  const path = `${userId}/${bookingId}/${kind}_${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) throw new Error(`อัปโหลดไฟล์ไม่สำเร็จ: ${error.message}`);
  return path;
}

export async function getSignedModelUrl(path: string, expiresInSeconds = 300): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'ไม่สามารถสร้างลิงก์ดาวน์โหลดได้');
  }
  return data.signedUrl;
}

export async function removeBookingFiles(paths: Array<string | null | undefined>): Promise<void> {
  const validPaths = paths.filter((p): p is string => Boolean(p));
  if (validPaths.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(validPaths);
  if (error) {
    throw new Error(`ลบไฟล์ใน Storage ไม่สำเร็จ: ${error.message}`);
  }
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

export async function sendBookingConfirmationEmail(bookingId: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('send-booking-email', {
    body: { bookingId },
  });

  if (error) return false;
  const result = data as { ok?: boolean } | null;
  return Boolean(result?.ok);
}
