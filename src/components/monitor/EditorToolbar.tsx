import { Pause, Play, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import {
  GRID_LAYOUT_MODES,
  MAX_PRINTERS,
  type GridLayoutMode,
} from '../../lib/printerConstants';

interface EditorToolbarProps {
  printerCount: number;
  canAdd: boolean;
  addDisabledReason?: string;
  canDelete: boolean;
  deleteDisabledReason?: string;
  gridMode: GridLayoutMode;
  syncPaused: boolean;
  searchQuery: string;
  onAddPrinter: () => void;
  onDeleteSelected: () => void;
  onRefresh: () => void;
  onSetGridMode: (mode: GridLayoutMode) => void;
  onToggleSyncPaused: () => void;
  onSearchChange: (q: string) => void;
}

export function EditorToolbar({
  printerCount,
  canAdd,
  addDisabledReason,
  canDelete,
  deleteDisabledReason,
  gridMode,
  syncPaused,
  searchQuery,
  onAddPrinter,
  onDeleteSelected,
  onRefresh,
  onSetGridMode,
  onToggleSyncPaused,
  onSearchChange,
}: EditorToolbarProps) {
  return (
    <div className="ue-panel-header flex flex-wrap items-center justify-between gap-2 px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onAddPrinter}
          disabled={!canAdd}
          title={canAdd ? 'เพิ่มเครื่องพิมพ์ใหม่ (Ctrl+N)' : addDisabledReason}
          aria-label="เพิ่มเครื่องพิมพ์ใหม่"
          className="ue-btn ue-btn-primary"
        >
          <Plus size={14} />
          <span>เพิ่มเครื่อง ({printerCount}/{MAX_PRINTERS})</span>
        </button>

        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={!canDelete}
          title={canDelete ? 'ลบเครื่องพิมพ์ที่เลือก (Delete)' : deleteDisabledReason}
          aria-label="ลบเครื่องพิมพ์ที่เลือก"
          className="ue-btn"
        >
          <Trash2 size={14} />
          <span>ลบ</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          title="รีเฟรชข้อมูลทันที"
          aria-label="รีเฟรชข้อมูลทันที"
          className="ue-btn"
        >
          <RefreshCw size={14} />
          <span className="hidden md:inline">รีเฟรช</span>
        </button>

        <button
          type="button"
          onClick={onToggleSyncPaused}
          title={syncPaused ? 'รับอัปเดตเรียลไทม์ต่อ' : 'หยุดอัปเดตหน้าจอชั่วคราว'}
          aria-label={syncPaused ? 'รับอัปเดตเรียลไทม์ต่อ' : 'หยุดอัปเดตหน้าจอชั่วคราว'}
          className="ue-btn"
        >
          {syncPaused ? <Play size={14} /> : <Pause size={14} />}
          <span className="hidden md:inline">{syncPaused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="โหมดการจัดวางตาราง"
          className="inline-flex items-center rounded-[2px] border border-[var(--ue-border-subtle)] bg-[var(--ue-bg-surface)] p-0.5"
        >
          {GRID_LAYOUT_MODES.map((mode) => {
            const active = gridMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSetGridMode(mode.id)}
                title={mode.description}
                aria-pressed={active}
                className={`ue-focus-ring rounded-[2px] px-2 py-0.5 text-[11px] font-medium transition ${
                  active
                    ? 'bg-[var(--ue-accent)] text-white'
                    : 'text-[var(--ue-text-muted)] hover:text-[var(--ue-text-primary)]'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[var(--ue-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาเครื่องพิมพ์..."
            aria-label="ค้นหาเครื่องพิมพ์"
            className="ue-input w-40 pl-7 sm:w-48"
          />
        </div>
      </div>
    </div>
  );
}
