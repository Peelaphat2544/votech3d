import { useEffect, useState, type CSSProperties } from 'react';
import type { Printer, PublicQueueItem } from '../../types/database';
import { formatThaiDateTime } from '../../lib/schedule';
import { MaintenanceWrenchIcon, TierFastIcon, TierLongIcon, TierMidIcon } from '../icons/SvgIcons';
import { Printer3DSvg } from '../icons/Printer3DSvg';

interface PrinterGridProps {
  printers: Printer[];
  queue: PublicQueueItem[];
}

const STATUS_BADGE: Record<Printer['status'], { label: string; cls: string; dot: string }> = {
  available: {
    label: 'ว่าง',
    cls: 'border-emerald-200 bg-emerald-50/95 text-emerald-700',
    dot: 'bg-emerald-500',
  },
  printing: {
    label: 'กำลังพิมพ์',
    cls: 'border-blue-200 bg-blue-50/95 text-blue-700',
    dot: 'bg-blue-500 animate-pulse',
  },
  maintenance: {
    label: 'ปิดปรับปรุง',
    cls: 'border-rose-200 bg-rose-50/95 text-rose-700',
    dot: 'bg-rose-500',
  },
};

function getTierIcon(printer: Printer) {
  if (printer.max_minutes !== null && printer.max_minutes <= 120) return TierFastIcon;
  if (printer.max_minutes !== null && printer.max_minutes <= 300) return TierMidIcon;
  if (printer.min_minutes > 120) return TierLongIcon;
  if (printer.id === 1 || printer.id === 2) return TierFastIcon;
  if (printer.id === 3) return TierMidIcon;
  return TierLongIcon;
}

