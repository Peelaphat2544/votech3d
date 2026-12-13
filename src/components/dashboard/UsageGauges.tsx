import type { CSSProperties } from 'react';
import type { Printer, PublicQueueItem } from '../../types/database';

interface UsageGaugesProps {
  printers: Printer[];
  queue: PublicQueueItem[];
}

function DonutGauge({
  percent,
  color,
  trackColor,
  label,
  valueText,
  stagger,
}: {
  percent: number;
  color: string;
  trackColor: string;
  label: string;
  valueText: string;
  stagger: number;
}) {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      style={{ '--stagger': stagger } as CSSProperties}
      className="lab-card lab-card-hover animate-stagger flex flex-col items-center gap-2.5 rounded-2xl p-3.5 text-center sm:flex-row sm:gap-4 sm:p-4 sm:text-left"
    >
      <div className="relative h-14 w-14 shrink-0 sm:h-18 sm:w-18">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 76 76">
          <circle cx="38" cy="38" r={radius} stroke={trackColor} strokeWidth="7" fill="none" />
          <circle
            cx="38"
            cy="38"
            r={radius}
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
        <div className="num-tabular absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-900">
          {valueText}
        </div>
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-slate-500">{label}</p>
        <p className="font-display-tight num-tabular mt-0.5 text-lg font-bold text-slate-900 sm:text-xl">
          {Math.round(clamped)}%
        </p>
      </div>
    </div>
  );
}

export function UsageGauges({ printers, queue }: UsageGaugesProps) {
  const busyPrinters = printers.filter((p) => p.status === 'printing').length;
  const printerPercent = printers.length > 0 ? (busyPrinters / printers.length) * 100 : 0;

  const pendingOrApproved = queue.filter((q) => q.status === 'pending' || q.status === 'approved').length;
  const queuePercent = queue.length > 0 ? (pendingOrApproved / queue.length) * 100 : 0;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      <DonutGauge
        percent={printerPercent}
        color="#2563EB"
        trackColor="#E2E8F0"
        label="กำลังใช้งาน"
        valueText={`${busyPrinters}/${printers.length || 4}`}
        stagger={5}
      />
      <DonutGauge
        percent={queuePercent}
        color="#F59E0B"
        trackColor="#FEF3C7"
        label="คิวรอดำเนินการ"
        valueText={`${pendingOrApproved}`}
        stagger={6}
      />
    </div>
  );
}
