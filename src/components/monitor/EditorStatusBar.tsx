import { MAX_PRINTERS } from '../../lib/printerConstants';

interface EditorStatusBarProps {
  onlineCount: number;
  totalCount: number;
  printingCount: number;
  offlineCount: number;
  lastSyncText: string;
}

export function EditorStatusBar({
  onlineCount,
  totalCount,
  printingCount,
  offlineCount,
  lastSyncText,
}: EditorStatusBarProps) {
  return (
    <footer className="ue-panel-header ue-mono flex h-6 items-center justify-between border-t border-[var(--ue-border)] px-3 text-[11px] text-[var(--ue-text-muted)]">
      <div className="flex items-center gap-3">
        <span>
          ออนไลน์ {onlineCount} / {totalCount} (สูงสุด {MAX_PRINTERS})
        </span>
        <span>กำลังพิมพ์ {printingCount}</span>
        <span>ขาดการเชื่อมต่อ {offlineCount}</span>
      </div>
      <div>ซิงค์ล่าสุด: {lastSyncText}</div>
    </footer>
  );
}
