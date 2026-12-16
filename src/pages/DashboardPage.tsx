import { useMemo, useState } from 'react';
import { HeroBanner } from '../components/dashboard/HeroBanner';
import { MascotGuideCard } from '../components/dashboard/MascotGuideCard';
import { PrinterGrid } from '../components/dashboard/PrinterGrid';
import { UsageGauges } from '../components/dashboard/UsageGauges';
import { ActiveQueueTable } from '../components/dashboard/ActiveQueueTable';
import {
  BookingCalendar,
  mapPublicQueueToCalendarItems,
} from '../components/dashboard/BookingCalendar';
import { StudentGuideSection } from '../components/dashboard/StudentGuideSection';
import { useActiveTerm } from '../hooks/useActiveTerm';
import { usePrinters } from '../hooks/usePrinters';
import { usePublicQueue } from '../hooks/useQueue';
import { hasElapsedBusinessDays } from '../lib/schedule';
import { CalendarIcon, SlicerLayersIcon } from '../components/icons/SvgIcons';

export function DashboardPage() {
  const { activeTerm } = useActiveTerm();
  const { printers } = usePrinters();
  const { queue, loading: queueLoading } = usePublicQueue(activeTerm?.id);
  const [queueView, setQueueView] = useState<'calendar' | 'list'>('calendar');

  const visibleQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.status !== 'rejected' ||
          !hasElapsedBusinessDays(item.rejected_at ?? item.created_at, 5)
      ),
    [queue]
  );

  const calendarItems = useMemo(() => mapPublicQueueToCalendarItems(visibleQueue), [visibleQueue]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <HeroBanner activeTerm={activeTerm} />

      <MascotGuideCard />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl">
            สถานะเครื่องพิมพ์
          </h2>
          <span className="text-xs font-medium text-slate-500 sm:text-sm">
            อัปเดตอัตโนมัติแบบเรียลไทม์
          </span>
        </div>
        <PrinterGrid printers={printers} queue={visibleQueue} />
        <UsageGauges printers={printers} queue={visibleQueue} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl">
            ตารางและคิวพิมพ์
          </h2>
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
            <button
              type="button"
              onClick={() => setQueueView('calendar')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                queueView === 'calendar'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-4 w-4" />
              <span>ปฏิทิน</span>
            </button>
            <button
              type="button"
              onClick={() => setQueueView('list')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                queueView === 'list'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlicerLayersIcon className="h-4 w-4" />
              <span>รายการคิว</span>
            </button>
          </div>
        </div>

        <div key={queueView} className="animate-tab-fade">
          {queueView === 'calendar' ? (
            <BookingCalendar items={calendarItems} loading={queueLoading} showBookCta />
          ) : (
            <ActiveQueueTable queue={visibleQueue} printers={printers} loading={queueLoading} />
          )}
        </div>
      </section>

      <StudentGuideSection />
    </div>
  );
}
