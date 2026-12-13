import type { AcademicTerm, Booking, CsvFilterOptions } from '../types/database';
import { formatThaiDateTime } from './schedule';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function filterBookingsForCsv(bookings: Booking[], filters: CsvFilterOptions): Booking[] {
  return bookings.filter((b) => {
    if (filters.termId && b.term_id !== filters.termId) return false;
    if (filters.printerId && String(b.printer_id ?? '') !== filters.printerId) return false;
    if (
      filters.studentQuery &&
      !`${b.student_name} ${b.student_email}`.toLowerCase().includes(filters.studentQuery.toLowerCase())
    ) {
      return false;
    }
    if (filters.classQuery && !b.student_class.toLowerCase().includes(filters.classQuery.toLowerCase())) {
      return false;
    }
    if (
      filters.teacherQuery &&
      !(b.approved_by ?? '').toLowerCase().includes(filters.teacherQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });
}

export function buildThaiCsvContent(bookings: Booking[], terms: AcademicTerm[]): string {
  const termMap = new Map(terms.map((t) => [t.id, t.name]));
  const headers = [
    'รหัสคิว',
    'ภาคเรียน',
    'ชื่อผู้จอง',
    'อีเมล',
    'ชั้น/ห้อง',
    'ชื่องาน',
    'รูปแบบ',
    'การดำเนินการพิมพ์',
    'เวลาพิมพ์เป็นนาที',
    'เวลาเผื่อเป็นนาที',
    'เครื่องพิมพ์',
    'เวลาเริ่ม',
    'เวลาสิ้นสุด',
    'สถานะ',
    'ผู้อนุมัติ/ผู้ดูแล',
    'เหตุผลที่ปฏิเสธ',
    'วันที่สร้าง',
    'วันที่เสร็จสิ้น',
  ];

  const rows = bookings.map((b) => [
    b.id,
    b.term_id ? (termMap.get(b.term_id) ?? b.term_id) : 'ไม่ระบุภาคเรียน',
    b.student_name,
    b.student_email,
    b.student_class,
    b.project_title,
    `แบบ ${b.option}`,
    b.option === 'B' && b.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง',
    b.estimated_minutes ?? '',
    b.buffer_minutes ?? '',
    b.printer_id ? `เครื่องที่ ${b.printer_id}` : '',
    formatThaiDateTime(b.start_time),
    formatThaiDateTime(b.end_time),
    b.status,
    b.approved_by ?? '',
    b.reject_reason ?? '',
    formatThaiDateTime(b.created_at),
    formatThaiDateTime(b.completed_at),
  ]);

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM (\uFEFF) for Thai Excel compatibility
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsvFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
