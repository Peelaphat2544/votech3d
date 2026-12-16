import type { AcademicTerm, Booking, CsvFilterOptions, UsageLog } from '../types/database';
import { formatThaiDate, formatThaiDateTime } from './schedule';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const STATUS_LABEL_TH: Record<string, string> = {
  pending: 'รออนุมัติ',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
  completed: 'เสร็จสิ้น',
  cancelled: 'ยกเลิก',
};

export function filterBookingsForCsv(bookings: Booking[], filters: CsvFilterOptions): Booking[] {
  return bookings.filter((b) => {
    if (filters.termId && b.term_id !== filters.termId) return false;
    if (filters.printerId && String(b.printer_id ?? '') !== filters.printerId) return false;
    if (filters.statusFilter && b.status !== filters.statusFilter) return false;
    if (
      filters.studentQuery &&
      !`${b.student_name} ${b.student_email}`
        .toLowerCase()
        .includes(filters.studentQuery.toLowerCase())
    ) {
      return false;
    }
    if (filters.classQuery && !b.student_class.toLowerCase().includes(filters.classQuery.toLowerCase())) {
      return false;
    }
    if (filters.teacherQuery) {
      const target = `${b.approved_by ?? ''} ${b.assigned_teacher_email ?? ''} ${b.assigned_teacher_name ?? ''}`.toLowerCase();
      if (!target.includes(filters.teacherQuery.toLowerCase())) {
        return false;
      }
    }
    if (filters.filamentQuery) {
      const mat = `${b.filament_type ?? ''} ${b.filament_color ?? ''}`.toLowerCase();
      if (!mat.includes(filters.filamentQuery.toLowerCase())) {
        return false;
      }
    }
    return true;
  });
}

export function filterUsageLogsForCsv(logs: UsageLog[], filters: CsvFilterOptions): UsageLog[] {
  return logs.filter((log) => {
    if (filters.termId && log.term_id !== filters.termId) return false;
    if (filters.printerId && String(log.printer_id ?? '') !== filters.printerId) return false;
    if (filters.statusFilter && log.final_status !== filters.statusFilter) return false;
    if (
      filters.studentQuery &&
      !`${log.student_name} ${log.student_email}`
        .toLowerCase()
        .includes(filters.studentQuery.toLowerCase())
    ) {
      return false;
    }
    if (filters.classQuery && !log.classroom.toLowerCase().includes(filters.classQuery.toLowerCase())) {
      return false;
    }
    if (filters.teacherQuery) {
      const target = `${log.assigned_teacher_email ?? ''} ${log.assigned_teacher_name ?? ''}`.toLowerCase();
      if (!target.includes(filters.teacherQuery.toLowerCase())) {
        return false;
      }
    }
    if (filters.filamentQuery) {
      const mat = `${log.filament_type ?? ''} ${log.filament_color ?? ''}`.toLowerCase();
      if (!mat.includes(filters.filamentQuery.toLowerCase())) {
        return false;
      }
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
    'โครงการหรือรายวิชา',
    'รูปแบบการจอง',
    'การดำเนินการพิมพ์',
    'ชนิดเส้นพลาสติก',
    'สีเส้นพลาสติก',
    'ครูผู้รับผิดชอบ',
    'อีเมลครูผู้รับผิดชอบ',
    'เวลาพิมพ์เป็นนาที',
    'เวลาเผื่อเป็นนาที',
    'เครื่องพิมพ์',
    'เวลาเริ่ม',
    'เวลาสิ้นสุด',
    'สถานะ',
    'ผู้อนุมัติ',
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
    b.project_name ?? '',
    b.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์',
    b.option === 'B' && b.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง',
    b.filament_type ?? '',
    b.filament_color ?? '',
    b.assigned_teacher_name ?? '',
    b.assigned_teacher_email ?? '',
    b.estimated_minutes ?? '',
    b.buffer_minutes ?? '',
    b.printer_id ? `เครื่องที่ ${b.printer_id}` : '',
    formatThaiDateTime(b.start_time),
    formatThaiDateTime(b.end_time),
    STATUS_LABEL_TH[b.status] ?? b.status,
    b.approved_by ?? '',
    b.reject_reason ?? '',
    formatThaiDateTime(b.created_at),
    formatThaiDateTime(b.completed_at),
  ]);

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM (\uFEFF) for Thai Excel compatibility
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildUsageLogsThaiCsvContent(logs: UsageLog[], terms: AcademicTerm[]): string {
  const termMap = new Map(terms.map((t) => [t.id, t.name]));
  const headers = [
    'รหัสสถิติ',
    'รหัสคิวอ้างอิง',
    'ภาคเรียน',
    'ชื่อนักเรียน',
    'อีเมลนักเรียน',
    'ชั้น/ห้อง',
    'ชื่อชิ้นงาน',
    'โครงการหรือรายวิชา',
    'โหมดการจอง',
    'การดำเนินการพิมพ์',
    'ชนิดเส้นพลาสติก',
    'สีเส้นพลาสติก',
    'ครูผู้รับผิดชอบ',
    'อีเมลครูผู้รับผิดชอบ',
    'เครื่องพิมพ์',
    'เวลาพิมพ์เป็นนาที',
    'สถานะล่าสุด',
    'วันที่เสร็จสิ้น',
    'วันที่บันทึก',
  ];

  const rows = logs.map((log) => [
    log.id,
    log.booking_id ?? '',
    log.term_id ? (log.term_name ?? termMap.get(log.term_id) ?? log.term_id) : 'ไม่ระบุภาคเรียน',
    log.student_name,
    log.student_email,
    log.classroom,
    log.project_title,
    log.project_name ?? '',
    log.booking_mode,
    log.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง',
    log.filament_type ?? '',
    log.filament_color ?? '',
    log.assigned_teacher_name ?? '',
    log.assigned_teacher_email ?? '',
    log.printer_id ? `เครื่องที่ ${log.printer_id}` : '',
    log.estimated_minutes ?? '',
    STATUS_LABEL_TH[log.final_status] ?? log.final_status,
    log.completed_at ? formatThaiDateTime(log.completed_at) : '',
    formatThaiDate(log.created_at),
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
