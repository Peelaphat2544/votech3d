import { BookingForm } from '../components/booking/BookingForm';
import { useActiveTerm } from '../hooks/useActiveTerm';

export function BookPage() {
  const { activeTerm, loading } = useActiveTerm();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm font-medium text-slate-500">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
        <span>กำลังโหลด...</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <BookingForm activeTerm={activeTerm} />
    </div>
  );
}
