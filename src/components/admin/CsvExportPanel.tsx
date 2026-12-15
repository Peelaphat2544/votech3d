import { useState } from 'react';
import {
  buildThaiCsvContent,
  buildUsageLogsThaiCsvContent,
  downloadCsvFile,
  filterBookingsForCsv,
  filterUsageLogsForCsv,
} from '../../lib/csvExport';
import {
  FILAMENT_TYPE_OPTIONS,
  type AcademicTerm,
  type Booking,
  type CsvFilterOptions,
  type UsageLog,
} from '../../types/database';
import { CsvExportIcon, DownloadIcon } from '../icons/SvgIcons';

interface CsvExportPanelProps {
  bookings: Booking[];
  usageLogs: UsageLog[];
  terms: AcademicTerm[];
}

export function CsvExportPanel({ bookings, usageLogs, terms }: CsvExportPanelProps) {
  const [source, setSource] = useState<'usage_logs' | 'bookings'>('usage_logs');
  const [filters, setFilters] = useState<CsvFilterOptions>({});

  const filteredUsageLogs = filterUsageLogsForCsv(usageLogs, filters);
  const filteredBookings = filterBookingsForCsv(bookings, filters);
  const activeCount = source === 'usage_logs' ? filteredUsageLogs.length : filteredBookings.length;

  function handleExport() {
    const dateTag = new Date().toISOString().slice(0, 10);
    if (source === 'usage_logs') {
      const csv = buildUsageLogsThaiCsvContent(filteredUsageLogs, terms);
      downloadCsvFile(csv, `votech-3d-usage-logs-${dateTag}.csv`);
      return;
    }

    const csv = buildThaiCsvContent(filteredBookings, terms);
    downloadCsvFile(csv, `votech-3d-bookings-${dateTag}.csv`);
  }

  return (
    <div className="lab-card space-y-5 rounded-2xl p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
            <CsvExportIcon className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">ส่งออกรายงาน CSV</h3>
            <p className="text-xs text-slate-500">
              รองรับสถิติการใช้งานถาวรรายภาคเรียนและรายการคิวปัจจุบัน พร้อมตัวกรองครบถ้วน
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
          <button
            type="button"
            onClick={() => setSource('usage_logs')}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              source === 'usage_logs'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สถิติถาวรรายภาคเรียน
          </button>
          <button
            type="button"
            onClick={() => setSource('bookings')}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              source === 'bookings'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            คิวงานปัจจุบัน
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select
          value={filters.termId ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, termId: e.target.value || undefined }))}
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        >
          <option value="">ทุกภาคเรียน</option>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={filters.studentQuery ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, studentQuery: e.target.value }))}
          placeholder="ชื่อ / อีเมลนักเรียน"
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        />

        <input
          type="text"
          value={filters.classQuery ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, classQuery: e.target.value }))}
          placeholder="ชั้น / ห้อง เช่น ม.5/1"
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        />

        <input
          type="text"
          value={filters.teacherQuery ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, teacherQuery: e.target.value }))}
          placeholder="ชื่อหรืออีเมลครูผู้รับผิดชอบ"
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        />

        <select
          value={filters.printerId ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, printerId: e.target.value || undefined }))}
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        >
          <option value="">ทุกเครื่องพิมพ์</option>
          <option value="1">เครื่องที่ 1</option>
          <option value="2">เครื่องที่ 2</option>
          <option value="3">เครื่องที่ 3</option>
          <option value="4">เครื่องที่ 4</option>
        </select>

        <select
          value={filters.filamentQuery ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, filamentQuery: e.target.value || undefined }))}
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        >
          <option value="">ทุกชนิดเส้นพลาสติก</option>
          {FILAMENT_TYPE_OPTIONS.map((typeOption) => (
            <option key={typeOption} value={typeOption}>
              {typeOption}
            </option>
          ))}
        </select>

        <select
          value={filters.statusFilter ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, statusFilter: e.target.value || undefined }))}
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        >
          <option value="">ทุกสถานะ</option>
          <option value="pending">รออนุมัติ</option>
          <option value="approved">อนุมัติแล้ว</option>
          <option value="completed">เสร็จสิ้น</option>
          <option value="rejected">ไม่อนุมัติ</option>
          {source === 'usage_logs' && <option value="cancelled">ยกเลิก</option>}
        </select>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200/80 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <span className="num-tabular text-xs font-semibold text-slate-600">
          พบ {activeCount} รายการ
        </span>
        <button
          type="button"
          onClick={handleExport}
          disabled={activeCount === 0}
          className="lab-btn-primary group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          <DownloadIcon className="h-4 w-4" />
          <span className="num-tabular">
            {source === 'usage_logs'
              ? `ดาวน์โหลดสถิติ CSV • ${activeCount} รายการ`
              : `ดาวน์โหลดคิว CSV • ${activeCount} รายการ`}
          </span>
        </button>
      </div>
    </div>
  );
}
