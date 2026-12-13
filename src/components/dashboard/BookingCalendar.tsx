import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Booking, BookingStatus, PrintMode, PublicQueueItem } from '../../types/database';
import {
  formatThaiFullDate,
  formatThaiMonthYear,
  formatTimeHHMM,
  formatTimeRangeThai,
  getBangkokDateFromIso,
  getBangkokDateString,
  getBangkokTimeHHMM,
  isWeekend,
} from '../../lib/schedule';
import { CalendarIcon, ClockIcon, PrinterIcon } from '../icons/SvgIcons';

export interface CalendarBookingItem {
  id: string;
  project_title: string;
  student_name: string;
  student_class: string;
  printer_id: 1 | 2 | 3 | 4 | null;
  status: BookingStatus;
  dateKey: string;
  startHHMM: string;
  endHHMM: string;
  estimated_minutes: number | null;
  print_mode: PrintMode;
}

const WEEKDAY_HEADERS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] as const;

const STATUS_STYLE: Record<
  BookingStatus,
  { label: string; dot: string; chip: string; badge: string }
> = {
  approved: {
    label: 'อนุมัติแล้ว',
    dot: 'bg-blue-500',
    chip: 'bg-blue-100/90 text-blue-800 border-blue-200/80',
    badge: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  pending: {
    label: 'รออนุมัติ',
    dot: 'bg-amber-500',
    chip: 'bg-amber-100/90 text-amber-900 border-amber-200/80',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  completed: {
    label: 'เสร็จสิ้น',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-100/90 text-emerald-800 border-emerald-200/80',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  rejected: {
    label: 'ไม่อนุมัติ',
    dot: 'bg-rose-400',
    chip: 'bg-rose-100/90 text-rose-800 border-rose-200/80',
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

export function mapPublicQueueToCalendarItems(queue: PublicQueueItem[]): CalendarBookingItem[] {
  const items: CalendarBookingItem[] = [];
  for (const row of queue) {
    if (row.status === 'rejected') continue;
    const dateKey =
      getBangkokDateFromIso(row.start_time) ??
      row.requested_date ??
      getBangkokDateFromIso(row.created_at);
    if (!dateKey) continue;

    const startHHMM = row.start_time
      ? getBangkokTimeHHMM(row.start_time)
      : formatTimeHHMM(row.requested_start_time);
    const endHHMM = row.end_time
      ? getBangkokTimeHHMM(row.end_time)
      : formatTimeHHMM(row.requested_end_time);

    items.push({
      id: row.booking_id,
      project_title: row.project_title,
      student_name: row.student_name,
      student_class: row.student_class,
      printer_id: row.printer_id,
      status: row.status,
      dateKey,
      startHHMM,
      endHHMM,
      estimated_minutes: row.estimated_minutes,
      print_mode: row.print_mode ?? 'self',
    });
  }
  return items;
}

export function mapAdminBookingsToCalendarItems(bookings: Booking[]): CalendarBookingItem[] {
  const items: CalendarBookingItem[] = [];
  for (const row of bookings) {
    if (row.status === 'rejected') continue;
    const dateKey =
      getBangkokDateFromIso(row.start_time) ??
      row.requested_date ??
      getBangkokDateFromIso(row.created_at);
    if (!dateKey) continue;

    const startHHMM = row.start_time
      ? getBangkokTimeHHMM(row.start_time)
      : formatTimeHHMM(row.requested_start_time);
    const endHHMM = row.end_time
      ? getBangkokTimeHHMM(row.end_time)
      : formatTimeHHMM(row.requested_end_time);

    items.push({
      id: row.id,
      project_title: row.project_title,
      student_name: row.student_name,
      student_class: row.student_class,
      printer_id: row.printer_id,
      status: row.status,
      dateKey,
      startHHMM,
      endHHMM,
      estimated_minutes: row.estimated_minutes,
      print_mode: row.option === 'B' && row.print_mode === 'teacher' ? 'teacher' : 'self',
    });
  }
  return items;
}

function buildMonthGrid(year: number, monthIndex: number): Array<{ dateKey: string; day: number; inMonth: boolean; isWeekendDay: boolean }> {
  const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();

  const totalCells = firstDow + daysInMonth > 35 ? 42 : 35;
  const cells: Array<{ dateKey: string; day: number; inMonth: boolean; isWeekendDay: boolean }> = [];

  for (let i = 0; i < totalCells; i += 1) {
    const dayOffset = i - firstDow + 1;
    let cellYear = year;
    let cellMonth = monthIndex;
    let dayNum = dayOffset;
    let inMonth = true;

    if (dayOffset <= 0) {
      inMonth = false;
      cellMonth = monthIndex - 1;
      if (cellMonth < 0) {
        cellMonth = 11;
        cellYear -= 1;
      }
      dayNum = prevMonthDays + dayOffset;
    } else if (dayOffset > daysInMonth) {
      inMonth = false;
      cellMonth = monthIndex + 1;
      if (cellMonth > 11) {
        cellMonth = 0;
        cellYear += 1;
      }
      dayNum = dayOffset - daysInMonth;
    }

    const mm = String(cellMonth + 1).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    const dateKey = `${cellYear}-${mm}-${dd}`;
    const col = i % 7;

    cells.push({
      dateKey,
      day: dayNum,
      inMonth,
      isWeekendDay: col === 0 || col === 6,
    });
  }

  return cells;
}

interface BookingCalendarProps {
  items: CalendarBookingItem[];
  loading?: boolean;
  showBookCta?: boolean;
  title?: string;
}

export function BookingCalendar({
  items,
  loading = false,
  showBookCta = true,
  title = 'ปฏิทินคิวพิมพ์ 3 มิติ',
}: BookingCalendarProps) {
  const todayStr = getBangkokDateString();
  const [todayYear, todayMonth] = todayStr.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth - 1); // 0-based
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [printerFilter, setPrinterFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');

  const filteredItems = useMemo(() => {
    if (printerFilter === 'all') return items;
    return items.filter((item) => item.printer_id === printerFilter);
  }, [items, printerFilter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarBookingItem[]>();
    for (const item of filteredItems) {
      const existing = map.get(item.dateKey);
      if (existing) {
        existing.push(item);
      } else {
        map.set(item.dateKey, [item]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.startHHMM || '99:99').localeCompare(b.startHHMM || '99:99'));
    }
    return map;
  }, [filteredItems]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const selectedDayItems = itemsByDate.get(selectedDate) ?? [];
  const selectedIsWeekend = isWeekend(selectedDate);
  const canBookSelectedDay = showBookCta && !selectedIsWeekend && selectedDate >= todayStr;

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleGoToday() {
    setViewYear(todayYear);
    setViewMonth(todayMonth - 1);
    setSelectedDate(todayStr);
  }

  function handleSelectCell(dateKey: string, inMonth: boolean) {
    setSelectedDate(dateKey);
    if (!inMonth) {
      const [y, m] = dateKey.split('-').map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
  }

  return (
    <section className="lab-card animate-stagger overflow-hidden rounded-2xl">
      {/* Header & Month Controls */}
      <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <CalendarIcon className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display-tight text-base font-bold text-slate-900">{title}</h2>
            <p className="num-tabular text-[11px] font-medium text-slate-500">
              เปิดรับจองจันทร์–ศุกร์ เวลา 09:00 – 18:00 น.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <span className="font-display-tight num-tabular text-sm font-bold text-slate-900 sm:mr-1">
            {formatThaiMonthYear(viewYear, viewMonth)}
          </span>
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/90 p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="เดือนก่อนหน้า"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:text-slate-900"
            >
              <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M10 3.5L5.5 8L10 12.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="inline-flex h-9 items-center justify-center rounded-lg px-2.5 text-xs font-semibold text-blue-700 transition hover:bg-white"
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="เดือนถัดไป"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:text-slate-900"
            >
              <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M6 3.5L10.5 8L6 12.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Pills + Status Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/70 bg-slate-50/60 px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 1, 2, 3, 4] as const).map((id) => {
            const active = printerFilter === id;
            return (
              <button
                key={String(id)}
                type="button"
                onClick={() => setPrinterFilter(id)}
                className={`num-tabular inline-flex min-h-[34px] items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {id === 'all' ? 'ทุกเครื่อง' : `เครื่อง ${id}`}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            อนุมัติแล้ว
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            รออนุมัติ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            เสร็จสิ้น
          </span>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">กำลังโหลดปฏิทินคิวพิมพ์...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Month Grid */}
          <div className="p-3 sm:p-4 lg:col-span-8 lg:border-r lg:border-slate-200/80">
            <div className="mb-2 grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_HEADERS.map((label, idx) => (
                <div
                  key={label}
                  className={`py-1 text-xs font-bold ${
                    idx === 0 || idx === 6 ? 'text-rose-500/80' : 'text-slate-500'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {cells.map((cell) => {
                const dayItems = itemsByDate.get(cell.dateKey) ?? [];
                const isToday = cell.dateKey === todayStr;
                const isSelected = cell.dateKey === selectedDate;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => handleSelectCell(cell.dateKey, cell.inMonth)}
                    className={`flex min-h-[54px] flex-col items-center justify-between rounded-xl border p-1.5 text-left transition sm:min-h-[82px] sm:items-stretch sm:p-2 ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/90 shadow-xs ring-2 ring-blue-200/80'
                        : cell.isWeekendDay
                          ? 'border-slate-200/60 bg-slate-100/75 text-slate-400 hover:border-slate-300'
                          : 'border-slate-200/75 bg-white/90 hover:border-blue-300 hover:bg-blue-50/30'
                    } ${!cell.inMonth ? 'opacity-45' : ''}`}
                  >
                    <div className="flex w-full items-center justify-center sm:justify-between">
                      <span
                        className={`num-tabular inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          isToday
                            ? 'bg-blue-600 text-white'
                            : isSelected
                              ? 'text-blue-700'
                              : cell.isWeekendDay
                                ? 'text-slate-400'
                                : 'text-slate-700'
                        }`}
                      >
                        {cell.day}
                      </span>

                      {dayItems.length > 0 && (
                        <span className="num-tabular hidden rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] leading-none font-bold text-slate-600 sm:inline-block">
                          {dayItems.length}
                        </span>
                      )}
                    </div>

                    {/* Mobile compact status dots */}
                    {dayItems.length > 0 && (
                      <div className="mt-1 flex items-center justify-center gap-0.5 sm:hidden">
                        {dayItems.slice(0, 3).map((ev) => (
                          <span
                            key={ev.id}
                            className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[ev.status].dot}`}
                          />
                        ))}
                        {dayItems.length > 3 && (
                          <span className="num-tabular text-[9px] leading-none font-bold text-slate-500">
                            +
                          </span>
                        )}
                      </div>
                    )}

                    {/* Desktop & tablet inline event chips */}
                    {dayItems.length > 0 && (
                      <div className="mt-1 hidden w-full space-y-1 sm:block">
                        {dayItems.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`truncate rounded-md border px-1.5 py-0.5 text-[10px] leading-tight font-semibold ${STATUS_STYLE[ev.status].chip}`}
                          >
                            {ev.startHHMM ? `${ev.startHHMM} ` : ''}
                            {ev.project_title}
                          </div>
                        ))}
                        {dayItems.length > 2 && (
                          <p className="num-tabular px-1 text-[10px] font-semibold text-slate-500">
                            +{dayItems.length - 2} รายการ
                          </p>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Schedule Panel */}
          <div className="flex flex-col justify-between gap-4 border-t border-slate-200/80 bg-slate-50/50 p-4 sm:p-5 lg:col-span-4 lg:border-t-0">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-blue-600">รายการคิวประจำวัน</p>
                  <h3 className="font-display-tight mt-0.5 text-sm font-bold text-slate-900">
                    {formatThaiFullDate(selectedDate)}
                  </h3>
                </div>
                <span className="num-tabular shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                  {selectedDayItems.length} คิว
                </span>
              </div>

              {selectedIsWeekend ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 text-center text-xs font-medium text-slate-500">
                  วันเสาร์และวันอาทิตย์ปิดรับจองคิว
                </div>
              ) : selectedDayItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white/75 p-6 text-center">
                  <p className="text-xs font-semibold text-slate-700">ยังไม่มีคิวพิมพ์ในวันนี้</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    ช่วงเวลา 09:00 – 18:00 น. ยังว่างสามารถส่งคำขอจองได้
                  </p>
                </div>
              ) : (
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-0.5">
                  {selectedDayItems.map((ev) => {
                    const st = STATUS_STYLE[ev.status];
                    const timeLabel =
                      formatTimeRangeThai(ev.startHHMM, ev.endHHMM) ||
                      (ev.estimated_minutes ? `ประมาณ ${ev.estimated_minutes} นาที` : 'รอครูประเมินเวลา');

                    return (
                      <div
                        key={ev.id}
                        className="space-y-2 rounded-2xl border border-slate-200/85 bg-white p-3.5 shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="num-tabular inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                            <ClockIcon className="h-3.5 w-3.5 text-blue-600" />
                            <span>{timeLabel}</span>
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                          >
                            {st.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900">{ev.project_title}</p>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              ev.print_mode === 'teacher'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-sky-200 bg-sky-50 text-sky-700'
                            }`}
                          >
                            {ev.print_mode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์เอง'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-slate-600">
                          <span className="truncate">
                            {ev.student_name}{' '}
                            <span className="text-slate-400">• {ev.student_class}</span>
                          </span>
                          <span className="num-tabular inline-flex items-center gap-1 font-semibold text-blue-700">
                            <PrinterIcon className="h-3.5 w-3.5" />
                            <span>{ev.printer_id ? `เครื่อง ${ev.printer_id}` : 'รอจัดสรร'}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {canBookSelectedDay && (
              <Link
                to={`/book?date=${selectedDate}`}
                className="lab-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                <CalendarIcon className="h-4 w-4" />
                <span>จองคิววันนี้</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
