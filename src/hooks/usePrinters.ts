import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Printer } from '../types/database';

function sortPrinters(list: Printer[]): Printer[] {
  return [...list].sort((a, b) => {
    const orderDiff = (a.order_index ?? a.id) - (b.order_index ?? b.id);
    return orderDiff !== 0 ? orderDiff : a.id - b.id;
  });
}

export function usePrinters(paused = false) {
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [loading, setLoading] = useState(true);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const fetchPrinters = useCallback(async () => {
    const { data } = await supabase
      .from('printers')
      .select('*')
      .order('order_index', { ascending: true })
      .order('id', { ascending: true });
    setPrinters(sortPrinters((data as Printer[]) ?? []));
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchPrinters();
    const channel = supabase
      .channel('realtime-printers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'printers' }, (payload) => {
        if (pausedRef.current) return;

        if (payload.eventType === 'INSERT' && payload.new) {
          const inserted = payload.new as Printer;
          setPrinters((prev) =>
            sortPrinters([...prev.filter((p) => p.id !== inserted.id), inserted])
          );
          return;
        }

        if (payload.eventType === 'UPDATE' && payload.new) {
          const updated = payload.new as Printer;
          setPrinters((prev) =>
            sortPrinters(prev.map((p) => (p.id === updated.id ? updated : p)))
          );
          return;
        }

        if (payload.eventType === 'DELETE' && payload.old) {
          const removedId = (payload.old as Partial<Printer>).id;
          if (typeof removedId === 'number') {
            setPrinters((prev) => prev.filter((p) => p.id !== removedId));
          }
          return;
        }

        void fetchPrinters();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPrinters]);

  return { printers, loading, refresh: fetchPrinters };
}
