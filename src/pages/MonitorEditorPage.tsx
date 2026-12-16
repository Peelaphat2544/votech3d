import { useCallback, useEffect, useMemo, useState } from 'react';
import '../styles/unity-editor.css';
import { supabase } from '../lib/supabase';
import { usePrinters } from '../hooks/usePrinters';
import { usePublicQueue } from '../hooks/useQueue';
import { useMonitorLayout } from '../hooks/useMonitorLayout';
import {
  canAddPrinter,
  canDeletePrinter,
  resolveEditorPrinterStatus,
} from '../lib/printerConstants';
import type { Printer } from '../types/database';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EditorMenuBar } from '../components/monitor/EditorMenuBar';
import { EditorToolbar } from '../components/monitor/EditorToolbar';
import { DockWorkspace } from '../components/monitor/DockWorkspace';
import { HierarchyPanel } from '../components/monitor/HierarchyPanel';
import { SceneGridView } from '../components/monitor/SceneGridView';
import { InspectorPanel } from '../components/monitor/InspectorPanel';
import {
  ConsoleDockPanel,
  type EditorLogEntry,
} from '../components/monitor/ConsoleDockPanel';
import { EditorStatusBar } from '../components/monitor/EditorStatusBar';
import { AddPrinterModal } from '../components/monitor/AddPrinterModal';

