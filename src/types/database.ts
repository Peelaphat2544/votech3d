export type UserRole = 'owner' | 'admin' | 'student';
export type PrinterStatus = 'available' | 'printing' | 'maintenance';
export type BookingOption = 'A' | 'B';
export type PrintMode = 'self' | 'teacher';
export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'completed';
export type UsageLogFinalStatus = 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';
export type DriveFileKind = 'model' | 'slicer';

export const FILAMENT_TYPE_OPTIONS = [
  'PLA',
  'PETG',
  'TPU / TPE',
  'ABS',
  'ASA',
  'Nylon / PC / PP / PEEK',
] as const;

export type FilamentType = (typeof FILAMENT_TYPE_OPTIONS)[number];

export const FILAMENT_COLOR_OPTIONS = [
  'ดำ',
  'ขาว',
  'เทา',
  'น้ำเงิน',
  'ฟ้า',
  'แดง',
  'ส้ม',
  'เหลือง',
  'เขียว',
  'ม่วง',
  'ชมพู',
  'น้ำตาล',
  'ทอง',
  'เงิน',
  'โปร่งใส',
] as const;

export interface DriveFileItem {
  fileId: string;
  fileUrl: string;
  fileName: string;
  sizeBytes: number;
  kind: DriveFileKind;
  mimeType?: string;
}

export interface TeacherOption {
  email: string;
  full_name: string | null;
  role: 'owner' | 'admin';
}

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

export interface BookingProject {
  id: string;
  name: string;
  advisor_email: string | null;
  advisor_name: string | null;
  is_active: boolean;
  created_at: string;
}

export interface PrinterConnectionInfo {
  lan_ip?: string;
  camera_url?: string;
  serial_masked?: string;
}

export interface Printer {
  id: number;
  name: string;
  display_name?: string | null;
  order_index?: number;
  model?: string | null;
  connection_info?: PrinterConnectionInfo | null;
  enabled?: boolean;
  created_at?: string;
  tier_label: string;
  min_minutes: number;
  max_minutes: number | null;
  status: PrinterStatus;
  print_progress?: number | null;
  remaining_minutes?: number | null;
  nozzle_temp?: number | null;
  bed_temp?: number | null;
  current_gcode_file?: string | null;
  bambu_state?: string | null;
  last_telemetry_at?: string | null;
  updated_at: string;
}

export interface Booking {
  id: string;
  user_id: string;
  student_email: string;
  student_name: string;
  student_class: string;
  project_title: string;
  project_id: string | null;
  project_name: string | null;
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
  drive_files: DriveFileItem[] | null;
  files_deleted_at: string | null;
  assigned_teacher_email: string | null;
  assigned_teacher_name: string | null;
  filament_type: string | null;
  filament_color: string | null;
  estimated_print_date: string | null;
  estimated_pickup_date: string | null;
  estimate_sent_at: string | null;
  hidden_by_student: boolean;
  printer_id: number | null;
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
  option: BookingOption | null;
  print_mode: PrintMode;
  filament_type: string | null;
  assigned_teacher_name: string | null;
  student_name: string;
  student_class: string;
  project_title: string;
  project_name: string | null;
  printer_id: number | null;
  start_time: string | null;
  end_time: string | null;
  estimated_minutes: number | null;
  status: BookingStatus;
  rejected_at: string | null;
  created_at: string;
}

export interface UsageLog {
  id: string;
  term_id: string | null;
  term_name: string | null;
  booking_id: string | null;
  student_email: string;
  student_name: string;
  classroom: string;
  project_title: string;
  project_id: string | null;
  project_name: string | null;
  booking_mode: 'ทราบเวลาพิมพ์' | 'ประเมินเวลาพิมพ์';
  print_mode: PrintMode;
  filament_type: string | null;
  filament_color: string | null;
  assigned_teacher_email: string | null;
  assigned_teacher_name: string | null;
  printer_id: number | null;
  estimated_minutes: number | null;
  final_status: UsageLogFinalStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CsvFilterOptions {
  termId?: string;
  studentQuery?: string;
  classQuery?: string;
  printerId?: string;
  teacherQuery?: string;
  filamentQuery?: string;
  statusFilter?: string;
}
