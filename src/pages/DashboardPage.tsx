import { HeroBanner } from '../components/dashboard/HeroBanner';
import { PrinterGrid } from '../components/dashboard/PrinterGrid';
import { UsageGauges } from '../components/dashboard/UsageGauges';
import { ActiveQueueTable } from '../components/dashboard/ActiveQueueTable';
import { StudentGuideSection } from '../components/dashboard/StudentGuideSection';
import { useActiveTerm } from '../hooks/useActiveTerm';
import { usePrinters } from '../hooks/usePrinters';
import { usePublicQueue } from '../hooks/useQueue';

export function DashboardPage() {
  const { activeTerm } = useActiveTerm();
  const { printers } = usePrinters();
  const { queue, loading: queueLoading } = usePublicQueue(activeTerm?.id);

  return (
    <div className="space-y-6 sm:space-y-8">
      <HeroBanner activeTerm={activeTerm} />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display-tight text-lg font-bold text-slate-900">สถานะเครื่องพิมพ์</h2>
          <span className="text-xs font-medium text-slate-500">อัปเดตอัตโนมัติแบบเรียลไทม์</span>
        </div>
        <PrinterGrid printers={printers} queue={queue} />
        <UsageGauges printers={printers} queue={queue} />
      </section>

      <ActiveQueueTable queue={queue} loading={queueLoading} />

      <StudentGuideSection />
    </div>
  );
}
