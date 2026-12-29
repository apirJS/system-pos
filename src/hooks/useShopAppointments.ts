import { useState } from 'react';
import { jakartaTime } from '../lib/jakartaCalendar';
import type { WorkspaceRole } from '../types';
import { Appointment, Barber } from '../types';
import { openSecureDB, safeAddToQueue } from '../utils/storageEngine';
import type { CustomerRow, ServiceRow, ShopDataActions } from './shopDataTypes';

type AppointmentRow = Pick<Appointment, 'id' | 'customer_id' | 'barber_id' | 'appointment_ts' | 'status'> & {
  services: Pick<ServiceRow, 'id' | 'nama_layanan' | 'duration_minutes'> | Pick<ServiceRow, 'id' | 'nama_layanan' | 'duration_minutes'>[] | null;
  customers: Pick<CustomerRow, 'nama_lengkap'> | Pick<CustomerRow, 'nama_lengkap'>[] | null;
  barbers: Pick<Barber, 'nama'> | Pick<Barber, 'nama'>[] | null;
};

export function useShopAppointments({ isOnline, userRole, notify, loadQueueCounts, triggerManualSync }: ShopDataActions & { userRole: WorkspaceRole }) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const fetchAppointments = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('../lib/supabaseClient');
        const { data, error } = await supabase
          .from('appointments')
          .select(`
            *,
            customers ( nama_lengkap ),
            barbers ( nama ),
            services:service_id ( id, nama_layanan, harga_jual, duration_minutes )
          `).overrideTypes<AppointmentRow[], { merge: false }>();

        if (error) throw error;
        if (data) {
          const mappedApps: Appointment[] = data.map((a) => {
            const startTs = new Date(a.appointment_ts);

            // Safely retrieve the service object (could be an array or object, or undefined)
            const serviceData = Array.isArray(a.services) ? a.services[0] : a.services;
            const duration = serviceData?.duration_minutes || 60;
            const endTs = new Date(startTs.getTime() + duration * 60 * 1000);

            // Safely retrieve barber and customer objects
            const barberData = Array.isArray(a.barbers) ? a.barbers[0] : a.barbers;
            const customerData = Array.isArray(a.customers) ? a.customers[0] : a.customers;

            return {
              id: a.id,
              customer_id: a.customer_id,
              barber_id: a.barber_id,
              barberName: barberData?.nama || 'Unknown',
              service_id: serviceData?.id || '00000000-0000-0000-0000-000000000000',
              patientName: customerData?.nama_lengkap || 'Walk-In Guest',
              appointment_ts: a.appointment_ts,
              startTime: jakartaTime(startTs),
              endTime: jakartaTime(endTs),
              label: serviceData?.nama_layanan || 'Layanan Barbershop',
              status: a.status || 'Scheduled'
            };
          });

          // Save to IndexedDB
          const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_APPOINTMENT_CACHE');

          await store.clear();
          for (const app of mappedApps) {
            await store.put(app);
          }

          await tx.done;

          setAppointments(mappedApps);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch appointments from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_APPOINTMENT_CACHE');

      if (allCached && allCached.length > 0) {
        setAppointments(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline appointments from IndexedDB:", err);
    }
  };

  const updateAppointmentStatus = async (app: Appointment, newStatus: 'Scheduled' | 'In Progress' | 'Done' | 'Cancelled') => {
    const updatedApp = { ...app, status: newStatus };
    const dbPayload = {
      id: app.id,
      status: newStatus
    };

    try {
      // 1. Update local IndexedDB cache LOCAL_APPOINTMENT_CACHE
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
      const store = tx.objectStore('LOCAL_APPOINTMENT_CACHE');
      const cached = await store.get(app.id);

      if (cached) {
        cached.status = newStatus;
        await store.put(cached);
      } else {
        await store.put(updatedApp);
      }

      await tx.done;

      // 2. Update React memory state
      setAppointments(prev => prev.map(a => a.id === app.id ? updatedApp : a));

      // 3. Queue the UPDATE_APPOINTMENT status mutation
      await safeAddToQueue({ type: 'UPDATE_APPOINTMENT', payload: dbPayload });
      await loadQueueCounts();

      // 4. If online, trigger sync
      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error(`Failed to update appointment status to ${newStatus}:`, err);
    }
  };

  const handleAddAppointment = async (app: Appointment) => {
    if (!app.appointment_ts) return;

    const dbPayload = {
      id: app.id,
      customer_id: app.customer_id || '00000000-0000-0000-0000-000000000000',
      barber_id: app.barber_id,
      service_id: app.service_id,
      appointment_ts: app.appointment_ts,
      status: app.status || 'Scheduled'
    };

    try {
      // 1. Save to local IndexedDB cache LOCAL_APPOINTMENT_CACHE
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');

      await tx.objectStore('LOCAL_APPOINTMENT_CACHE').put(app);
      await tx.done;

      // 2. Add to React memory state
      setAppointments(prev => [...prev, app]);

      // 3. Queue the CREATE_APPOINTMENT mutation
      await safeAddToQueue({ type: 'CREATE_APPOINTMENT', payload: dbPayload });
      await loadQueueCounts();

      // 4. Notify system
      notify(`Jadwal booking baru untuk "${app.patientName}" berhasil disimpan secara lokal (offline queue).`);

      // 5. If online, trigger sync
      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to process appointment creation:", err);
    }
  };

  const handleRescheduleAppointment = async (original: Appointment, updated: Appointment) => {
    if (!isOnline) throw new Error('Sambungkan internet untuk mengubah jadwal.');
    if ((userRole !== 'Owner/Manager' && userRole !== 'Kasir/Front Desk') ||
      original.status !== 'Scheduled' || !original.appointment_ts || !updated.appointment_ts) {
      throw new Error('Janji temu ini tidak dapat diubah.');
    }

    const { supabase } = await import('../lib/supabaseClient');
    const { data, error } = await supabase.from('appointments')
      .update({ appointment_ts: updated.appointment_ts, barber_id: updated.barber_id })
      .eq('id', original.id)
      .eq('status', 'Scheduled')
      .eq('appointment_ts', original.appointment_ts)
      .eq('barber_id', original.barber_id)
      .select('id')
      .maybeSingle();

    if (error?.code === 'P0001') throw new Error(error.message);
    if (error) throw new Error('Jadwal gagal diubah. Periksa koneksi lalu coba lagi.');
    if (!data) throw new Error('Jadwal telah berubah atau belum tersinkron. Muat ulang jadwal dan coba lagi.');

    setAppointments(current => current.map(app => app.id === updated.id ? updated : app));
    try {
      const db = await openSecureDB();

      await db.put('LOCAL_APPOINTMENT_CACHE', updated);
    } catch (error) {
      console.warn('Jadwal sudah diubah di server. Cache jadwal gagal diperbarui.', error);
    }
  };

  return { appointments, setAppointments, fetchAppointments, updateAppointmentStatus, handleAddAppointment, handleRescheduleAppointment };
}
