import { useState, type CSSProperties } from 'react';
import { getBookingDriveFiles, getSignedModelUrl } from '../../lib/storage';
import { formatThaiDate, formatThaiDateTime, formatTimeRangeThai } from '../../lib/schedule';
import type { Booking, Printer } from '../../types/database';
import {
  CheckCircleIcon,
  DownloadIcon,
  ImagePreviewIcon,
  MailCheckIcon,
  MailSendIcon,
  TrashIcon,
  XCircleIcon,
} from '../icons/SvgIcons';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ApproveModal } from './ApproveModal';
import { EstimateEmailModal } from './EstimateEmailModal';
import { RejectModal } from './RejectModal';

interface PendingQueuePanelProps {
  bookings: Booking[];
  printers: Printer[];
  onApprove: (
    bookingId: string,
    payload: {
      estimated_minutes: number;
      printer_id: number;
      start_time: string;
      buffer_minutes: number;
    }
  ) => Promise<void>;
  onReject: (bookingId: string, reason: string) => Promise<void>;
  onDeleteBooking: (booking: Booking) => Promise<void>;
  onEstimateSent: (payload: {
    bookingId: string;
    estimatedMinutes: number;
    printDate: string;
    pickupDate: string;
    estimateSentAt: string;
    studentEmail: string;
  }) => Promise<void>;
}

export function PendingQueuePanel({
  bookings,
  printers,
  onApprove,
  onReject,
  onDeleteBooking,
  onEstimateSent,
}: PendingQueuePanelProps) {
  const [approving, setApproving] = useState<Booking | null>(null);
  const [rejecting, setRejecting] = useState<Booking | null>(null);
  const [estimating, setEstimating] = useState<Booking | null>(null);
  const [deletingBooking, setDeletingBooking] = useState<Booking | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const pending = bookings.filter((b) => b.status === 'pending');

  async function handleOpenLegacyStorage(path: string, isImage = false) {
    const url = await getSignedModelUrl(path);
    if (isImage) {
      setPreviewUrl(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleConfirmDelete() {
    if (!deletingBooking) return;
    setDeleting(true);
    try {
      await onDeleteBooking(deletingBooking);
      setDeletingBooking(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      {pending.length === 0 ? (
        <div className="lab-card rounded-2xl p-10 text-center text-sm text-slate-500">
          ไม่มีคำขอรออนุมัติ
        </div>
      ) : (
        pending.map((b, idx) => {
          const attachedFiles = getBookingDriveFiles(b);
          const modeLabel = b.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์';

          return (
            <div
              key={b.id}
              style={{ '--stagger': idx } as CSSProperties}
              className="lab-card lab-card-hover animate-stagger flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                    {modeLabel}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      b.option === 'B' && b.print_mode === 'teacher'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-sky-200 bg-sky-50 text-sky-700'
                    }`}
                  >
                    {b.option === 'B' && b.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง'}
                  </span>
                  {b.filament_type && (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {b.filament_type}
                      {b.filament_color ? ` สี${b.filament_color}` : ''}
                    </span>
                  )}
                  {b.project_name && (
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {b.project_name}
                    </span>
                  )}
                  <h3 className="text-base font-bold text-slate-900">{b.project_title}</h3>
                </div>

                <p className="text-xs font-medium text-slate-600">
                  {b.student_name} • {b.student_class} • {b.student_email}
                </p>

                {b.assigned_teacher_name && (
                  <p className="text-xs font-semibold text-blue-800">
                    ครูผู้รับผิดชอบ: {b.assigned_teacher_name}
                    {b.assigned_teacher_email ? ` • ${b.assigned_teacher_email}` : ''}
                  </p>
                )}

                <p className="num-tabular text-xs text-slate-500">
                  ส่งเมื่อ {formatThaiDateTime(b.created_at)} • เวลาพิมพ์{' '}
                  {b.estimated_minutes ? `${b.estimated_minutes} นาที` : 'รอประเมิน'}
                  {b.requested_date ? ` • วันที่ ${formatThaiDate(b.requested_date)}` : ''}
                  {b.requested_start_time
                    ? ` • ${formatTimeRangeThai(b.requested_start_time, b.requested_end_time)}`
                    : ''}
                </p>

                {b.estimate_sent_at && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    <MailCheckIcon className="h-4 w-4 text-emerald-600" />
                    <span className="num-tabular">
                      ส่งผลประเมินแล้ว
                      {b.estimated_print_date ? ` • พิมพ์ ${formatThaiDate(b.estimated_print_date)}` : ''}
                      {b.estimated_pickup_date ? ` • รับ ${formatThaiDate(b.estimated_pickup_date)}` : ''}
                    </span>
                  </div>
                )}

                {b.notes && (
                  <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    หมายเหตุ: {b.notes}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {attachedFiles.map((fileItem, fileIdx) => (
                    <a
                      key={`${fileItem.fileUrl}-${fileIdx}`}
                      href={fileItem.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`group inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        fileItem.kind === 'slicer'
                          ? 'lab-btn-secondary'
                          : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      {fileItem.kind === 'slicer' ? (
                        <ImagePreviewIcon className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-blue-600" />
                      ) : (
                        <DownloadIcon className="h-4 w-4 shrink-0" />
                      )}
                      <span className="max-w-[200px] truncate">{fileItem.fileName}</span>
                    </a>
                  ))}

                  {attachedFiles.length === 0 && b.file_path && (
                    <button
                      type="button"
                      onClick={() => handleOpenLegacyStorage(b.file_path!)}
                      className="group inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                    >
                      <DownloadIcon className="h-4 w-4" />
                      <span>ดาวน์โหลดโมเดล</span>
                    </button>
                  )}

                  {attachedFiles.length === 0 && b.slicer_image_path && (
                    <button
                      type="button"
                      onClick={() => handleOpenLegacyStorage(b.slicer_image_path!, true)}
                      className="lab-btn-secondary group inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                    >
                      <ImagePreviewIcon className="h-4 w-4 text-slate-500 group-hover:text-blue-600" />
                      <span>ดูภาพ Slicer</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:flex-col">
                {b.option === 'B' && (
                  <button
                    type="button"
                    onClick={() => setEstimating(b)}
                    className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    <MailSendIcon className="h-4 w-4" />
                    <span>{b.estimate_sent_at ? 'ส่งผลประเมินอีกครั้ง' : 'แจ้งผลประเมินเวลา'}</span>
                  </button>
                )}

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

                <button
                  type="button"
                  onClick={() => setDeletingBooking(b)}
                  className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>ลบคำขอถาวร</span>
                </button>
              </div>
            </div>
          );
        })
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

      {estimating && (
        <EstimateEmailModal
          booking={estimating}
          onClose={() => setEstimating(null)}
          onSuccess={onEstimateSent}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deletingBooking)}
        title="ยืนยันลบคำขอถาวร"
        message={
          deletingBooking
            ? `ต้องการลบคำขอ "${deletingBooking.project_title}" ของ ${deletingBooking.student_name} ออกจากฐานข้อมูลและลบไฟล์ใน Google Drive ใช่หรือไม่`
            : ''
        }
        confirmLabel="ลบถาวร"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingBooking(null)}
      />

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
