import { useState, type CSSProperties } from 'react';
import { useAuth } from '../hooks/useAuth';
import { usePrinters } from '../hooks/usePrinters';
import { useMyBookings } from '../hooks/useQueue';
import {
  deleteBookingDriveFiles,
  getBookingDriveFiles,
  getSignedModelUrl,
} from '../lib/storage';
import { formatThaiDate, formatThaiDateTime, formatTimeRangeThai } from '../lib/schedule';
import { supabase } from '../lib/supabase';
import type { Booking } from '../types/database';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckCircleIcon,
  CopyIcon,
  DownloadIcon,
  EyeOffIcon,
  FilamentSpoolIcon,
  ImagePreviewIcon,
  MailCheckIcon,
  PrinterIcon,
  SlicerLayersIcon,
  TicketCodeIcon,
  TrashIcon,
  UserAdminIcon,
} from '../components/icons/SvgIcons';
import { ConfirmModal } from '../components/ui/ConfirmModal';

type ConfirmAction =
  | { type: 'cancel'; booking: Booking }
  | { type: 'hide-item'; booking: Booking }
  | { type: 'hide-all' }
  | null;

const STATUS_THAI: Record<Booking['status'], { label: string; cls: string }> = {
  pending: { label: 'รออนุมัติ', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  approved: { label: 'อนุมัติแล้ว', cls: 'border-blue-200 bg-blue-50 text-blue-700' },
  rejected: { label: 'ไม่อนุมัติ', cls: 'border-rose-200 bg-rose-50 text-rose-700' },
  completed: { label: 'เสร็จสิ้น', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
};

const HIDEABLE_HISTORY_STATUSES = ['rejected', 'completed'] as const;

function isHideableHistoryStatus(status: string): boolean {
  return (HIDEABLE_HISTORY_STATUSES as readonly string[]).includes(status);
}

function hasAttachedFiles(booking: Booking): boolean {
  return Boolean(
    (Array.isArray(booking.drive_files) && booking.drive_files.length > 0) ||
      booking.drive_file_id ||
      booking.slicer_drive_file_id ||
      booking.file_path ||
      booking.slicer_image_path
  );
}

export function MyBookingsPage() {
  const { user } = useAuth();
  const { bookings, loading, refresh } = useMyBookings(user?.id);
  const { printers } = usePrinters();
  const printerNameMap = new Map(printers.map((p) => [p.id, p.name]));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hidingAll, setHidingAll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const hideableHistoryItems = bookings.filter((b) => isHideableHistoryStatus(b.status));

  async function handleCopyPickupCode(bookingId: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(bookingId);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === bookingId ? null : prev));
    }, 1800);
  }

  async function handleOpenLegacyStorage(path: string) {
    const url = await getSignedModelUrl(path);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function executeCancelBooking(booking: Booking) {
    setError(null);
    setBusyId(booking.id);
    try {
      if (hasAttachedFiles(booking)) {
        await deleteBookingDriveFiles(booking.id);
      }
      const { error: delError } = await supabase
        .from('bookings')
        .delete()
        .eq('id', booking.id)
        .eq('status', 'pending');
      if (delError) throw new Error(delError.message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถยกเลิกคิวได้');
    } finally {
      setBusyId(null);
      setConfirmAction(null);
    }
  }

  async function executeHideHistoryItem(booking: Booking) {
    if (!isHideableHistoryStatus(booking.status)) return;

    setError(null);
    setBusyId(booking.id);
    try {
      const { error: rpcError } = await supabase.rpc('hide_student_booking_history', {
        target_booking_id: booking.id,
      });
      if (rpcError) throw new Error(rpcError.message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถซ่อนประวัติรายการนี้ได้');
    } finally {
      setBusyId(null);
      setConfirmAction(null);
    }
  }

  async function executeHideAllHistory() {
    if (!user || hideableHistoryItems.length === 0) return;

    setError(null);
    setHidingAll(true);
    try {
      const { error: rpcError } = await supabase.rpc('hide_student_booking_history', {
        target_booking_id: null,
      });
      if (rpcError) throw new Error(rpcError.message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถซ่อนประวัติทั้งหมดได้');
    } finally {
      setHidingAll(false);
      setConfirmAction(null);
    }
  }

  async function handleConfirmModalAction() {
    if (!confirmAction) return;
    if (confirmAction.type === 'cancel') {
      await executeCancelBooking(confirmAction.booking);
    } else if (confirmAction.type === 'hide-item') {
      await executeHideHistoryItem(confirmAction.booking);
    } else {
      await executeHideAllHistory();
    }
  }

  const confirmModalCopy =
    confirmAction?.type === 'cancel'
      ? {
          title: 'ยืนยันยกเลิกคิวพิมพ์',
          message: `ต้องการยกเลิกคิว "${confirmAction.booking.project_title}" ใช่หรือไม่ ไฟล์ที่แนบจะถูกลบออกจาก Google Drive ทันที`,
          confirmLabel: 'ยืนยันยกเลิกคิว',
          variant: 'danger' as const,
        }
      : confirmAction?.type === 'hide-item'
        ? {
            title: 'ยืนยันซ่อนประวัติรายการ',
            message: `ต้องการซ่อนประวัติ "${confirmAction.booking.project_title}" ออกจากหน้างานของฉันใช่หรือไม่ ข้อมูลการใช้งานยังคงถูกเก็บไว้ในระบบเพื่อการสรุปสถิติของห้องปฏิบัติการ`,
            confirmLabel: 'ซ่อนประวัติ',
            variant: 'primary' as const,
          }
        : confirmAction?.type === 'hide-all'
          ? {
              title: 'ยืนยันซ่อนประวัติทั้งหมด',
              message: `ต้องการซ่อนประวัติงานที่เสร็จสิ้นหรือไม่อนุมัติทั้งหมด ${hideableHistoryItems.length} รายการออกจากหน้างานของฉันใช่หรือไม่ คิวที่กำลังรอหรืออนุมัติแล้วจะไม่ได้รับผลกระทบ`,
              confirmLabel: 'ซ่อนประวัติทั้งหมด',
              variant: 'primary' as const,
            }
          : null;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm font-medium text-slate-500">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
        <span>กำลังโหลดรายการ...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
            <SlicerLayersIcon className="h-5 w-5" />
          </div>
          <h1 className="font-display-tight text-xl font-bold text-slate-900 sm:text-2xl">งานของฉัน</h1>
          <span className="num-tabular rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {bookings.length}
          </span>
        </div>

        {hideableHistoryItems.length > 0 && (
          <button
            type="button"
            disabled={hidingAll || busyId !== null}
            onClick={() => setConfirmAction({ type: 'hide-all' })}
            className="group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/70 hover:text-blue-700 disabled:opacity-50"
          >
            <EyeOffIcon className="h-4 w-4" />
            <span>{hidingAll ? 'กำลังซ่อนประวัติ...' : 'ซ่อนประวัติทั้งหมด'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 sm:text-sm">
          {error}
        </div>
      )}

      {bookings.length === 0 ? (
        <div className="lab-card rounded-2xl p-10 text-center text-sm text-slate-500 sm:text-base">
          ยังไม่มีรายการจองคิวพิมพ์
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b, idx) => {
            const st = STATUS_THAI[b.status];
            const canHideHistory = isHideableHistoryStatus(b.status);
            const isItemBusy = busyId === b.id || hidingAll;
            const isTeacherPrint = b.option === 'B' && b.print_mode === 'teacher';
            const modeLabel = b.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์';
            const showPickupCode = (b.status === 'pending' || b.status === 'approved') && Boolean(b.pickup_code);
            const attachedDriveFiles = getBookingDriveFiles(b);

            const schedulePrimary = b.start_time
              ? `${formatThaiDateTime(b.start_time)} – ${formatThaiDateTime(b.end_time)}`
              : b.requested_date || b.requested_start_time
                ? [
                    b.requested_date ? formatThaiDate(b.requested_date) : '',
                    b.requested_start_time
                      ? formatTimeRangeThai(b.requested_start_time, b.requested_end_time)
                      : 'รอครูผู้ดูแลประเมินเวลา',
                  ]
                    .filter(Boolean)
                    .join(' • ')
                : 'ยังไม่ได้กำหนดวันเวลา';

            const printerPrimary = b.printer_id
              ? (printerNameMap.get(b.printer_id) ?? `เครื่องพิมพ์ที่ ${b.printer_id}`)
              : 'รอจัดสรรเครื่องพิมพ์';
            const printerSecondary = b.estimated_minutes
              ? `${modeLabel} • ${b.estimated_minutes} นาที`
              : modeLabel;

            const teacherLabel =
              b.assigned_teacher_name?.trim() ||
              b.approved_by?.trim() ||
              (b.status === 'pending' ? 'รอครูผู้ดูแลตรวจสอบ' : 'ไม่ระบุ');

            const filamentSummary = b.filament_type
              ? `${b.filament_type}${b.filament_color ? ` สี${b.filament_color}` : ''}`
              : null;

            return (
              <article
                key={b.id}
                style={{ '--stagger': idx } as CSSProperties}
                className="lab-card lab-card-hover animate-stagger space-y-4 rounded-3xl p-5 sm:p-6"
              >
                {/* Tier 1: Primary Prominence — Status, Title & Prominent Pickup Code */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-3 py-0.5 text-xs font-bold ${st.cls}`}
                      >
                        {st.label}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          isTeacherPrint
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-sky-200 bg-sky-50 text-sky-700'
                        }`}
                      >
                        {isTeacherPrint ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง'}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        {modeLabel}
                      </span>
                      {b.project_name && (
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          {b.project_name}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display-tight break-words text-lg font-bold text-slate-900 sm:text-xl">
                      {b.project_title}
                    </h2>
                  </div>

                  {showPickupCode && b.pickup_code && (
                    <div className="flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/95 to-white px-4 py-3 shadow-2xs sm:flex-col sm:items-end sm:text-right">
                      <div className="space-y-0.5">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700">
                          <TicketCodeIcon className="h-3.5 w-3.5" />
                          <span>รหัสยืนยันรับชิ้นงาน</span>
                        </div>
                        <p className="font-display-tight num-tabular select-all text-2xl font-extrabold leading-none tracking-[0.18em] text-blue-700 sm:text-3xl">
                          {b.pickup_code}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyPickupCode(b.id, b.pickup_code!)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 transition hover:bg-blue-50"
                      >
                        {copiedId === b.id ? (
                          <>
                            <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
                            <span className="text-emerald-700">คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <CopyIcon className="h-4 w-4" />
                            <span>คัดลอกรหัส</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Tier 2: Secondary Structured Info Grid */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <PrinterIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>เครื่องพิมพ์</span>
                    </div>
                    <p className="num-tabular mt-1 text-xs font-bold text-slate-900 sm:text-sm">
                      {printerPrimary}
                    </p>
                    <p className="num-tabular mt-0.5 text-[11px] text-slate-500">{printerSecondary}</p>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <CalendarIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>{b.start_time ? 'กำหนดการพิมพ์' : 'วันเวลาที่ขอจอง'}</span>
                    </div>
                    <p className="num-tabular mt-1 text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                      {schedulePrimary}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <FilamentSpoolIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>เส้นพลาสติกและหมายเหตุ</span>
                    </div>
                    <p className="mt-1 text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                      {filamentSummary ?? 'ไม่ระบุชนิดเส้น'}
                    </p>
                    {b.notes && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{b.notes}</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <UserAdminIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>ครูผู้รับผิดชอบ</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-slate-900 sm:text-sm">
                      {teacherLabel}
                    </p>
                  </div>
                </div>

                {(b.estimated_print_date || b.estimated_pickup_date) && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/85 bg-emerald-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-900">
                    <MailCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="space-y-0.5">
                      <p className="font-bold">ผลการประเมินเวลาพิมพ์จากครูผู้รับผิดชอบ</p>
                      <p className="num-tabular">
                        {b.estimated_print_date
                          ? `กำหนดวันพิมพ์: ${formatThaiDate(b.estimated_print_date)}`
                          : ''}
                        {b.estimated_print_date && b.estimated_pickup_date ? ' • ' : ''}
                        {b.estimated_pickup_date
                          ? `กำหนดวันรับชิ้นงาน: ${formatThaiDate(b.estimated_pickup_date)}`
                          : ''}
                      </p>
                    </div>
                  </div>
                )}

                {isTeacherPrint && b.status !== 'completed' && b.status !== 'rejected' && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200/85 bg-amber-50/85 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                    <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      กรณีให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด
                    </span>
                  </div>
                )}

                {b.reject_reason && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    เหตุผลที่ไม่อนุมัติ: {b.reject_reason}
                  </div>
                )}

                {/* Tier 3: Aligned Footer Bar — Submission Timestamp & Action Buttons */}
                <div className="flex flex-col gap-3 border-t border-slate-200/80 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <span className="num-tabular text-xs text-slate-500">
                    ส่งคำขอเมื่อ {formatThaiDateTime(b.created_at)}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {attachedDriveFiles.map((fileItem, fileIdx) => (
                      <a
                        key={`${fileItem.fileUrl}-${fileIdx}`}
                        href={fileItem.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="lab-btn-secondary inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
                      >
                        {fileItem.kind === 'slicer' ? (
                          <ImagePreviewIcon className="h-4 w-4 shrink-0 text-blue-600" />
                        ) : (
                          <DownloadIcon className="h-4 w-4 shrink-0 text-blue-600" />
                        )}
                        <span className="max-w-[180px] truncate">{fileItem.fileName}</span>
                      </a>
                    ))}

                    {attachedDriveFiles.length === 0 && b.file_path && (
                      <button
                        type="button"
                        onClick={() => handleOpenLegacyStorage(b.file_path!)}
                        className="lab-btn-secondary group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
                      >
                        <DownloadIcon className="h-4 w-4 text-blue-600" />
                        <span>ไฟล์โมเดล</span>
                      </button>
                    )}

                    {attachedDriveFiles.length === 0 && b.slicer_image_path && (
                      <button
                        type="button"
                        onClick={() => handleOpenLegacyStorage(b.slicer_image_path!)}
                        className="lab-btn-secondary group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
                      >
                        <ImagePreviewIcon className="h-4 w-4 text-blue-600" />
                        <span>ภาพ Slicer</span>
                      </button>
                    )}

                    {b.status === 'pending' && (
                      <button
                        type="button"
                        disabled={isItemBusy}
                        onClick={() => setConfirmAction({ type: 'cancel', booking: b })}
                        className="group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100 disabled:opacity-50 sm:flex-none"
                      >
                        <TrashIcon className="h-4 w-4" />
                        <span>{busyId === b.id ? 'กำลังยกเลิก...' : 'ยกเลิกคิว'}</span>
                      </button>
                    )}

                    {canHideHistory && (
                      <button
                        type="button"
                        disabled={isItemBusy}
                        onClick={() => setConfirmAction({ type: 'hide-item', booking: b })}
                        className="group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50/70 hover:text-blue-700 disabled:opacity-50 sm:flex-none"
                      >
                        <EyeOffIcon className="h-4 w-4" />
                        <span>{busyId === b.id ? 'กำลังซ่อน...' : 'ซ่อนประวัติ'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmAction && confirmModalCopy)}
        title={confirmModalCopy?.title ?? ''}
        message={confirmModalCopy?.message ?? ''}
        confirmLabel={confirmModalCopy?.confirmLabel ?? 'ยืนยัน'}
        variant={confirmModalCopy?.variant ?? 'primary'}
        isLoading={busyId !== null || hidingAll}
        onConfirm={handleConfirmModalAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
