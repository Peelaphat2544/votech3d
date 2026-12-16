import { Terminal } from 'lucide-react';
import type { PublicQueueItem } from '../../types/database';
import type { ConsoleTabId } from '../../hooks/useMonitorLayout';

export interface EditorLogEntry {
  id: string;
  time: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

interface ConsoleDockPanelProps {
  activeTab: ConsoleTabId;
  logs: EditorLogEntry[];
  queue: PublicQueueItem[];
  onSelectTab: (tab: ConsoleTabId) => void;
  onClearLogs: () => void;
}

export function ConsoleDockPanel({
  activeTab,
  logs,
  queue,
  onSelectTab,
  onClearLogs,
}: ConsoleDockPanelProps) {
  const activeQueue = queue.filter((q) => q.status === 'pending' || q.status === 'approved');
  const historyQueue = queue.filter((q) => q.status === 'completed' || q.status === 'rejected');

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="ue-panel-header flex items-center justify-between px-2">
        <div className="flex items-center gap-1">
          <Terminal size={13} className="mr-1 text-[var(--ue-text-muted)]" />
          {(
            [
              { id: 'events', label: `Event Log (${logs.length})` },
              { id: 'queue', label: `Job Queue (${activeQueue.length})` },
              { id: 'history', label: `History (${historyQueue.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`ue-focus-ring border-b-2 px-2.5 py-1 text-[11px] font-semibold ${
                activeTab === tab.id
                  ? 'border-[var(--ue-accent)] text-[var(--ue-text-primary)]'
                  : 'border-transparent text-[var(--ue-text-muted)] hover:text-[var(--ue-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'events' && (
          <button type="button" onClick={onClearLogs} className="ue-btn py-0.5 text-[11px]">
            ล้างบันทึก
          </button>
        )}
      </div>

      <div className="ue-scrollbar ue-mono flex-1 overflow-y-auto bg-[var(--ue-bg-surface)] p-2 text-[11px]">
        {activeTab === 'events' &&
          (logs.length === 0 ? (
            <div className="text-[var(--ue-text-muted)]">ยังไม่มีบันทึกเหตุการณ์</div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className={`py-0.5 ${
                  entry.level === 'error'
                    ? 'text-red-400'
                    : entry.level === 'warn'
                      ? 'text-amber-400'
                      : 'text-[var(--ue-text-primary)]'
                }`}
              >
                <span className="text-[var(--ue-text-muted)]">[{entry.time}]</span> {entry.message}
              </div>
            ))
          ))}

        {activeTab === 'queue' &&
          (activeQueue.length === 0 ? (
            <div className="text-[var(--ue-text-muted)]">ไม่มีคิวรอดำเนินการ</div>
          ) : (
            activeQueue.slice(0, 30).map((q) => (
              <div key={q.booking_id} className="flex justify-between py-0.5">
                <span className="truncate">
                  [{q.status.toUpperCase()}] {q.project_title} • {q.student_name}
                </span>
                <span className="text-[var(--ue-text-muted)]">
                  {q.printer_id ? `#${q.printer_id}` : 'รอจัดสรร'}
                </span>
              </div>
            ))
          ))}

        {activeTab === 'history' &&
          (historyQueue.length === 0 ? (
            <div className="text-[var(--ue-text-muted)]">ไม่มีประวัติล่าสุด</div>
          ) : (
            historyQueue.slice(0, 30).map((q) => (
              <div key={q.booking_id} className="flex justify-between py-0.5">
                <span className="truncate">
                  [{q.status.toUpperCase()}] {q.project_title} • {q.student_name}
                </span>
                <span className="text-[var(--ue-text-muted)]">
                  {q.printer_id ? `#${q.printer_id}` : '-'}
                </span>
              </div>
            ))
          ))}
      </div>
    </div>
  );
}
