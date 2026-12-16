import type { Printer, PublicQueueItem } from '../../types/database';
import {
  formatThaiDate,
  formatThaiDateTime,
  formatTimeRangeThai,
  hasElapsedBusinessDays,
} from '../../lib/schedule';
import { ClockIcon, PrinterIcon, SlicerLayersIcon } from '../icons/SvgIcons';

const STATUS_THAI: Record<PublicQueueItem['status'], { text: string; cls: string }> = {
  pending: { text: 'รออนุมัติ', cls: 'border-amber-200 bg-amber-50/95 text-amber-800' },
  approved: { text: 'อนุมัติแล้ว', cls: 'border-blue-200 bg-blue-50/95 text-blue-700' },
  rejected: { text: 'ไม่อนุมัติ', cls: 'border-rose-200 bg-rose-50/95 text-rose-700' },
  completed: { text: 'เสร็จสิ้น', cls: 'border-emerald-200 bg-emerald-50/95 text-emerald-700' },
};

function renderQueueBadges(item: PublicQueueItem, extraMargin = false) {
  const modeLabel =
    item.option === 'A'
      ? 'ทราบเวลาพิมพ์'
      : item.option === 'B'
        ? 'ประเมินเวลาพิมพ์'
        : null;
  return (
    <div className={`${extraMargin ? 'mt-1 ' : ''}flex flex-wrap items-center gap-1.5`}>
      {modeLabel && (
        <span className="inline-block rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
          {modeLabel}
        </span>
      )}
      <span
        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
          item.print_mode === 'teacher'
            ? 'border-amber-200 bg-amber-50 text-amber-800'
            : 'border-sky-200 bg-sky-50 text-sky-700'
        }`}
      >
        {item.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง'}
      </span>
      {item.project_name && (
        <span className="inline-block rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
          {item.project_name}
        </span>
      )}
      {item.filament_type && (
        <span className="inline-block rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
          {item.filament_type}
        </span>
      )}
    </div>
  );
}

export function ActiveQueueTable({
  queue,
  printers = [],
  loading,
}: {
  queue: PublicQueueItem[];
  printers?: Printer[];
  loading: boolean;
}) {
  const printerNameMap = new Map(printers.map((p) => [p.id, p.name]));
  const visibleQueue = queue.filter(
    (item) =>
      item.status !== 'rejected' ||
      !hasElapsedBusinessDays(item.rejected_at ?? item.created_at, 5)
  );

  return (
    <section className="lab-card animate-stagger overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <SlicerLayersIcon className="h-4 w-4" />
          </div>
          <h2 className="font-display-tight text-base font-bold text-slate-900">คิวพิมพ์ปัจจุบัน</h2>
        </div>
        <span className="num-tabular rounded-full bg-slate-100/90 px-2.5 py-1 text-xs font-semibold text-slate-600">
          {visibleQueue.length} รายการ
        </span>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">กำลังโหลดคิว...</div>
      ) : visibleQueue.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-400">ยังไม่มีคิวพิมพ์</div>
      ) : (
        <>
          {/* Mobile-First Scannable Queue Cards (zero horizontal scrolling) */}
          <div className="divide-y divide-slate-200/70 md:hidden">
            {visibleQueue.map((item) => {
              const st = STATUS_THAI[item.status];
              return (
                <div key={item.booking_id} className="space-y-2.5 p-4 transition active:bg-blue-50/35">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-slate-900">{item.project_title}</h3>
                      {renderQueueBadges(item)}
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}
                    >
                      {st.text}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <div>
                      <span>
                        {item.student_name}{' '}
                        <span className="text-slate-400">• {item.student_class}</span>
                      </span>
                      {item.assigned_teacher_name && (
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          ผู้รับผิดชอบ: {item.assigned_teacher_name}
                        </div>
                      )}
                    </div>
                    <span className="num-tabular inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2 py-0.5 font-medium text-slate-700">
                      <PrinterIcon className="h-3.5 w-3.5 text-blue-600" />
                      {item.printer_id ? (printerNameMap.get(item.printer_id) ?? `เครื่องที่ ${item.printer_id}`) : 'รอจัดสรร'}
                    </span>
                  </div>

                  <div className="num-tabular inline-flex items-center gap-1.5 rounded-lg bg-slate-50/90 px-2.5 py-1.5 text-xs text-slate-600">
                    <ClockIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {item.start_time
                        ? `${formatThaiDateTime(item.start_time)} – ${formatThaiDateTime(item.end_time)}`
                        : item.requested_date || item.requested_start_time
                          ? [
                              item.requested_date ? formatThaiDate(item.requested_date) : '',
                              item.requested_start_time
                                ? formatTimeRangeThai(item.requested_start_time, item.requested_end_time)
                                : 'รอประเมินเวลา',
                            ]
                              .filter(Boolean)
                              .join(' • ')
                          : item.estimated_minutes
                            ? `~${item.estimated_minutes} นาที`
                            : 'รอประเมิน'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet Full Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3">ชิ้นงาน</th>
                  <th className="px-5 py-3">ผู้จอง / ชั้น</th>
                  <th className="px-5 py-3">เครื่องพิมพ์</th>
                  <th className="px-5 py-3">เวลาเริ่ม - สิ้นสุด</th>
                  <th className="px-5 py-3">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {visibleQueue.map((item) => {
                  const st = STATUS_THAI[item.status];
                  return (
                    <tr key={item.booking_id} className="transition hover:bg-blue-50/40">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{item.project_title}</div>
                        {renderQueueBadges(item, true)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        <div>
                          {item.student_name}{' '}
                          <span className="text-xs text-slate-500">• {item.student_class}</span>
                        </div>
                        {item.assigned_teacher_name && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            ผู้รับผิดชอบ: {item.assigned_teacher_name}
                          </div>
                        )}
                      </td>
                      <td className="num-tabular px-5 py-3.5 font-medium text-slate-700">
                        {item.printer_id ? (printerNameMap.get(item.printer_id) ?? `เครื่องที่ ${item.printer_id}`) : 'รอจัดสรร'}
                      </td>
                      <td className="num-tabular px-5 py-3.5 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <ClockIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {item.start_time
                            ? `${formatThaiDateTime(item.start_time)} – ${formatThaiDateTime(item.end_time)}`
                            : item.requested_date || item.requested_start_time
                              ? [
                                  item.requested_date ? formatThaiDate(item.requested_date) : '',
                                  item.requested_start_time
                                    ? formatTimeRangeThai(item.requested_start_time, item.requested_end_time)
                                    : 'รอประเมินเวลา',
                                ]
                                  .filter(Boolean)
                                  .join(' • ')
                              : item.estimated_minutes
                                ? `~${item.estimated_minutes} นาที`
                                : 'รอประเมิน'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                        >
                          {st.text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
