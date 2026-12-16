import { useMemo, useState } from 'react';
import { formatThaiDateTime } from '../../lib/schedule';
import { getBookingDriveFiles } from '../../lib/storage';
import type { Booking, Printer, PrinterStatus } from '../../types/database';
import {
  CalendarIcon,
  CheckCircleIcon,
  DownloadIcon,
  ImagePreviewIcon,
  PrinterIcon,
  SlicerLayersIcon,
} from '../icons/SvgIcons';
import { ConfirmModal } from '../ui/ConfirmModal';
import { VerifyPickupModal } from './VerifyPickupModal';
import {
  BookingCalendar,
  mapAdminBookingsToCalendarItems,
} from '../dashboard/BookingCalendar';

interface ActivePrintsPanelProps {
  bookings: Booking[];
  printers: Printer[];
  onComplete: (bookingId: string, pickupCode: string, forceOverride: boolean) => Promise<void>;
  onUpdatePrinterStatus: (printerId: number, status: PrinterStatus) => Promise<void>;
}

export function ActivePrintsPanel({
  bookings,
  printers,
  onComplete,
  onUpdatePrinterStatus,
}: ActivePrintsPanelProps) {
  const [completing, setCompleting] = useState<Booking | null>(null);
  const [pendingClose, setPendingClose] = useState<{
    booking: Booking;
    code: string;
    forceOverride: boolean;
  } | null>(null);
  const [closing, setClosing] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const approved = bookings.filter((b) => b.status === 'approved');
  const calendarItems = useMemo(() => mapAdminBookingsToCalendarItems(bookings), [bookings]);
  const printerNameMap = useMemo(() => new Map(printers.map((p) => [p.id, p.name])), [printers]);

  async function handleConfirmClose() {
    if (!pendingClose) return;
    setClosing(true);
    setVerifyError(null);
    try {
      await onComplete(pendingClose.booking.id, pendingClose.code, pendingClose.forceOverride);
      setPendingClose(null);
      setCompleting(null);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'รหัสยืนยันรับชิ้นงานไม่ถูกต้อง');
      setPendingClose(null);
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="lab-card rounded-2xl p-5">
        <div className="mb-3.5 flex items-center gap-2">
          <PrinterIcon className="h-4 w-4 text-blue-600" />
          <h3 className="font-display text-sm font-bold text-slate-900">สถานะเครื่องพิมพ์</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {printers.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
              <p className="num-tabular truncate text-xs font-bold text-slate-900">{p.name}</p>
              <p className="num-tabular mb-2.5 truncate text-[11px] font-medium text-slate-500">{p.tier_label}</p>
              <select
                value={p.status}
                onChange={(e) => onUpdatePrinterStatus(p.id, e.target.value as PrinterStatus)}
                className="lab-input px-3 py-2 text-sm font-medium sm:text-xs"
              >
                <option value="available">ว่าง</option>
                <option value="printing">กำลังพิมพ์</option>
                <option value="maintenance">ปิดปรับปรุง</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-display-tight text-sm font-bold text-slate-900">คิวที่อนุมัติแล้ว</h3>
            <span className="num-tabular rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              {approved.length}
            </span>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlicerLayersIcon className="h-3.5 w-3.5" />
              <span>รายการ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'calendar'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>ปฏิทิน</span>
            </button>
          </div>
        </div>

        {viewMode === 'calendar' ? (
          <BookingCalendar
            items={calendarItems}
            showBookCta={false}
            title="ปฏิทินตารางพิมพ์ทั้งหมด"
          />
        ) : approved.length === 0 ? (
          <div className="lab-card rounded-2xl p-8 text-center text-sm text-slate-500">
            ไม่มีคิวที่กำลังพิมพ์
          </div>
        ) : (
          approved.map((b) => {
            const attachedFiles = getBookingDriveFiles(b);
            const modeLabel = b.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์';

            return (
              <div
                key={b.id}
                className="lab-card lab-card-hover flex flex-col justify-between gap-3.5 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="num-tabular text-sm font-bold text-slate-900">
                      {b.printer_id
                        ? (printerNameMap.get(b.printer_id) ?? `เครื่องที่ ${b.printer_id}`)
                        : 'รอจัดสรร'}{' '}
                      • {b.project_title}
                    </p>
                    {b.project_name && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        {b.project_name}
                      </span>
                    )}
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                      {modeLabel}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        b.option === 'B' && b.print_mode === 'teacher'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-sky-200 bg-sky-50 text-sky-700'
                      }`}
                    >
                      {b.option === 'B' && b.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง'}
                    </span>
                    {b.filament_type && (
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {b.filament_type}
                        {b.filament_color ? ` สี${b.filament_color}` : ''}
                      </span>
                    )}
                  </div>

                  <p className="num-tabular text-xs text-slate-600">
                    {b.student_name} • {b.student_class} • {formatThaiDateTime(b.start_time)} –{' '}
                    {formatThaiDateTime(b.end_time)}
                  </p>

                  {b.assigned_teacher_name && (
                    <p className="text-xs font-medium text-blue-700">
                      ครูผู้รับผิดชอบ: {b.assigned_teacher_name}
                    </p>
                  )}

                  {attachedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {attachedFiles.map((fileItem, idx) => (
                        <a
                          key={`${fileItem.fileUrl}-${idx}`}
                          href={fileItem.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lab-btn-secondary inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        >
                          {fileItem.kind === 'slicer' ? (
                            <ImagePreviewIcon className="h-3.5 w-3.5 text-blue-600" />
                          ) : (
                            <DownloadIcon className="h-3.5 w-3.5 text-blue-600" />
                          )}
                          <span className="max-w-[160px] truncate">{fileItem.fileName}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setVerifyError(null);
                    setCompleting(b);
                  }}
                  className="group inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 sm:w-auto"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>ปิดงาน</span>
                </button>
              </div>
            );
          })
        )}
      </div>

      {completing && (
        <VerifyPickupModal
          booking={completing}
          externalError={verifyError}
          onClearExternalError={() => setVerifyError(null)}
          onClose={() => {
            setVerifyError(null);
            setCompleting(null);
          }}
          onRequestConfirm={(code, forceOverride) => {
            setPendingClose({ booking: completing, code, forceOverride });
          }}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(pendingClose)}
        title={pendingClose?.forceOverride ? 'ยืนยันปิดงานกรณีฉุกเฉิน' : 'ยืนยันปิดงานและรับชิ้นงาน'}
        message={
          pendingClose
            ? pendingClose.forceOverride
              ? `ยืนยันปิดงาน "${pendingClose.booking.project_title}" โดยไม่ตรวจรหัสรับชิ้นงาน และลบไฟล์โมเดลออกจาก Google Drive ทันที`
              : `ยืนยันปิดงาน "${pendingClose.booking.project_title}" ด้วยรหัส ${pendingClose.code} และลบไฟล์โมเดลออกจาก Google Drive ทันที`
            : ''
        }
        confirmLabel="ยืนยันปิดงาน"
        variant={pendingClose?.forceOverride ? 'danger' : 'primary'}
        isLoading={closing}
        onConfirm={handleConfirmClose}
        onCancel={() => setPendingClose(null)}
      />
    </div>
  );
}