export default function MonitorEditorPage() {
  const {
    layout,
    setGridMode,
    toggleTheme,
    setLeftWidth,
    setRightWidth,
    setBottomHeight,
    toggleLeftPanel,
    toggleRightPanel,
    toggleBottomPanel,
    setActiveConsoleTab,
    resetLayout,
  } = useMonitorLayout();

  const [syncPaused, setSyncPaused] = useState(false);
  const { printers, refresh } = usePrinters(syncPaused);
  const { queue } = usePublicQueue();

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [deletingPrinter, setDeletingPrinter] = useState<Printer | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [lastSyncText, setLastSyncText] = useState('-');
  const [logs, setLogs] = useState<EditorLogEntry[]>([
    {
      id: 'init',
      time: new Date().toLocaleTimeString('th-TH'),
      level: 'info',
      message: 'เปิดใช้งาน Votech 3D Unity Monitor Workspace',
    },
  ]);

  const appendLog = useCallback((level: EditorLogEntry['level'], message: string) => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        time: new Date().toLocaleTimeString('th-TH'),
        level,
        message,
      },
      ...prev.slice(0, 199),
    ]);
  }, []);

  useEffect(() => {
    if (printers.length > 0) {
      setLastSyncText(new Date().toLocaleTimeString('th-TH'));
      if (selectedIds.length === 0) {
        setSelectedIds([printers[0].id]);
      }
    }
  }, [printers, selectedIds.length]);

  const primarySelectedId = selectedIds[0] ?? null;
  const primaryPrinter = useMemo(
    () => printers.find((p) => p.id === primarySelectedId) ?? null,
    [printers, primarySelectedId]
  );

  const addCheck = canAddPrinter(printers.length);
  const deleteCheck = primaryPrinter
    ? canDeletePrinter(printers.length, primaryPrinter)
    : { allowed: false, reason: 'กรุณาเลือกเครื่องพิมพ์ที่ต้องการลบ' };

  const handleSelect = useCallback((id: number, multi: boolean) => {
    setSelectedIds((prev) => {
      if (!multi) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  const handleFocusPrinter = useCallback(
    (id: number) => {
      setSelectedIds([id]);
      setGridMode('focus');
    },
    [setGridMode]
  );

  const handleAddPrinterSubmit = useCallback(
    async (payload: {
      displayName: string;
      model: string;
      tierLabel: string;
      lanIp: string;
      enabled: boolean;
    }) => {
      const nextOrder =
        printers.reduce((max, p) => Math.max(max, p.order_index ?? p.id), 0) + 1;

      const { error } = await supabase.from('printers').insert({
        name: payload.displayName,
        display_name: payload.displayName,
        model: payload.model,
        tier_label: payload.tierLabel,
        order_index: nextOrder,
        enabled: payload.enabled,
        status: 'available',
        connection_info: payload.lanIp ? { lan_ip: payload.lanIp } : {},
      });

      if (error) {
        appendLog('error', `เพิ่มเครื่องพิมพ์ไม่สำเร็จ: ${error.message}`);
        throw new Error(error.message);
      }

      appendLog('info', `เพิ่มเครื่องพิมพ์ "${payload.displayName}" เรียบร้อยแล้ว`);
      await refresh();
    },
    [appendLog, printers, refresh]
  );

  const handleSavePrinter = useCallback(
    async (printerId: number, updates: Partial<Printer>) => {
      const { error } = await supabase.from('printers').update(updates).eq('id', printerId);
      if (error) {
        appendLog('error', `บันทึกข้อมูลเครื่อง #${printerId} ไม่สำเร็จ: ${error.message}`);
        return;
      }
      appendLog('info', `บันทึกการตั้งค่าเครื่อง #${printerId} เรียบร้อยแล้ว`);
      await refresh();
    },
    [appendLog, refresh]
  );

  const handleCommitRename = useCallback(
    async (id: number, newName: string) => {
      setRenamingId(null);
      await handleSavePrinter(id, { name: newName, display_name: newName });
    },
    [handleSavePrinter]
  );

  const handleReorder = useCallback(
    async (id: number, direction: 'up' | 'down') => {
      const idx = printers.findIndex((p) => p.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= printers.length) return;

      const a = printers[idx];
      const b = printers[swapIdx];
      const orderA = a.order_index ?? idx + 1;
      const orderB = b.order_index ?? swapIdx + 1;

      await Promise.all([
        supabase.from('printers').update({ order_index: orderB }).eq('id', a.id),
        supabase.from('printers').update({ order_index: orderA }).eq('id', b.id),
      ]);
      await refresh();
    },
    [printers, refresh]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingPrinter) return;
    setDeletingBusy(true);
    try {
      const { error } = await supabase.from('printers').delete().eq('id', deletingPrinter.id);
      if (error) {
        appendLog('error', `ลบเครื่องพิมพ์ไม่สำเร็จ: ${error.message}`);
        return;
      }
      appendLog(
        'warn',
        `ลบเครื่องพิมพ์ "${deletingPrinter.display_name || deletingPrinter.name}" เรียบร้อยแล้ว`
      );
      setSelectedIds((prev) => prev.filter((id) => id !== deletingPrinter.id));
      setDeletingPrinter(null);
      await refresh();
    } finally {
      setDeletingBusy(false);
    }
  }, [appendLog, deletingPrinter, refresh]);

  // Keyboard shortcuts: Ctrl+N, F2, Delete (ignored inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (addCheck.allowed) setAddOpen(true);
      } else if (e.key === 'F2' && primaryPrinter) {
        e.preventDefault();
        setRenamingId(primaryPrinter.id);
      } else if (e.key === 'Delete' && primaryPrinter && deleteCheck.allowed) {
        e.preventDefault();
        setDeletingPrinter(primaryPrinter);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addCheck.allowed, deleteCheck.allowed, primaryPrinter]);

  const counts = useMemo(() => {
    let printing = 0;
    let offline = 0;
    for (const p of printers) {
      const st = resolveEditorPrinterStatus(p);
      if (st === 'printing') printing += 1;
      if (st === 'offline') offline += 1;
    }
    return {
      total: printers.length,
      online: printers.length - offline,
      printing,
      offline,
    };
  }, [printers]);

  const visibleGridPrinters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return printers;
    return printers.filter((p) =>
      `${p.display_name || p.name} ${p.model || ''} ${p.tier_label}`
        .toLowerCase()
        .includes(q)
    );
  }, [printers, searchQuery]);

  return (
    <div
      data-theme={layout.theme}
      className="unity-editor-root flex h-[calc(100vh-4.5rem)] min-h-[540px] flex-col overflow-hidden rounded-[4px] border border-[var(--ue-border)]"
    >
      <EditorMenuBar
        theme={layout.theme}
        onToggleTheme={toggleTheme}
        onAddPrinter={() => setAddOpen(true)}
        canAdd={addCheck.allowed}
        onRefresh={() => void refresh()}
        onResetLayout={resetLayout}
        onSetGridMode={setGridMode}
        onToggleLeft={toggleLeftPanel}
        onToggleRight={toggleRightPanel}
        onToggleBottom={toggleBottomPanel}
      />

      <EditorToolbar
        printerCount={printers.length}
        canAdd={addCheck.allowed}
        addDisabledReason={addCheck.reason}
        canDelete={deleteCheck.allowed}
        deleteDisabledReason={deleteCheck.reason}
        gridMode={layout.gridMode}
        syncPaused={syncPaused}
        searchQuery={searchQuery}
        onAddPrinter={() => setAddOpen(true)}
        onDeleteSelected={() => {
          if (primaryPrinter && deleteCheck.allowed) setDeletingPrinter(primaryPrinter);
        }}
        onRefresh={() => void refresh()}
        onSetGridMode={setGridMode}
        onToggleSyncPaused={() => setSyncPaused((p) => !p)}
        onSearchChange={setSearchQuery}
      />

      <DockWorkspace
        layout={layout}
        onResizeLeft={setLeftWidth}
        onResizeRight={setRightWidth}
        onResizeBottom={setBottomHeight}
        leftPane={
          <HierarchyPanel
            printers={printers}
            selectedIds={selectedIds}
            primarySelectedId={primarySelectedId}
            searchQuery={searchQuery}
            renamingId={renamingId}
            onSelect={handleSelect}
            onFocusPrinter={handleFocusPrinter}
            onStartRename={setRenamingId}
            onCommitRename={(id, name) => void handleCommitRename(id, name)}
            onCancelRename={() => setRenamingId(null)}
            onReorder={(id, dir) => void handleReorder(id, dir)}
            onDeletePrinter={(p) => {
              const check = canDeletePrinter(printers.length, p);
              if (check.allowed) setDeletingPrinter(p);
              else appendLog('warn', check.reason ?? 'ไม่สามารถลบเครื่องพิมพ์ได้');
            }}
          />
        }
        centerPane={
          <SceneGridView
            printers={visibleGridPrinters}
            gridMode={layout.gridMode}
            selectedIds={selectedIds}
            focusedPrinter={primaryPrinter}
            onSelect={handleSelect}
            onFocus={handleFocusPrinter}
            onExitFocus={() => setGridMode('4x5')}
          />
        }
        rightPane={
          <InspectorPanel
            printer={primaryPrinter}
            allPrinters={printers}
            onSavePrinter={handleSavePrinter}
          />
        }
        bottomPane={
          <ConsoleDockPanel
            activeTab={layout.activeConsoleTab}
            logs={logs}
            queue={queue}
            onSelectTab={setActiveConsoleTab}
            onClearLogs={() => setLogs([])}
          />
        }
      />

      <EditorStatusBar
        onlineCount={counts.online}
        totalCount={counts.total}
        printingCount={counts.printing}
        offlineCount={counts.offline}
        lastSyncText={lastSyncText}
      />

      <AddPrinterModal
        isOpen={addOpen}
        existingPrinters={printers}
        onClose={() => setAddOpen(false)}
        onSubmit={handleAddPrinterSubmit}
      />

      <ConfirmModal
        isOpen={Boolean(deletingPrinter)}
        title="ยืนยันลบเครื่องพิมพ์"
        message={
          deletingPrinter
            ? `ต้องการลบเครื่องพิมพ์ "${deletingPrinter.display_name || deletingPrinter.name}" ออกจากระบบใช่หรือไม่`
            : ''
        }
        confirmLabel="ยืนยันลบเครื่องพิมพ์"
        variant="danger"
        isLoading={deletingBusy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingPrinter(null)}
      />
    </div>
  );
}
