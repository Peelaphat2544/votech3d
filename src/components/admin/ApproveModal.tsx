import { useState, type FormEvent } from 'react';
import {
  bangkokLocalToIso,
  BOOKING_OPEN_TIME,
  calculateEndTimeIso,
  formatThaiDate,
  formatThaiDateTime,
  formatTimeHHMM,
  formatTimeRangeThai,
  getDefaultWeekdayStartLocal,
  isTimeWithinOperatingHours,
  isWeekend,
  suggestPrinterId,
} from '../../lib/schedule';
import type { Booking, Printer } from '../../types/database';
import { ClockIcon } from '../icons/SvgIcons';

interface ApproveModalProps {
  booking: Booking;
  printers: Printer[];
  onClose: () => void;
  onConfirm: (payload: {
    estimated_minutes: number;
    printer_id: 1 | 2 | 3 | 4;
    start_time: string;
    buffer_minutes: number;
  }) => Promise<void>;
}

const BUFFER_OPTIONS = [15, 20, 25, 30];

export function ApproveModal({ booking, printers, onClose, onConfirm }: ApproveModalProps) {
  const defaultMins = booking.estimated_minutes ?? 60;
  const [minutes, setMinutes] = useState(String(defaultMins));
  const [printerId, setPrinterId] = useState<1 | 2 | 3 | 4>(suggestPrinterId(defaultMins));
  const [startLocal, setStartLocal] = useState(() => {
    if (booking.requested_date && !isWeekend(booking.requested_date)) {
      const startTime = formatTimeHHMM(booking.requested_start_time) || BOOKING_OPEN_TIME;
      return `${booking.requested_date}T${startTime}`;
    }
    return getDefaultWeekdayStartLocal();
  });
  const [bufferMinutes, setBufferMinutes] = useState(15);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStartWeekend = Boolean(startLocal) && isWeekend(startLocal);
  const isStartOutsideHours =
    Boolean(startLocal) && !isStartWeekend && !isTimeWithinOperatingHours(startLocal);
  const parsedMins = Math.max(1, Number(minutes) || 0);
  let previewEndIso: string | null = null;
  if (startLocal && !isStartWeekend && !isStartOutsideHours) {
    try {
      previewEndIso = calculateEndTimeIso(bangkokLocalToIso(startLocal), parsedMins, bufferMinutes);
    } catch {
      previewEndIso = null;
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (parsedMins <= 0 || !startLocal) {
      setError('กรุณาระบุเวลาพิมพ์และเวลาเริ่มต้นให้ถูกต้อง');
      return;
    }

    if (isWeekend(startLocal)) {
      setError('ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้');
      return;
    }

    if (!isTimeWithinOperatingHours(startLocal)) {
      setError('เวลาเริ่มพิมพ์ต้องอยู่ระหว่าง 09:00 – 18:00 น.');
      return;
    }

    setSaving(true);
    try {
      await onConfirm({
        estimated_minutes: parsedMins,
        printer_id: printerId,
        start_time: bangkokLocalToIso(startLocal),
        buffer_minutes: bufferMinutes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อนุมัติไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="lab-card animate-modal-pop max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6"
      >
        <div>
          <h3 className="font-display-tight text-lg font-bold text-slate-900">อนุมัติคิว: {booking.project_title}</h3>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {booking.student_name} • {booking.student_class} •{' '}
            {booking.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์'}
          </p>
          {(booking.assigned_teacher_name || booking.filament_type) && (
            <p className="mt-1 text-xs font-medium text-slate-600">
              {booking.assigned_teacher_name ? `ผู้รับผิดชอบ: ${booking.assigned_teacher_name}` : ''}
              {booking.assigned_teacher_name && booking.filament_type ? ' • ' : ''}
              {booking.filament_type
                ? `เส้นพลาสติก: ${booking.filament_type}${booking.filament_color ? ` สี${booking.filament_color}` : ''}`
                : ''}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                booking.option === 'B' && booking.print_mode === 'teacher'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-sky-200 bg-sky-50 text-sky-700'
              }`}
            >
              {booking.option === 'B' && booking.print_mode === 'teacher'
                ? 'ให้ครูพิมพ์ให้ • ไม่รับรองเวลาเสร็จตามกำหนด'
                : 'นักเรียนมาใช้งานเครื่องพิมพ์ด้วยตนเองตามนัดหมาย'}
            </span>
          </div>
          {(booking.requested_date || booking.requested_start_time) && (
            <p className="num-tabular mt-1 text-xs font-semibold text-blue-700">
              {booking.requested_start_time ? 'วันและช่วงเวลาที่ผู้จองขอ:' : 'วันที่ผู้จองขอ:'}{' '}
              {[
                booking.requested_date ? formatThaiDate(booking.requested_date) : '',
                booking.requested_start_time
                  ? formatTimeRangeThai(booking.requested_start_time, booking.requested_end_time)
                  : 'รอครูประเมินเวลาพิมพ์',
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">เวลาพิมพ์เป็นนาที *</label>
            <input
              type="number"
              min={1}
              required
              value={minutes}
              onChange={(e) => {
                setMinutes(e.target.value);
                const v = Number(e.target.value);
                if (v > 0) setPrinterId(suggestPrinterId(v));
              }}
              className="lab-input num-tabular px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">เครื่องพิมพ์ *</label>
            <select
              value={printerId}
              onChange={(e) => setPrinterId(Number(e.target.value) as 1 | 2 | 3 | 4)}
              className="lab-input num-tabular px-3 py-2 text-base sm:text-sm"
            >
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  เครื่องที่ {p.id} • {p.tier_label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">เวลาเริ่มพิมพ์ *</label>
            <input
              type="datetime-local"
              required
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              aria-invalid={isStartWeekend || isStartOutsideHours}
              className={`lab-input num-tabular px-3 py-2 text-base sm:text-sm ${
                isStartWeekend || isStartOutsideHours
                  ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                  : ''
              }`}
            />
            {isStartWeekend ? (
              <p className="mt-1.5 text-xs font-semibold text-rose-600">
                ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้
              </p>
            ) : isStartOutsideHours ? (
              <p className="mt-1.5 text-xs font-semibold text-rose-600">
                เวลาเริ่มพิมพ์ต้องอยู่ระหว่าง 09:00 – 18:00 น.
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-500">เปิดให้เริ่มพิมพ์ 09:00 – 18:00 น.</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">เวลาเผื่อพักเครื่อง</label>
            <div className="grid grid-cols-4 gap-1.5">
              {BUFFER_OPTIONS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBufferMinutes(b)}
                  className={`num-tabular min-h-[44px] rounded-xl border py-2 text-xs font-semibold transition ${
                    bufferMinutes === b
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {b}น.
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="num-tabular flex items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800">
          <ClockIcon className="h-4 w-4 shrink-0 text-blue-600" />
          <span>
            สิ้นสุดอัตโนมัติ รวมเวลาเผื่อ {bufferMinutes} นาที:{' '}
            <strong className="font-bold text-slate-900">{formatThaiDateTime(previewEndIso)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-3 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || isStartWeekend || isStartOutsideHours}
            className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'กำลังบันทึก...' : 'ยืนยันอนุมัติ'}
          </button>
        </div>
      </form>
    </div>
  );
}