export function PrinterGrid({ printers, queue }: PrinterGridProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {printers.map((printer, index) => {
        const badge = STATUS_BADGE[printer.status];
        const TierIcon = getTierIcon(printer);
        const approvedJobs = queue
          .filter((q) => q.printer_id === printer.id && q.status === 'approved' && q.start_time)
          .sort(
            (a, b) =>
              new Date(a.start_time as string).getTime() -
              new Date(b.start_time as string).getTime()
          );

        const activeJob = approvedJobs.find((q) => {
          const startMs = new Date(q.start_time as string).getTime();
          const endMs = q.end_time ? new Date(q.end_time).getTime() : Number.POSITIVE_INFINITY;
          return nowMs >= startMs && nowMs < endMs;
        });

        const nextJob = !activeJob
          ? approvedJobs.find((q) => new Date(q.start_time as string).getTime() > nowMs)
          : undefined;

        const isPrinting = printer.status === 'printing';
        const isMaintenance = printer.status === 'maintenance';

        const cardClass = isPrinting
          ? 'lab-card-printing lab-card-hover'
          : isMaintenance
            ? 'lab-card-maintenance'
            : 'lab-card lab-card-hover';

        return (
          <div
            key={printer.id}
            style={{ '--stagger': index + 1 } as CSSProperties}
            className={`group animate-stagger flex flex-col justify-between gap-3 rounded-2xl p-4 ${cardClass}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    isPrinting
                      ? 'border-blue-200 bg-blue-50 text-blue-600'
                      : isMaintenance
                        ? 'border-rose-200 bg-rose-50 text-rose-600'
                        : 'border-slate-200 bg-white/90 text-slate-600'
                  }`}
                >
                  <TierIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    title={printer.name}
                    className="num-tabular truncate text-sm font-bold text-slate-900"
                  >
                    {printer.name}
                  </h3>
                  <p className="num-tabular truncate text-xs font-medium text-slate-500">
                    {printer.tier_label}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                {badge.label}
              </span>
            </div>

            {/* Status-Aware 3D Printer SVG Visual Stage */}
            <div className="space-y-2">
              <div
                className={`relative overflow-hidden rounded-xl border px-3 py-3 transition-colors duration-200 ${
                  isPrinting
                    ? 'border-blue-200/90 bg-gradient-to-b from-blue-50/85 via-white/95 to-sky-50/45'
                    : isMaintenance
                      ? 'lab-maintenance-stage border-rose-200/80'
                      : 'border-slate-200/80 bg-gradient-to-b from-slate-50/85 to-white/95 group-hover:border-blue-200/80 group-hover:bg-blue-50/25'
                }`}
              >
                {isPrinting && (
                  <div
                    className="pointer-events-none absolute inset-x-8 top-4 h-20 rounded-full bg-sky-300/25 blur-xl"
                    aria-hidden="true"
                  />
                )}

                {isMaintenance && (
                  <div
                    className="absolute right-2.5 top-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-rose-200 bg-white/95 text-rose-600 shadow-xs"
                    aria-hidden="true"
                  >
                    <MaintenanceWrenchIcon className="h-4 w-4" />
                  </div>
                )}

                <Printer3DSvg
                  status={printer.status}
                  variant="card"
                  className={`relative z-10 mx-auto h-24 w-auto sm:h-[104px] ${
                    isPrinting ? 'anim-printer-idle' : ''
                  }`}
                />
              </div>

              {isPrinting && typeof printer.print_progress === 'number' ? (
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100/85">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500"
                      style={{
                        width: `${Math.max(4, Math.min(100, printer.print_progress))}%`,
                      }}
                    />
                  </div>
                  <div className="num-tabular flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="text-blue-700">
                      {printer.bambu_state === 'PAUSE'
                        ? `พักชั่วคราว ${printer.print_progress}%`
                        : printer.bambu_state === 'PREPARE' && printer.print_progress === 0
                          ? 'กำลังเตรียมเครื่องพิมพ์'
                          : `ความคืบหน้า ${printer.print_progress}%`}
                    </span>
                    {typeof printer.remaining_minutes === 'number' && printer.remaining_minutes > 0 && (
                      <span className="text-slate-600">
                        เหลือประมาณ {printer.remaining_minutes} นาที
                      </span>
                    )}
                  </div>
                </div>
              ) : isPrinting ? (
                <div className="lab-shimmer-track h-1.5 w-full rounded-full" aria-hidden="true">
                  <div className="lab-shimmer-bar" />
                </div>
              ) : null}

              {printer.last_telemetry_at &&
                (typeof printer.nozzle_temp === 'number' || typeof printer.bed_temp === 'number') && (
                  <div className="num-tabular flex items-center justify-between gap-2 rounded-lg border border-slate-200/75 bg-slate-50/80 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                    {typeof printer.nozzle_temp === 'number' && (
                      <span>หัวพิมพ์ {Math.round(printer.nozzle_temp)}°C</span>
                    )}
                    {typeof printer.bed_temp === 'number' && (
                      <span>ฐานพิมพ์ {Math.round(printer.bed_temp)}°C</span>
                    )}
                  </div>
                )}
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white/75 px-3 py-2 text-xs text-slate-700">
              {activeJob ? (
                <div className="truncate">
                  <span className="font-semibold text-blue-600">กำลังพิมพ์:</span>{' '}
                  {activeJob.project_title} • {activeJob.student_name}
                </div>
              ) : isPrinting && printer.current_gcode_file ? (
                <div className="truncate">
                  <span className="font-semibold text-blue-600">ไฟล์ที่พิมพ์:</span>{' '}
                  {printer.current_gcode_file}
                </div>
              ) : nextJob ? (
                <div className="space-y-0.5">
                  <div className="truncate">
                    <span className="font-semibold text-amber-700">คิวถัดไป:</span>{' '}
                    {nextJob.project_title} • {nextJob.student_name}
                  </div>
                  <p className="num-tabular truncate text-[11px] text-slate-500">
                    เริ่ม {formatThaiDateTime(nextJob.start_time)}
                  </p>
                </div>
              ) : (
                <span className="text-slate-400">ยังไม่มีคิวพิมพ์</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
