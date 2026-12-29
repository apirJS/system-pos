import { useState } from 'react';
import { Barber } from '../types';
import { BARBER_CACHE_STORE, openSecureDB, safeAddToQueue } from '../utils/storageEngine';
import type { ShopDataActions } from './shopDataTypes';

export function useShopBarbers({ isOnline, notify, loadQueueCounts, triggerManualSync }: ShopDataActions) {
  const [barbers, setBarbers] = useState<Barber[]>([]);

  const fetchBarbers = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('../lib/supabaseClient');
        const { data, error } = await supabase
          .from('barbers')
          .select('*');

        if (error) throw error;
        if (data) {
          // Save to IndexedDB
          const tx = db.transaction(BARBER_CACHE_STORE, 'readwrite');
          const store = tx.objectStore(BARBER_CACHE_STORE);

          await store.clear();
          for (const t of data) {
            await store.put(t);
          }

          await tx.done;

          setBarbers(data);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch barbers from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll(BARBER_CACHE_STORE);

      if (allCached && allCached.length > 0) {
        setBarbers(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline barbers from IndexedDB:", err);
    }
  };

  const handleAddBarber = async (barber: Barber) => {
    const payload = {
      id: barber.id,
      nama: barber.nama,
      commission_rate: barber.commission_rate ?? 0,
      is_active: Boolean(barber.is_active ?? true),
      created_at: barber.created_at || new Date().toISOString()
    };

    try {
      const db = await openSecureDB();
      const tx = db.transaction(BARBER_CACHE_STORE, 'readwrite');

      await tx.objectStore(BARBER_CACHE_STORE).put(payload);
      await tx.done;

      setBarbers(prev => [...prev, payload]);

      await safeAddToQueue({ type: 'CREATE_BARBER', payload });
      await loadQueueCounts();

      notify(`Barber baru "${barber.nama}" didaftarkan secara lokal.`);

      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to process barber creation:", err);
    }
  };

  const handleUpdateBarber = async (id: string, updates: Partial<Barber>) => {
    try {
      const db = await openSecureDB();
      const tx = db.transaction(BARBER_CACHE_STORE, 'readwrite');
      const store = tx.objectStore(BARBER_CACHE_STORE);
      const cached = await store.get(id);

      if (!cached) {
        throw new Error(`Barber with ID ${id} not found in cache.`);
      }

      const updated = { ...cached, ...updates };

      await store.put(updated);
      await tx.done;

      setBarbers(prev => prev.map(t => t.id === id ? updated : t));

      await safeAddToQueue({ type: 'UPDATE_BARBER', payload: { id, ...updates } });
      await loadQueueCounts();

      notify(`Data barber "${updated.nama}" diperbarui secara lokal.`);

      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to update barber:", err);
    }
  };

  return { barbers, fetchBarbers, handleAddBarber, handleUpdateBarber };
}
