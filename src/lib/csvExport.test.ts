import { describe, expect, it } from 'vitest';
import {
  buildThaiCsvContent,
  buildUsageLogsThaiCsvContent,
  filterUsageLogsForCsv,
} from './csvExport';
import type { AcademicTerm, Booking, UsageLog } from '../types/database';

const TERMS: AcademicTerm[] = [
  {
    id: 'term-1',
    name: 'ภาคเรียนที่ 2/2569',
    start_date: '2026-11-01',
    end_date: '2027-03-31',
    is_active: true,
    created_at: '2026-11-01T00:00:00Z',
  },
];

const SAMPLE_LOGS: UsageLog[] = [
  {
    id: 'log-1',
    term_id: 'term-1',
    term_name: 'ภาคเรียนที่ 2/2569',
    booking_id: 'b-1',
    student_email: '65101@psuwit.ac.th',
    student_name: 'นายสมชาย ใจดี',
    classroom: 'ม.5/1',
    project_title: 'เคสเซ็นเซอร์',
    project_id: 'proj-1',
    project_name: 'ชิ้นงานในรายวิชาออกแบบและวิทยาการคำนวณ',
    booking_mode: 'ทราบเวลาพิมพ์',
    print_mode: 'self',
    filament_type: 'PLA',
    filament_color: 'ดำ',
    assigned_teacher_email: 'teacher.a@psuwit.ac.th',
    assigned_teacher_name: 'ครูเอ',
    printer_id: 1,
    estimated_minutes: 90,
    final_status: 'completed',
    completed_at: '2026-12-15T10:00:00Z',
    created_at: '2026-12-14T02:00:00Z',
    updated_at: '2026-12-15T10:00:00Z',
  },
  {
    id: 'log-2',
    term_id: 'term-1',
    term_name: 'ภาคเรียนที่ 2/2569',
    booking_id: 'b-2',
    student_email: '65102@psuwit.ac.th',
    student_name: 'นางสาวสมหญิง รักเรียน',
    classroom: 'ม.6/2',
    project_title: 'ตัวยึดแขนหุ่นยนต์',
    project_id: null,
    project_name: null,
    booking_mode: 'ประเมินเวลาพิมพ์',
    print_mode: 'teacher',
    filament_type: 'PETG',
    filament_color: 'ขาว',
    assigned_teacher_email: 'teacher.b@psuwit.ac.th',
    assigned_teacher_name: 'ครูบี',
    printer_id: 3,
    estimated_minutes: 180,
    final_status: 'rejected',
    completed_at: null,
    created_at: '2026-12-14T03:00:00Z',
    updated_at: '2026-12-14T04:00:00Z',
  },
];

describe('csvExport permanent usage_logs & formal mode labels', () => {
  it('filters usage logs by teacher, filament, classroom, printer, and final status', () => {
    expect(filterUsageLogsForCsv(SAMPLE_LOGS, { teacherQuery: 'teacher.a' })).toHaveLength(1);
    expect(filterUsageLogsForCsv(SAMPLE_LOGS, { filamentQuery: 'PETG' })[0].id).toBe('log-2');
    expect(filterUsageLogsForCsv(SAMPLE_LOGS, { classQuery: 'ม.5/1', statusFilter: 'completed' })).toHaveLength(1);
    expect(filterUsageLogsForCsv(SAMPLE_LOGS, { printerId: '3' })[0].booking_id).toBe('b-2');
  });

  it('builds UTF-8 BOM CSV for permanent usage_logs with formal Thai headers', () => {
    const csv = buildUsageLogsThaiCsvContent(SAMPLE_LOGS, TERMS);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('โครงการหรือรายวิชา');
    expect(csv).toContain('ชิ้นงานในรายวิชาออกแบบและวิทยาการคำนวณ');
    expect(csv).toContain('โหมดการจอง');
    expect(csv).toContain('ชนิดเส้นพลาสติก');
    expect(csv).toContain('ทราบเวลาพิมพ์');
    expect(csv).toContain('ประเมินเวลาพิมพ์');
    expect(csv).toContain('teacher.a@psuwit.ac.th');
    expect(csv).toContain('เสร็จสิ้น');
  });

  it('exports bookings CSV using formal mode labels without แบบ A / แบบ B', () => {
    const sampleBooking: Booking = {
      id: 'b-1',
      user_id: 'u-1',
      student_email: '65101@psuwit.ac.th',
      student_name: 'นายสมชาย ใจดี',
      student_class: 'ม.5/1',
      project_title: 'เคสเซ็นเซอร์',
      project_id: 'proj-1',
      project_name: 'ชิ้นงานในรายวิชาออกแบบและวิทยาการคำนวณ',
      term_id: 'term-1',
      requested_date: '2026-12-16',
      requested_start_time: '09:00',
      requested_end_time: '10:30',
      option: 'A',
      print_mode: 'self',
      estimated_minutes: 90,
      assigned_teacher_email: 'teacher.a@psuwit.ac.th',
      assigned_teacher_name: 'ครูเอ',
      filament_type: 'PLA',
      filament_color: 'ดำ',
      estimated_print_date: null,
      estimated_pickup_date: null,
      estimate_sent_at: null,
      hidden_by_student: false,
      notes: null,
      file_path: null,
      slicer_image_path: null,
      drive_file_id: null,
      drive_file_url: null,
      slicer_drive_file_id: null,
      slicer_drive_url: null,
      drive_files: [],
      files_deleted_at: null,
      printer_id: 1,
      start_time: '2026-12-16T02:00:00Z',
      end_time: '2026-12-16T03:30:00Z',
      buffer_minutes: 15,
      status: 'completed',
      pickup_code: 'ABC123',
      reject_reason: null,
      rejected_at: null,
      approved_by: 'teacher.a@psuwit.ac.th',
      completed_at: '2026-12-16T04:00:00Z',
      created_at: '2026-12-15T02:00:00Z',
    };

    const csv = buildThaiCsvContent([sampleBooking], TERMS);
    expect(csv).toContain('ทราบเวลาพิมพ์');
    expect(csv).not.toContain('แบบ A');
  });
});
