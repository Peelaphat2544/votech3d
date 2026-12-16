import type { PrinterStatus } from '../types/database';

export const MIN_PRINTERS = 1;
export const MAX_PRINTERS = 20;

export type GridLayoutMode = '2x2' | '3x3' | '4x5' | 'auto' | 'focus';

export interface GridModeOption {
  id: GridLayoutMode;
  label: string;
  description: string;
}

export const GRID_LAYOUT_MODES: readonly GridModeOption[] = [
  { id: '2x2', label: '2×2', description: 'ตาราง 2 คอลัมน์' },
  { id: '3x3', label: '3×3', description: 'ตาราง 3 คอลัมน์' },
  { id: '4x5', label: '4×5', description: 'ตาราง 4 คอลัมน์ สูงสุด 20 เครื่อง' },
  { id: 'auto', label: 'Auto-fit', description: 'จัดขนาดอัตโนมัติตามหน้าจอ' },
  { id: 'focus', label: 'Focus', description: 'โฟกัสเครื่องพิมพ์ที่เลือก 1 เครื่อง' },
] as const;

export type EditorVisualStatus = 'idle' | 'printing' | 'paused' | 'error' | 'offline';

export interface StatusMeta {
  key: EditorVisualStatus;
  label: string;
  colorVar: string;
  badgeClass: string;
}

export const EDITOR_STATUS_META: Record<EditorVisualStatus, StatusMeta> = {
  idle: {
    key: 'idle',
    label: 'ว่าง',
    colorVar: 'var(--ue-status-idle)',
    badgeClass: 'ue-status-idle',
  },
  printing: {
    key: 'printing',
    label: 'กำลังพิมพ์',
    colorVar: 'var(--ue-status-printing)',
    badgeClass: 'ue-status-printing',
  },
  paused: {
    key: 'paused',
    label: 'หยุดชั่วคราว',
    colorVar: 'var(--ue-status-paused)',
    badgeClass: 'ue-status-paused',
  },
  error: {
    key: 'error',
    label: 'ขัดข้อง',
    colorVar: 'var(--ue-status-error)',
    badgeClass: 'ue-status-error',
  },
  offline: {
    key: 'offline',
    label: 'ขาดการเชื่อมต่อ',
    colorVar: 'var(--ue-status-offline)',
    badgeClass: 'ue-status-offline',
  },
};

export function resolveEditorPrinterStatus(printer: {
  status: PrinterStatus;
  enabled?: boolean;
  bambu_state?: string | null;
}): EditorVisualStatus {
  if (printer.enabled === false) return 'offline';
  const bambu = (printer.bambu_state ?? '').toUpperCase();
  if (bambu === 'OFFLINE') return 'offline';
  if (bambu === 'FAILED') return 'error';
  if (bambu === 'PAUSE') return 'paused';
  if (printer.status === 'maintenance') return 'error';
  if (printer.status === 'printing' || bambu === 'RUNNING' || bambu === 'PREPARE') {
    return 'printing';
  }
  return 'idle';
}

export function canAddPrinter(currentCount: number): { allowed: boolean; reason?: string } {
  if (currentCount >= MAX_PRINTERS) {
    return {
      allowed: false,
      reason: `ครบจำนวนสูงสุด ${MAX_PRINTERS} เครื่องแล้ว`,
    };
  }
  return { allowed: true };
}

export function canDeletePrinter(
  currentCount: number,
  printer: { status: PrinterStatus; bambu_state?: string | null }
): { allowed: boolean; reason?: string } {
  if (currentCount <= MIN_PRINTERS) {
    return {
      allowed: false,
      reason: `ต้องมีเครื่องพิมพ์ในระบบอย่างน้อย ${MIN_PRINTERS} เครื่อง`,
    };
  }
  if (
    printer.status === 'printing' ||
    (printer.bambu_state ?? '').toUpperCase() === 'RUNNING'
  ) {
    return {
      allowed: false,
      reason: 'ไม่สามารถลบเครื่องพิมพ์ที่กำลังพิมพ์งานอยู่ได้',
    };
  }
  return { allowed: true };
}
