import { BookingForm } from '../components/booking/BookingForm';
import { useActiveTerm } from '../hooks/useActiveTerm';

export function BookPage() {
  const { activeTerm } = useActiveTerm();

  return (
    <div className="mx-auto max-w-3xl">
      <BookingForm activeTerm={activeTerm} />
    </div>
  );
}
