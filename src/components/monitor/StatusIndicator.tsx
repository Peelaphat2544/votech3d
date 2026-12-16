import { AlertTriangle, Circle, Pause, Play, WifiOff } from 'lucide-react';
import { EDITOR_STATUS_META, type EditorVisualStatus } from '../../lib/printerConstants';

interface StatusIndicatorProps {
  status: EditorVisualStatus;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const meta = EDITOR_STATUS_META[status];
  const iconSize = 13;

  const Icon =
    status === 'printing'
      ? Play
      : status === 'paused'
        ? Pause
        : status === 'error'
          ? AlertTriangle
          : status === 'offline'
            ? WifiOff
            : Circle;

  return (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] font-medium"
      style={{ color: meta.colorVar }}
    >
      <Icon size={iconSize} strokeWidth={2} aria-hidden="true" />
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}
