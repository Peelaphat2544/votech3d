import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Booking, PublicQueueItem } from '../types/database';

export function usePublicQueue(termId?: string | null) {
  const [queue, setQueue] = useState<PublicQueueItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchQueue() {
    let query = supabase
      .from('booking_queue_public')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (termId) {
      query = query.or(`term_id.eq.${termId},term_id.is.null`);
    }

    const { data } = await query;
    setQueue((data as PublicQueueItem[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    fetchQueue();

    const channel = supabase
      .channel(`realtime-public-queue-${termId ?? 'all'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'booking_queue_public' },
        () => {
          fetchQueue();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [termId]);

  return { queue, loading, refresh: fetchQueue };
}

export function useMyBookings(userId?: string | null) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchMine() {
    if (!userId) {
      setBookings([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('bookings')
      .select('*')
      .eq('user_id', userId)
      .eq('hidden_by_student', false)
      .order('created_at', { ascending: false });
    setBookings((data as Booking[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    fetchMine();
  }, [userId]);

  return { bookings, loading, refresh: fetchMine };
}
