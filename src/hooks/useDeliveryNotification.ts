import { useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './useAuth';

export function useDeliveryNotification() {
  const { role, myCommercialId } = useAuth();
  const playedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!role) return;

    const channel = supabase
      .channel('orders-delivering-notif')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          const oldStatus = (payload.old as { status?: string } | null)?.status;
          const newRow = payload.new as { id: string; status: string; commercial_id: string | null };

          if (newRow.status !== 'delivering' || oldStatus === 'delivering') return;
          if (playedRef.current.has(newRow.id)) return;

          const isStock = role === 'stock' || role === 'admin' || role === 'assistante_direction';
          const isAssignedCommercial = role === 'commercial' && myCommercialId && newRow.commercial_id === myCommercialId;

          if (!isStock && !isAssignedCommercial) return;

          playedRef.current.add(newRow.id);

          try {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
            osc.start();
            osc.stop(ctx.currentTime + 0.5);
            osc.onended = () => ctx.close();
          } catch {
            // Audio playback not available
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, myCommercialId]);
}
