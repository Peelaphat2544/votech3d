import { useMemo, useState, type MouseEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Layers } from 'lucide-react';
import type { Printer } from '../../types/database';
import {
  EDITOR_STATUS_META,
  MAX_PRINTERS,
  resolveEditorPrinterStatus,
} from '../../lib/printerConstants';
import { StatusIndicator } from './StatusIndicator';

type GroupByMode = 'none' | 'status' | 'model';

interface HierarchyPanelProps {
  printers: Printer[];
  selectedIds: number[];
  primarySelectedId: number | null;
  searchQuery: string;
  renamingId: number | null;
  onSelect: (id: number, multi: boolean) => void;
  onFocusPrinter: (id: number) => void;
  onStartRename: (id: number) => void;
  onCommitRename: (id: number, newName: string) => void;
  onCancelRename: () => void;
  onReorder: (id: number, direction: 'up' | 'down') => void;
  onDeletePrinter: (printer: Printer) => void;
}

export function HierarchyPanel({
  printers,
  selectedIds,
  primarySelectedId,
  searchQuery,
  renamingId,
  onSelect,
  onFocusPrinter,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onReorder,
  onDeletePrinter,
}: HierarchyPanelProps) {
  const [groupBy, setGroupBy] = useState<GroupByMode>('none');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [renameDraft, setRenameDraft] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    printer: Printer;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return printers;
    return printers.filter((p) =>
      `${p.display_name || p.name} ${p.model || ''} ${p.tier_label}`
        .toLowerCase()
        .includes(q)
    );
  }, [printers, searchQuery]);

  const grouped = useMemo(() => {
    if (groupBy === 'none') {
      return [{ key: 'all', label: `เครื่องพิมพ์ทั้งหมด (${filtered.length}/${MAX_PRINTERS})`, items: filtered }];
    }
    const map = new Map<string, Printer[]>();
    for (const p of filtered) {
      const k =
        groupBy === 'status'
          ? EDITOR_STATUS_META[resolveEditorPrinterStatus(p)].label
          : p.model?.trim() || 'Bambu Lab';
      const arr = map.get(k) ?? [];
      arr.push(p);
      map.set(k, arr);
    }
    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      label: `${key} (${items.length})`,
      items,
    }));
  }, [filtered, groupBy]);

  function handleContextMenu(e: MouseEvent, printer: Printer) {
    e.preventDefault();
    onSelect(printer.id, false);
    setContextMenu({ x: e.clientX, y: e.clientY, printer });
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      onClick={() => setContextMenu(null)}
    >
      <div className="ue-panel-header flex items-center justify-between px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
          <Layers size={13} aria-hidden="true" />
          <span>Hierarchy</span>
        </div>
        <select
          value={groupBy}
          onChange={(e) => setGroupBy(e.target.value as GroupByMode)}
          aria-label="จัดกลุ่มเครื่องพิมพ์"
          className="ue-input py-0.5 text-[11px]"
        >
          <option value="none">เรียงตามลำดับ</option>
          <option value="status">กลุ่มตามสถานะ</option>
          <option value="model">กลุ่มตามรุ่น</option>
        </select>
      </div>

      <div className="ue-scrollbar flex-1 overflow-y-auto py-1">
        {grouped.map((group) => {
          const isCollapsed = Boolean(collapsedGroups[group.key]);
          return (
            <div key={group.key}>
              <button
                type="button"
                onClick={() =>
                  setCollapsedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                }
                className="flex w-full items-center gap-1 px-2 py-1 text-left text-[11px] font-semibold text-[var(--ue-text-muted)] hover:bg-[var(--ue-bg-hover)]"
              >
                {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <span className="truncate">{group.label}</span>
              </button>

              {!isCollapsed &&
                group.items.map((printer, idx) => {
                  const isSelected = selectedIds.includes(printer.id);
                  const isPrimary = primarySelectedId === printer.id;
                  const visualStatus = resolveEditorPrinterStatus(printer);
                  const displayName = printer.display_name?.trim() || printer.name;

                  return (
                    <div
                      key={printer.id}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => onSelect(printer.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                      onDoubleClick={() => onFocusPrinter(printer.id)}
                      onContextMenu={(e) => handleContextMenu(e, printer)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onSelect(printer.id, false);
                      }}
                      className={`ue-focus-ring group flex items-center justify-between gap-1.5 px-3 py-1 text-[12px] ${
                        isPrimary
                          ? 'bg-[var(--ue-accent)] text-white'
                          : isSelected
                            ? 'bg-[var(--ue-accent-soft)]'
                            : 'hover:bg-[var(--ue-bg-hover)]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <StatusIndicator status={visualStatus} compact />
                        {renamingId === printer.id ? (
                          <input
                            type="text"
                            autoFocus
                            defaultValue={displayName}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => {
                              const val = renameDraft.trim();
                              if (val) onCommitRename(printer.id, val);
                              else onCancelRename();
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                const val = (e.currentTarget.value || '').trim();
                                if (val) onCommitRename(printer.id, val);
                                else onCancelRename();
                              } else if (e.key === 'Escape') {
                                onCancelRename();
                              }
                            }}
                            className="ue-input w-full py-0 text-[12px]"
                          />
                        ) : (
                          <span className="truncate">{displayName}</span>
                        )}
                      </div>

                      {groupBy === 'none' && (
                        <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorder(printer.id, 'up');
                            }}
                            aria-label={`เลื่อน ${displayName} ขึ้น`}
                            className="rounded-[2px] p-0.5 hover:bg-black/20 disabled:opacity-30"
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === group.items.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorder(printer.id, 'down');
                            }}
                            aria-label={`เลื่อน ${displayName} ลง`}
                            className="rounded-[2px] p-0.5 hover:bg-black/20 disabled:opacity-30"
                          >
                            <ArrowDown size={11} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>

      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="ue-surface fixed z-50 min-w-[160px] py-1 shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              onFocusPrinter(contextMenu.printer.id);
              setContextMenu(null);
            }}
            className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
          >
            โฟกัสเครื่องนี้
          </button>
          <button
            type="button"
            onClick={() => {
              setRenameDraft(contextMenu.printer.display_name || contextMenu.printer.name);
              onStartRename(contextMenu.printer.id);
              setContextMenu(null);
            }}
            className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
          >
            เปลี่ยนชื่อ (F2)
          </button>
          <button
            type="button"
            onClick={() => {
              onDeletePrinter(contextMenu.printer);
              setContextMenu(null);
            }}
            className="block w-full px-3 py-1.5 text-left text-[12px] text-red-400 hover:bg-red-600 hover:text-white"
          >
            ลบเครื่องพิมพ์ (Del)
          </button>
        </div>
      )}
    </div>
  );
}
