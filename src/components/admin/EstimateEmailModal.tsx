import { useState, type FormEvent } from 'react';
import {
  getBangkokDateString,
  getNextWeekdayDateString,
  isWeekend,
} from '../../lib/schedule';
import { sendEstimateNotificationEmail } from '../../lib/storage';
import type { Booking } from '../../types/database';
import { MailSendIcon } from '../icons/SvgIcons';

interface EstimateEmailModalProps {
  booking: Booking;
  onClose: () => void;
  onSuccess: (result: {
    bookingId: string;
    estimatedMinutes: number;
    printDate: string;
    pickupDate: string;
    estimateSentAt: string;
    studentEmail: string;
  }) => void;
}

export function EstimateEmailModal({ booking, onClose, onSuccess }: EstimateEmailModalProps) {
  const minDate = getBangkokDateString();
  const initialPrintDate =
    booking.estimated_print_date && !isWeekend(booking.estimated_print_date)
      ? booking.estimated_print_date
      : booking.requested_date &&
          booking.requested_date >= minDate &&
          !isWeekend(booking.requested_date)
        ? booking.requested_date
        : getNextWeekdayDateString();

  const [estimatedMinutes, setEstimatedMinutes] = useState(
    booking.estimated_minutes ? String(booking.estimated_minutes) : '60'
  );
  const [printDate, setPrintDate] = useState(initialPrintDate);
  const [pickupDate, setPickupDate] = useState(
    booking.estimated_pickup_date && !isWeekend(booking.estimated_pickup_date)
      ? booking.estimated_pickup_date
      : initialPrintDate
  );
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedMinutes = Math.round(Number(estimatedMinutes) || 0);
  const isPrintWeekend = Boolean(printDate) && isWeekend(printDate);
  const isPickupWeekend = Boolean(pickupDate) && isWeekend(pickupDate);
  const isPickupBeforePrint = Boolean(printDate && pickupDate && pickupDate < printDate);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (parsedMinutes <= 0) {
      setError('กรุณาระบุเวลาพิมพ์มากกว่า 0 นาที');
      return;
    }
    if (!printDate || !pickupDate) {
      setError('กรุณาระบุกำหนดวันพิมพ์และกำหนดวันรับชิ้นงาน');
      return;
    }
    if (isPrintWeekend || isPickupWeekend) {
      setError('ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้');
      return;
    }
    if (isPickupBeforePrint) {
      setError('วันรับชิ้นงานต้องไม่ก่อนวันที่กำหนดพิมพ์');
      return;
    }

    setSending(true);
    try {
      const res = await sendEstimateNotificationEmail({
        bookingId: booking.id,
        estimatedMinutes: parsedMinutes,
        printDate,
        pickupDate,
        note: note.trim() || undefined,
      });

      onSuccess({
        bookingId: booking.id,
        estimatedMinutes: parsedMinutes,
        printDate,
        pickupDate,
        estimateSentAt: res.estimateSentAt ?? new Date().toISOString(),
        studentEmail: res.to ?? booking.student_email,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งอีเมลแจ้งผลประเมินเวลาไม่สำเร็จ');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="estimate-email-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="lab-card animate-modal-pop max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6"
      >
        <div>
          <h3 id="estimate-email-title" className="font-display-tight text-lg font-bold text-slate-900">
            แจ้งผลประเมินเวลาพิมพ์: {booking.project_title}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            ส่งอีเมลแจ้งกำหนดวันพิมพ์และวันนัดรับชิ้นงานไปยัง {booking.student_email}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            เวลาพิมพ์ที่ประเมินได้เป็นนาที *
          </label>
          <input
            type="number"
            min={1}
            required
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            className="lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              กำหนดวันพิมพ์ *
            </label>
            <input
              type="date"
              required
              min={minDate}
              value={printDate}
              onChange={(e) => {
                const next = e.target.value;
                setPrintDate(next);
                if (next && (!pickupDate || pickupDate < next)) {
                  setPickupDate(next);
                }
              }}
              aria-invalid={isPrintWeekend}
              className={`lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm ${
                isPrintWeekend ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500' : ''
              }`}
            />
            {isPrintWeekend ? (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">เลือกได้เฉพาะวันจันทร์ถึงวันศุกร์</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              กำหนดวันรับชิ้นงาน *
            </label>
            <input
              type="date"
              required
              min={printDate || minDate}
              value={pickupDate}
              onChange={(e) => setPickupDate(e.target.value)}
              aria-invalid={isPickupWeekend || isPickupBeforePrint}
              className={`lab-input num-tabular px-3.5 py-2.5 text-base sm:text-sm ${
                isPickupWeekend || isPickupBeforePrint
                  ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                  : ''
              }`}
            />
            {isPickupWeekend ? (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้
              </p>
            ) : isPickupBeforePrint ? (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                วันรับชิ้นงานต้องไม่ก่อนวันที่กำหนดพิมพ์
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">เลือกได้เฉพาะวันจันทร์ถึงวันศุกร์</p>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            ข้อความเพิ่มเติมถึงนักเรียน
          </label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="เช่น เตรียมรหัสรับชิ้นงานมาติดต่อรับได้ที่ห้องปฏิบัติการหลังเวลา 15:30 น."
            className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-3 sm:flex sm:justify-end">
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={sending || isPrintWeekend || isPickupWeekend || isPickupBeforePrint}
            className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MailSendIcon className="h-4 w-4" />
            <span>{sending ? 'กำลังส่งอีเมล...' : 'ส่งอีเมลแจ้งผลประเมิน'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
