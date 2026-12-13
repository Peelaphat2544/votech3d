import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { AcademicTerm } from '../types/database';

export function useActiveTerm() {
  const [activeTerm, setActiveTerm] = useState<AcademicTerm | null>(null);
  const [loading, setLoading] = useState(true);

  async function fetchActiveTerm() {
    const { data } = await supabase
      .from('academic_terms')
      .select('*')
      .eq('is_active', true)
      .maybeSingle();
    setActiveTerm((data as AcademicTerm) ?? null);
    setLoading(false);
  }

  useEffect(() => {
    fetchActiveTerm();
    const channel = supabase
      .channel('realtime-active-term')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'academic_terms' }, () => {
        fetchActiveTerm();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return {
    activeTerm,
    isBookingOpen: true,
    loading,
    refresh: fetchActiveTerm,
  };
}
