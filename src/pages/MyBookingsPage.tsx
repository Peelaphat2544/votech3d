import { useState, type CSSProperties } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useMyBookings } from '../hooks/useQueue';
import { deleteBookingDriveFiles, getSignedModelUrl } from '../lib/storage';
import { formatThaiDate, formatThaiDateTime, formatTimeRangeThai } from '../lib/schedule';
import { supabase } from '../lib/supabase';
import type { Booking } from '../types/database';
import {
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  ImagePreviewIcon,
  SlicerLayersIcon,
  TrashIcon,
} from '../components/icons/SvgIcons';
import { ConfirmModal } from '../components/ui/ConfirmModal';

type ConfirmAction =
  | { type: 'cancel'; booking: Booking }
  | { type: 'delete-item'; booking: Booking }
  | { type: 'clear-all' }
  | null;

const STATUS_THAI: Record<Booking['status'], { label: string; cls: string }> = {
  pending: { label: 'รออนุมัติ', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  approved: { label: 'อนุมัติแล้ว', cls: 'border-blue-200 bg-blue-50 text-blue-700' },
  rejected: { label: 'ไม่อนุมัติ', cls: 'border-rose-200 bg-rose-50 text-rose-700' },
  completed: { label: 'เสร็จสิ้น', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
};

const DELETABLE_HISTORY_STATUSES = ['rejected', 'completed', 'picked_up'] as const;

function isDeletableHistoryStatus(status: string): boolean {
  return (DELETABLE_HISTORY_STATUSES as readonly string[]).includes(status);
}

function hasAttachedFiles(booking: Booking): boolean {
  return Boolean(
    booking.drive_file_id ||
      booking.slicer_drive_file_id ||
      booking.file_path ||
      booking.slicer_image_path
  );
}

export function MyBookingsPage() {
  const { user } = useAuth();
  const { bookings, loading, refresh } = useMyBookings(user?.id);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const deletableHistoryItems = bookings.filter((b) => isDeletableHistoryStatus(b.status));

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

  async function handleOpenModel(booking: Booking) {
    if (booking.drive_file_url) {
      window.open(booking.drive_file_url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!booking.file_path) return;
    const url = await getSignedModelUrl(booking.file_path);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleOpenSlicer(booking: Booking) {
    if (booking.slicer_drive_url) {
      window.open(booking.slicer_drive_url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!booking.slicer_image_path) return;
    const url = await getSignedModelUrl(booking.slicer_image_path);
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

  async function executeDeleteHistoryItem(booking: Booking) {
    if (!isDeletableHistoryStatus(booking.status)) return;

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
        .in('status', [...DELETABLE_HISTORY_STATUSES]);
      if (delError) throw new Error(delError.message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถลบประวัติรายการนี้ได้');
    } finally {
      setBusyId(null);
      setConfirmAction(null);
    }
  }

  async function executeClearAllHistory() {
    if (!user || deletableHistoryItems.length === 0) return;

    setError(null);
    setClearingAll(true);
    try {
      const itemsWithFiles = deletableHistoryItems.filter(hasAttachedFiles);
      for (const item of itemsWithFiles) {
        await deleteBookingDriveFiles(item.id);
      }

      const { error: delError } = await supabase
        .from('bookings')
        .delete()
        .eq('user_id', user.id)
        .in('status', [...DELETABLE_HISTORY_STATUSES]);
      if (delError) throw new Error(delError.message);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถล้างประวัติทั้งหมดได้');
    } finally {
      setClearingAll(false);
      setConfirmAction(null);
    }
  }

  async function handleConfirmModalAction() {
    if (!confirmAction) return;
    if (confirmAction.type === 'cancel') {
      await executeCancelBooking(confirmAction.booking);
    } else if (confirmAction.type === 'delete-item') {
      await executeDeleteHistoryItem(confirmAction.booking);
    } else {
      await executeClearAllHistory();
    }
  }

  const confirmModalCopy =
    confirmAction?.type === 'cancel'
      ? {
          title: 'ยืนยันยกเลิกคิวพิมพ์',
          message: `ต้องการยกเลิกคิว "${confirmAction.booking.project_title}" ใช่หรือไม่ ไฟล์ที่แนบจะถูกลบออกจาก Google Drive ทันที`,
          confirmLabel: 'ยืนยันยกเลิกคิว',
        }
      : confirmAction?.type === 'delete-item'
        ? {
            title: 'ยืนยันลบประวัติรายการ',
            message: `ต้องการลบประวัติ "${confirmAction.booking.project_title}" อย่างถาวรใช่หรือไม่ การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
            confirmLabel: 'ลบประวัติ',
          }
        : confirmAction?.type === 'clear-all'
          ? {
              title: 'ยืนยันล้างประวัติทั้งหมด',
              message: `ต้องการลบประวัติงานเก่าทั้งหมด ${deletableHistoryItems.length} รายการอย่างถาวรใช่หรือไม่ คิวที่กำลังรอหรืออนุมัติแล้วจะไม่ได้รับผลกระทบ`,
              confirmLabel: 'ล้างประวัติทั้งหมด',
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
            <SlicerLayersIcon className="h-5 w-5" />
          </div>
          <h1 className="font-display-tight text-xl font-bold text-slate-900">งานของฉัน</h1>
          <span className="num-tabular rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {bookings.length}
          </span>
        </div>

        {deletableHistoryItems.length > 0 && (
          <button
            type="button"
            disabled={clearingAll || busyId !== null}
            onClick={() => setConfirmAction({ type: 'clear-all' })}
            className="group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
          >
            <TrashIcon className="h-4 w-4" />
            <span>{clearingAll ? 'กำลังล้างประวัติ...' : 'ล้างประวัติทั้งหมด'}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {bookings.length === 0 ? (
        <div className="lab-card rounded-2xl p-10 text-center text-sm text-slate-500">
          ยังไม่มีรายการจองคิวพิมพ์
        </div>
      ) : (
        bookings.map((b, idx) => {
          const st = STATUS_THAI[b.status];
          const canDeleteHistory = isDeletableHistoryStatus(b.status);
          const isItemBusy = busyId === b.id || clearingAll;
          return (
            <div
              key={b.id}
              style={{ '--stagger': idx } as CSSProperties}
              className="lab-card lab-card-hover animate-stagger flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}>
                    {st.label}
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
                  <h2 className="text-base font-bold text-slate-900">{b.project_title}</h2>
                </div>
                <p className="num-tabular text-xs text-slate-500">
                  แบบ {b.option} • ส่งเมื่อ {formatThaiDateTime(b.created_at)}
                  {b.requested_date ? ` • วันที่ ${formatThaiDate(b.requested_date)}` : ''}
                  {b.requested_start_time
                    ? ` • ${formatTimeRangeThai(b.requested_start_time, b.requested_end_time)}`
                    : ''}
                  {b.printer_id ? ` • เครื่องที่ ${b.printer_id}` : ''}
                </p>
                {b.option === 'B' && b.print_mode === 'teacher' && b.status !== 'completed' && b.status !== 'rejected' && (
                  <p className="text-[11px] font-medium text-amber-700">
                    กรณีให้ครูพิมพ์ให้ จะไม่การันตีว่าจะได้รับชิ้นงานตรงตามวันเวลาที่กำหนด
                  </p>
                )}
                {b.start_time && (
                  <p className="num-tabular inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                    <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      เวลาพิมพ์: {formatThaiDateTime(b.start_time)} – {formatThaiDateTime(b.end_time)}
                    </span>
                  </p>
                )}
                {(b.status === 'pending' || b.status === 'approved') && b.pickup_code && (
                  <div className="num-tabular mt-1 inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/90 px-3 py-1.5 text-xs font-semibold text-blue-800">
                    <span>รหัสรับชิ้นงาน:</span>
                    <span className="font-display-tight text-sm font-bold tracking-[0.14em] text-blue-700">
                      {b.pickup_code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyPickupCode(b.id, b.pickup_code!)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80 transition hover:bg-blue-100/60"
                    >
                      {copiedId === b.id ? (
                        <>
                          <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-700">คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <CopyIcon className="h-3.5 w-3.5" />
                          <span>คัดลอก</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
                {b.reject_reason && (
                  <p className="text-xs font-medium text-rose-600">เหตุผล: {b.reject_reason}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(b.drive_file_url || b.file_path) && (
                  <button
                    type="button"
                    onClick={() => handleOpenModel(b)}
                    className="lab-btn-secondary group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold sm:flex-none"
                  >
                    <DownloadIcon className="h-4 w-4 text-blue-600" />
                    <span>ไฟล์โมเดล</span>
                  </button>
                )}
                {(b.slicer_drive_url || b.slicer_image_path) && (
                  <button
                    type="button"
                    onClick={() => handleOpenSlicer(b)}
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
                {canDeleteHistory && (
                  <button
                    type="button"
                    disabled={isItemBusy}
                    onClick={() => setConfirmAction({ type: 'delete-item', booking: b })}
                    className="group inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 sm:flex-none"
                  >
                    <TrashIcon className="h-4 w-4" />
                    <span>{busyId === b.id ? 'กำลังลบ...' : 'ลบประวัติ'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}

      <ConfirmModal
        isOpen={Boolean(confirmAction && confirmModalCopy)}
        title={confirmModalCopy?.title ?? ''}
        message={confirmModalCopy?.message ?? ''}
        confirmLabel={confirmModalCopy?.confirmLabel ?? 'ยืนยัน'}
        variant="danger"
        isLoading={busyId !== null || clearingAll}
        onConfirm={handleConfirmModalAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
