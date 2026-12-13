import { useState } from 'react';
import { buildThaiCsvContent, downloadCsvFile, filterBookingsForCsv } from '../../lib/csvExport';
import type { AcademicTerm, Booking, CsvFilterOptions } from '../../types/database';
import { CsvExportIcon, DownloadIcon } from '../icons/SvgIcons';

interface CsvExportPanelProps {
  bookings: Booking[];
  terms: AcademicTerm[];
}

export function CsvExportPanel({ bookings, terms }: CsvExportPanelProps) {
  const [filters, setFilters] = useState<CsvFilterOptions>({});
  const filtered = filterBookingsForCsv(bookings, filters);

  function handleExport() {
    const csv = buildThaiCsvContent(filtered, terms);
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadCsvFile(csv, `votech-3d-bookings-${dateTag}.csv`);
  }

  return (
    <div className="lab-card space-y-5 rounded-2xl p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
          <CsvExportIcon className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">ส่งออกรายงาน CSV</h3>
          <p className="text-xs text-slate-500">กรองตามภาคเรียน นักเรียน ชั้นเรียน เครื่องพิมพ์ หรือผู้ดูแล</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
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

        <input
          type="text"
          value={filters.teacherQuery ?? ''}
          onChange={(e) => setFilters((f) => ({ ...f, teacherQuery: e.target.value }))}
          placeholder="อีเมลครูผู้อนุมัติ"
          className="lab-input px-3 py-2 text-sm sm:text-xs"
        />
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200/80 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <span className="num-tabular text-xs font-semibold text-slate-600">พบ {filtered.length} รายการ</span>
        <button
          type="button"
          onClick={handleExport}
          className="lab-btn-primary group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold sm:w-auto"
        >
          <DownloadIcon className="h-4 w-4" />
          <span className="num-tabular">ดาวน์โหลด CSV • {filtered.length} รายการ</span>
        </button>
      </div>
    </div>
  );
}
