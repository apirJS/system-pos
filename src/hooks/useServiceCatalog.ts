import { useMemo, useState } from 'react';
import type { WorkspaceRole } from '../types';
import { Discount, Treatment } from '../types';
import { openSecureDB, safeAddToQueue } from '../utils/storageEngine';
import type { ServiceRow, ShopDataActions } from './shopDataTypes';

const mapServiceToTreatment = (service: ServiceRow): Treatment => ({
  id: service?.id || '',
  nama_layanan: service?.nama_layanan || 'Unknown Service',
  kategori: service?.kategori || 'Uncategorized',
  harga_jual: Number(service?.harga_jual) || 0,
  duration: Number(service?.duration_minutes) || 60,
  description: service?.description || '',
  availableOffline: Boolean(service?.available_offline ?? true),
  is_active: Boolean(service?.is_active ?? true),
});

export function useServiceCatalog({ isOnline, userRole, notify }: Pick<ShopDataActions, 'isOnline' | 'notify'> & { userRole: WorkspaceRole }) {
  const [discounts, setDiscounts] = useState<Discount[]>([]);

  const [services, setServices] = useState<ServiceRow[]>([]);

  const treatments: Treatment[] = useMemo(() => services.map(mapServiceToTreatment), [services]);

  const fetchServices = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('../lib/supabaseClient');
        const { data, error } = await supabase
          .from('services')
          .select('*')
          .eq('is_active', true);

        if (error) throw error;
        if (data) {
          // Clear and save to IndexedDB cache
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_SERVICE_CACHE');

          await store.clear();
          for (const svc of data) {
            await store.put(svc);
          }

          await tx.done;

          setServices(data);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch services from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_SERVICE_CACHE');

      if (allCached && allCached.length > 0) {
        setServices(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline services from IndexedDB:", err);
    }
  };

  const fetchDiscounts = async () => {
    try {
      if (isOnline) {
        const { supabase } = await import('../lib/supabaseClient');
        const { data, error } = await supabase
          .from('discounts')
          .select('*')
          .eq('is_active', true);

        if (error) throw error;
        if (data && data.length > 0) {
          localStorage.setItem('fsrms_discounts', JSON.stringify(data));
          setDiscounts(data);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch discounts from Supabase, loading from LocalStorage:", err);
    }

    try {
      const stored = localStorage.getItem('fsrms_discounts');

      if (stored) {
        setDiscounts(JSON.parse(stored));
      }
    } catch (err) {
      console.error("Failed to load offline discounts:", err);
    }
  };

  const handleAddTreatment = async (treatment: Treatment) => {
    if (userRole !== 'Owner/Manager') throw new Error('Hanya Owner/Manager yang dapat mengubah katalog layanan.');

    const payload = {
      id: treatment.id,
      nama_layanan: treatment.nama_layanan,
      kategori: treatment.kategori,
      harga_jual: treatment.harga_jual,
      duration_minutes: treatment.duration ?? 60,
      description: treatment.description || null,
      available_offline: Boolean(treatment.availableOffline ?? true),
      is_active: Boolean(treatment.is_active ?? true)
    };

    if (isOnline) {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const { data: newSvc, error } = await supabase
          .from('services')
          .insert([payload])
          .select();

        if (error) {
          console.error("Supabase Insert Failed:", error.message);
          throw new Error(error.message);
        }

        if (newSvc && newSvc[0]) {
          const db = await openSecureDB();
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

          await tx.objectStore('LOCAL_SERVICE_CACHE').put(newSvc[0]);
          await tx.done;

          setServices(prev => [...prev, newSvc[0]]);
          notify(`Layanan baru "${treatment.nama_layanan}" disinkronkan ke Supabase.`);

          return;
        }
      } catch (err) {
        console.error("Failed to insert service on Supabase:", err);
        throw err;
      }
    } else {
      // 2. Jalur Offline Murni (Hanya dipicu jika jaringan benar-benar timeout/putus)
      console.log("Aplikasi offline, memasukkan ke antrean IndexedDB...");
      try {
        await safeAddToQueue({ type: 'CREATE_SERVICE', payload });

        const db = await openSecureDB();
        const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

        await tx.objectStore('LOCAL_SERVICE_CACHE').put(payload);
        await tx.done;

        // Masukkan data lokal temporer dengan flag pending ke UI
        setServices(prev => [...prev, { ...payload, isPending: true }]);

        notify(`Layanan baru "${treatment.nama_layanan}" disimpan secara lokal (offline queue).`);
      } catch (err) {
        console.error("Failed to save offline service:", err);
        throw err;
      }
    }
  };

  const handleEditTreatment = async (treatment: Treatment) => {
    if (userRole !== 'Owner/Manager' || !isOnline) throw new Error('Edit layanan memerlukan akun Owner dan koneksi internet.');
    const { supabase } = await import('../lib/supabaseClient');
    const { data, error } = await supabase.from('services').update({
      nama_layanan: treatment.nama_layanan,
      kategori: treatment.kategori,
      harga_jual: treatment.harga_jual,
      duration_minutes: treatment.duration,
      description: treatment.description || null,
    }).eq('id', treatment.id).eq('is_active', true).select().single();

    if (error) throw error;

    setServices(previous => previous.map(service => service.id === data.id ? data : service));
    try {
      const db = await openSecureDB();

      await db.put('LOCAL_SERVICE_CACHE', data);
    } catch (cacheError) {
      console.warn('Layanan tersimpan, tetapi cache lokal belum diperbarui.', cacheError);
    }
  };

  const handleDeleteTreatment = async (id: string) => {
    if (userRole !== 'Owner/Manager') return;

    if (isOnline) {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const { error } = await supabase.from('services').update({ is_active: false }).eq('id', id);

        if (error) {
          console.error("Failed to delete service on Supabase:", error);
        } else {
          const db = await openSecureDB();
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

          await tx.objectStore('LOCAL_SERVICE_CACHE').delete(id);
          await tx.done;

          setServices(prev => prev.filter(s => s.id !== id));
          notify(`Layanan berhasil dinonaktifkan di Supabase.`);

          return;
        }
      } catch (err) {
        console.error("Failed to delete service:", err);
      }
    }

    // Offline fallback / direct local update
    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

      await tx.objectStore('LOCAL_SERVICE_CACHE').delete(id);
      await tx.done;

      setServices(prev => prev.filter(s => s.id !== id));
      notify(`Layanan dinonaktifkan secara lokal.`);
    } catch (err) {
      console.error("Failed to delete local service:", err);
    }
  };

  return { treatments, discounts, fetchServices, fetchDiscounts, handleAddTreatment, handleEditTreatment, handleDeleteTreatment };
}
