export type UserRole = 'owner' | 'admin' | 'student';
export type PrinterStatus = 'available' | 'printing' | 'maintenance';
export type BookingOption = 'A' | 'B';
export type PrintMode = 'self' | 'teacher';
export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface UserRoleRecord {
  email: string;
  user_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
}

export interface AcademicTerm {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface Printer {
  id: 1 | 2 | 3 | 4;
  name: string;
  tier_label: string;
  min_minutes: number;
  max_minutes: number | null;
  status: PrinterStatus;
  updated_at: string;
}

export interface Booking {
  id: string;
  user_id: string;
  student_email: string;
  student_name: string;
  student_class: string;
  project_title: string;
  term_id: string | null;
  requested_date: string | null;
  requested_start_time: string | null;
  requested_end_time: string | null;
  option: BookingOption;
  print_mode: PrintMode;
  estimated_minutes: number | null;
  notes: string | null;
  file_path: string | null;
  slicer_image_path: string | null;
  drive_file_id: string | null;
  drive_file_url: string | null;
  slicer_drive_file_id: string | null;
  slicer_drive_url: string | null;
  files_deleted_at: string | null;
  printer_id: 1 | 2 | 3 | 4 | null;
  start_time: string | null;
  end_time: string | null;
  buffer_minutes: number | null;
  status: BookingStatus;
  pickup_code: string | null;
  reject_reason: string | null;
  rejected_at: string | null;
  approved_by: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface PublicQueueItem {
  booking_id: string;
  term_id: string | null;
  requested_date: string | null;
  requested_start_time: string | null;
  requested_end_time: string | null;
  print_mode: PrintMode;
  student_name: string;
  student_class: string;
  project_title: string;
  printer_id: 1 | 2 | 3 | 4 | null;
  start_time: string | null;
  end_time: string | null;
  estimated_minutes: number | null;
  status: BookingStatus;
  rejected_at: string | null;
  created_at: string;
}

export interface CsvFilterOptions {
  termId?: string;
  studentQuery?: string;
  classQuery?: string;
  printerId?: string;
  teacherQuery?: string;
}
