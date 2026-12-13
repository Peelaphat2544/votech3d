import { describe, expect, it } from 'vitest';
import {
  formatDriveFileName,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  sanitizeFileSegment,
  validateBookingFiles,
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
});
