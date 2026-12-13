import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Printer } from '../types/database';

export function usePrinters() {
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchPrinters() {
    const { data } = await supabase.from('printers').select('*').order('id', { ascending: true });
    setPrinters((data as Printer[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    fetchPrinters();
    const channel = supabase
      .channel('realtime-printers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'printers' }, () => {
        fetchPrinters();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { printers, loading, refresh: fetchPrinters };
}
