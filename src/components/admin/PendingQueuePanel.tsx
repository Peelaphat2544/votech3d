import { useState, type CSSProperties } from 'react';
import { getSignedModelUrl } from '../../lib/storage';
import { formatThaiDate, formatThaiDateTime, formatTimeRangeThai } from '../../lib/schedule';
import type { Booking, Printer } from '../../types/database';
import { CheckCircleIcon, DownloadIcon, ImagePreviewIcon, XCircleIcon } from '../icons/SvgIcons';
import { ApproveModal } from './ApproveModal';
import { RejectModal } from './RejectModal';

interface PendingQueuePanelProps {
  bookings: Booking[];
  printers: Printer[];
  onApprove: (
    bookingId: string,
    payload: {
      estimated_minutes: number;
      printer_id: 1 | 2 | 3 | 4;
      start_time: string;
      buffer_minutes: number;
    }
  ) => Promise<void>;
  onReject: (bookingId: string, reason: string) => Promise<void>;
}

export function PendingQueuePanel({ bookings, printers, onApprove, onReject }: PendingQueuePanelProps) {
  const [approving, setApproving] = useState<Booking | null>(null);
  const [rejecting, setRejecting] = useState<Booking | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const pending = bookings.filter((b) => b.status === 'pending');

  async function handleOpenModel(booking: Booking) {
    if (booking.drive_file_url) {
      window.open(booking.drive_file_url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!booking.file_path) return;
    const url = await getSignedModelUrl(booking.file_path);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handlePreviewImage(booking: Booking) {
    if (booking.slicer_drive_url) {
      window.open(booking.slicer_drive_url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!booking.slicer_image_path) return;
    const url = await getSignedModelUrl(booking.slicer_image_path);
    setPreviewUrl(url);
  }

  return (
    <div className="space-y-4">
      {pending.length === 0 ? (
        <div className="lab-card rounded-2xl p-10 text-center text-sm text-slate-500">
          ไม่มีคำขอรออนุมัติ
        </div>
      ) : (
        pending.map((b, idx) => (
          <div
            key={b.id}
            style={{ '--stagger': idx } as CSSProperties}
            className="lab-card lab-card-hover animate-stagger flex flex-col justify-between gap-4 rounded-2xl p-5 md:flex-row md:items-center"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  แบบ {b.option}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    b.option === 'B' && b.print_mode === 'teacher'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-sky-200 bg-sky-50 text-sky-700'
                  }`}
                >
                  {b.option === 'B' && b.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์เอง'}
                </span>
                <h3 className="text-base font-bold text-slate-900">{b.project_title}</h3>
              </div>
              <p className="text-xs font-medium text-slate-600">
                {b.student_name} • {b.student_class} • {b.student_email}
              </p>
              <p className="num-tabular text-xs text-slate-500">
                ส่งเมื่อ {formatThaiDateTime(b.created_at)} • เวลาพิมพ์{' '}
                {b.estimated_minutes ? `${b.estimated_minutes} นาที` : 'รอประเมิน'}
                {b.requested_date ? ` • วันที่ ${formatThaiDate(b.requested_date)}` : ''}
                {b.requested_start_time
                  ? ` • ${formatTimeRangeThai(b.requested_start_time, b.requested_end_time)}`
                  : ''}
              </p>
              {b.notes && (
                <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                  หมายเหตุ: {b.notes}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {(b.drive_file_url || b.file_path) && (
                  <button
                    type="button"
                    onClick={() => handleOpenModel(b)}
                    className="group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 sm:flex-none"
                  >
                    <DownloadIcon className="h-4 w-4" />
                    <span>ดาวน์โหลดโมเดล</span>
                  </button>
                )}
                {(b.slicer_drive_url || b.slicer_image_path) && (
                  <button
                    type="button"
                    onClick={() => handlePreviewImage(b)}
                    className="lab-btn-secondary group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
                  >
                    <ImagePreviewIcon className="h-4 w-4 text-slate-500 group-hover:text-blue-600" />
                    <span>ดูภาพ Slicer</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-2 md:flex">
              <button
                type="button"
                onClick={() => setApproving(b)}
                className="lab-btn-primary group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>อนุมัติ</span>
              </button>
              <button
                type="button"
                onClick={() => setRejecting(b)}
                className="group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100"
              >
                <XCircleIcon className="h-4 w-4" />
                <span>ปฏิเสธ</span>
              </button>
            </div>
          </div>
        ))
      )}

      {approving && (
        <ApproveModal
          booking={approving}
          printers={printers}
          onClose={() => setApproving(null)}
          onConfirm={(payload) => onApprove(approving.id, payload)}
        />
      )}

      {rejecting && (
        <RejectModal
          booking={rejecting}
          onClose={() => setRejecting(null)}
          onConfirm={(reason) => onReject(rejecting.id, reason)}
        />
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setPreviewUrl(null)}
        >
          <img
            src={previewUrl}
            alt="ภาพหน้าจอ Slicer"
            className="animate-modal-pop max-h-[85vh] max-w-full rounded-2xl border border-white/80 bg-white p-1.5 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
