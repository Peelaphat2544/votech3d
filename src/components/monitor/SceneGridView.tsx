import { memo } from 'react';
import { ArrowLeft, Maximize2, Video } from 'lucide-react';
import type { Printer } from '../../types/database';
import {
  resolveEditorPrinterStatus,
  type GridLayoutMode,
} from '../../lib/printerConstants';
import { StatusIndicator } from './StatusIndicator';

interface PrinterMonitorTileProps {
  printer: Printer;
  selected: boolean;
  onSelect: (id: number, multi: boolean) => void;
  onFocus: (id: number) => void;
}

const PrinterMonitorTile = memo(function PrinterMonitorTile({
  printer,
  selected,
  onSelect,
  onFocus,
}: PrinterMonitorTileProps) {
  const visualStatus = resolveEditorPrinterStatus(printer);
  const displayName = printer.display_name?.trim() || printer.name;
  const pct = Math.max(0, Math.min(100, printer.print_progress ?? 0));

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => onSelect(printer.id, e.ctrlKey || e.metaKey || e.shiftKey)}
      onDoubleClick={() => onFocus(printer.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onSelect(printer.id, false);
      }}
      className={`ue-surface ue-focus-ring flex flex-col justify-between gap-2 p-2.5 text-left transition ${
        visualStatus === 'offline' ? 'opacity-65' : ''
      } ${
        selected
          ? 'border-[var(--ue-accent)] ring-1 ring-[var(--ue-accent)]'
          : 'hover:border-[var(--ue-text-muted)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[12px] font-semibold">{displayName}</div>
          <div className="truncate text-[10px] text-[var(--ue-text-muted)]">
            {printer.model || 'Bambu Lab'} • #{printer.order_index ?? printer.id}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <StatusIndicator status={visualStatus} />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFocus(printer.id);
            }}
            title="โฟกัสเครื่องนี้"
            aria-label={`โฟกัส ${displayName}`}
            className="rounded-[2px] p-0.5 text-[var(--ue-text-muted)] hover:bg-[var(--ue-bg-hover)] hover:text-[var(--ue-text-primary)]"
          >
            <Maximize2 size={11} />
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="truncate text-[var(--ue-text-muted)]">
            {printer.current_gcode_file || printer.tier_label}
          </span>
          <span className="ue-mono font-semibold">{pct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--ue-bg-app)]">
          <div
            className="h-full transition-all"
            style={{
              width: `${pct}%`,
              backgroundColor:
                visualStatus === 'printing'
                  ? 'var(--ue-status-printing)'
                  : visualStatus === 'paused'
                    ? 'var(--ue-status-paused)'
                    : visualStatus === 'error'
                      ? 'var(--ue-status-error)'
                      : 'var(--ue-accent)',
            }}
          />
        </div>
      </div>

      <div className="ue-mono flex items-center justify-between border-t border-[var(--ue-border-subtle)] pt-1.5 text-[10px] text-[var(--ue-text-muted)]">
        <span>
          N:{typeof printer.nozzle_temp === 'number' ? `${Math.round(printer.nozzle_temp)}°` : '--'} / B:
          {typeof printer.bed_temp === 'number' ? `${Math.round(printer.bed_temp)}°` : '--'}
        </span>
        <span>
          {typeof printer.remaining_minutes === 'number' && printer.remaining_minutes > 0
            ? `${printer.remaining_minutes}m`
            : '-'}
        </span>
      </div>
    </div>
  );
});

interface SceneGridViewProps {
  printers: Printer[];
  gridMode: GridLayoutMode;
  selectedIds: number[];
  focusedPrinter: Printer | null;
  onSelect: (id: number, multi: boolean) => void;
  onFocus: (id: number) => void;
  onExitFocus: () => void;
}

export function SceneGridView({
  printers,
  gridMode,
  selectedIds,
  focusedPrinter,
  onSelect,
  onFocus,
  onExitFocus,
}: SceneGridViewProps) {
  if (gridMode === 'focus' && focusedPrinter) {
    const visualStatus = resolveEditorPrinterStatus(focusedPrinter);
    const displayName = focusedPrinter.display_name?.trim() || focusedPrinter.name;
    const pct = Math.max(0, Math.min(100, focusedPrinter.print_progress ?? 0));
    const cameraUrl = focusedPrinter.connection_info?.camera_url;

    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="ue-panel-header flex items-center justify-between px-3 py-1.5">
          <div className="flex items-center gap-2">
            <button type="button" onClick={onExitFocus} className="ue-btn py-0.5 text-[11px]">
              <ArrowLeft size={12} />
              <span>กลับ Grid</span>
            </button>
            <span className="text-[12px] font-semibold">Focus: {displayName}</span>
          </div>
          <StatusIndicator status={visualStatus} />
        </div>

        <div className="ue-scrollbar flex-1 space-y-3 overflow-y-auto p-3">
          <div className="ue-surface flex h-64 items-center justify-center overflow-hidden">
            {cameraUrl ? (
              <img
                src={cameraUrl}
                alt={`กล้อง ${displayName}`}
                loading="lazy"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-1.5 text-[12px] text-[var(--ue-text-muted)]">
                <Video size={22} />
                <span>ยังไม่เชื่อมต่อกล้อง</span>
              </div>
            )}
          </div>

          <div className="ue-surface space-y-2 p-3">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold">
                งานพิมพ์: {focusedPrinter.current_gcode_file || 'ไม่มีงานพิมพ์'}
              </span>
              <span className="ue-mono font-bold">{pct}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-[2px] bg-[var(--ue-bg-app)]">
              <div
                className="h-full bg-[var(--ue-accent)] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="ue-mono flex flex-wrap gap-4 text-[11px] text-[var(--ue-text-muted)]">
              <span>
                หัวฉีด:{' '}
                {typeof focusedPrinter.nozzle_temp === 'number'
                  ? `${focusedPrinter.nozzle_temp.toFixed(1)} °C`
                  : '--.- °C'}
              </span>
              <span>
                ฐานพิมพ์:{' '}
                {typeof focusedPrinter.bed_temp === 'number'
                  ? `${focusedPrinter.bed_temp.toFixed(1)} °C`
                  : '--.- °C'}
              </span>
              <span>
                เวลาที่เหลือ:{' '}
                {typeof focusedPrinter.remaining_minutes === 'number'
                  ? `${focusedPrinter.remaining_minutes} นาที`
                  : '-'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const gridColsClass =
    gridMode === '2x2'
      ? 'grid-cols-1 sm:grid-cols-2'
      : gridMode === '3x3'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : gridMode === '4x5'
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          : 'grid-cols-[repeat(auto-fill,minmax(210px,1fr))]';

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="ue-panel-header flex items-center justify-between px-3 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide">
          Scene / Printer Grid ({printers.length})
        </span>
        <span className="text-[11px] text-[var(--ue-text-muted)]">
          ดับเบิลคลิกการ์ดเพื่อเปิด Focus Mode
        </span>
      </div>

      <div className="ue-scrollbar flex-1 overflow-y-auto p-2.5">
        {printers.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[12px] text-[var(--ue-text-muted)]">
            ไม่พบเครื่องพิมพ์
          </div>
        ) : (
          <div className={`grid gap-2 ${gridColsClass}`}>
            {printers.map((printer) => (
              <PrinterMonitorTile
                key={printer.id}
                printer={printer}
                selected={selectedIds.includes(printer.id)}
                onSelect={onSelect}
                onFocus={onFocus}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
