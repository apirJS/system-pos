import { useEffect, useState } from 'react';
import Pagination from '../components/layout/Pagination';
import { usePagination } from '../hooks/usePagination';
import { errorMessage } from '../lib/errorMessage';
import { NAME_MAX_LENGTH } from '../lib/inputValidation';
import { supabase } from '../lib/supabaseClient';
import type { Appointment, Barber, Treatment } from '../types';
import type { QueuedMutation } from '../utils/storageAdapter';
import { decryptData, getSessionCredentials, getStorageAdapter, safeAddToQueue } from '../utils/storageEngine';

export type WalkIn = { id: string; customer_name: string; service_id: string; barber_id: string | null; status: 'Waiting' | 'In Progress' | 'Done' | 'Cancelled'; created_at: string };

export default function WalkInView({ services, barbers, appointments, isOnline, onCheckout }: { services: Treatment[]; barbers: Barber[]; appointments: Appointment[]; isOnline: boolean; onCheckout: (entry: WalkIn) => void }) {
  const [entries, setEntries] = useState<WalkIn[]>([]);
  const [name, setName] = useState('');
  const [service, setService] = useState('');
  const [barber, setBarber] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const activeServices = services.filter(row => row.is_active !== false);
  const activeBarbers = barbers.filter(row => row.is_active);
  const chairsPage = usePagination(activeBarbers, { pageSize: 6 });
  const queuePage = usePagination(entries);
  const availableBarbers = activeBarbers.filter(barber =>
    !entries.some(row => row.status === 'In Progress' && row.barber_id === barber.id) &&
    !appointments.some(row => row.status === 'In Progress' && row.barber_id === barber.id));
  const guestName = name.trim();
  const isNameValid = guestName.length > 0 && [...guestName].length <= NAME_MAX_LENGTH;
  const isServiceValid = activeServices.some(row => row.id === service);
  const canAddWalkIn = !busy && isNameValid && isServiceValid;

  const load = async () => {
    const db = await getStorageAdapter();
    let rows: WalkIn[] = (await db.get<{ rows: WalkIn[] }>('SYNC_ENGINE_STATE', 'walk-in-cache'))?.rows || [];

    if (isOnline) {
      const { data, error } = await supabase.from('walk_ins').select('*').in('status', ['Waiting', 'In Progress']).order('created_at');

      if (error) setMessage(error.message);
      else { rows = data; await db.put('SYNC_ENGINE_STATE', { id: 'walk-in-cache', rows }); }
    }

    const pending = await db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE');
    const credentials = await getSessionCredentials();
    const merged = new Map(rows.map(row => [row.id, row]));

    for (const entry of pending.filter(row => ['UPSERT_WALK_IN', 'CREATE_TRANSACTION'].includes(row.type))) {
      try {
        if (entry.type === 'UPSERT_WALK_IN') {
          const { payload } = await decryptData<{ payload: WalkIn }>(entry.payload, credentials?.token || '');

          merged.set(payload.id, payload);
        } else {
          const { payload } = await decryptData<{ payload: { walk_in_id?: string } }>(entry.payload, credentials?.token || '');

          if (payload.walk_in_id) merged.delete(payload.walk_in_id);
        }
      } catch { /* Queue inspector handles failed decryptions. */ }
    }

    setEntries([...merged.values()].filter(row => row.status === 'Waiting' || row.status === 'In Progress').sort((a,b) => a.created_at.localeCompare(b.created_at)));
  };

  useEffect(() => {
    const refresh = (): void => void load().catch(error => setMessage(String(error)));

    refresh();
    for (const event of ['pwa-sync-complete', 'global-sync-complete', 'pos-queue-updated']) window.addEventListener(event, refresh);

    return () => { for (const event of ['pwa-sync-complete', 'global-sync-complete', 'pos-queue-updated']) window.removeEventListener(event, refresh); };
  }, [isOnline]);

  const save = async (entry: WalkIn) => {
    if (busy) return false;
    setBusy(true);
    setMessage('');
    try {
      if (entry.status === 'In Progress' && !availableBarbers.some(row => row.id === entry.barber_id)) {
        throw new Error('Pilih kapster yang tersedia.');
      }

      const db = await getStorageAdapter();

      if (isOnline && !await db.get('OFFLINE_MUTATION_QUEUE', entry.id)) {
        const { error } = await supabase.from('walk_ins').upsert(entry);

        if (error) throw error;
      } else await safeAddToQueue({ type: 'UPSERT_WALK_IN', payload: entry });
      await load();

      return true;
    } catch (error) {
      setMessage(errorMessage(error, String(error)));

      return false;
    } finally {
      setBusy(false);
    }
  };

  return <div className="space-y-5 min-w-0">
    <header><h1 className="text-xl text-primary font-bold">Antrean Walk-in</h1><p className="text-sm text-muted">{entries.filter(e => e.status === 'Waiting').length} menunggu · {entries.filter(e => e.status === 'In Progress').length} sedang dilayani</p></header>
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{chairsPage.rows.map(t => {
      const guest = entries.find(e => e.status === 'In Progress' && e.barber_id === t.id)?.customer_name || appointments.find(e => e.status === 'In Progress' && e.barber_id === t.id)?.patientName;

      return <article key={t.id} className="card-premium p-4"><h2 className="font-bold">{t.nama}</h2><p className={guest ? 'text-warning' : 'text-success'}>{guest ? `Terisi · ${guest}` : 'Kursi tersedia'}</p></article>;
    })}</section>
    <Pagination label="kursi kapster" {...chairsPage.pagination} />
    <form className="card-premium p-4 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-start" onSubmit={async event => {
      event.preventDefault();
      if (!canAddWalkIn) return;
      if (await save({ id: crypto.randomUUID(), customer_name: guestName, service_id: service, barber_id: null, status: 'Waiting', created_at: new Date().toISOString() })) { setName(''); setService(''); }
    }}>
      <div>
        <label htmlFor="walk-in-name" className="block text-sm font-semibold">Nama tamu</label>
        <input id="walk-in-name" required placeholder="Contoh: Rian Putra" value={name} onChange={e => setName(e.target.value)} aria-invalid={!!name && !isNameValid} aria-describedby={name && !isNameValid ? 'walk-in-name-error' : undefined} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" />
        {name && !isNameValid && <p id="walk-in-name-error" className="mt-1 text-xs text-danger">Masukkan nama tamu antara 1 dan {NAME_MAX_LENGTH} karakter.</p>}
      </div>
      <div>
        <label htmlFor="walk-in-service" className="block text-sm font-semibold">Layanan</label>
        <select id="walk-in-service" required value={service} onChange={e => setService(e.target.value)} aria-invalid={!!service && !isServiceValid} aria-describedby={service && !isServiceValid ? 'walk-in-service-error' : undefined} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input">
          <option value="">Pilih layanan</option>
          {activeServices.map(row => <option key={row.id} value={row.id}>{row.nama_layanan}</option>)}
        </select>
        {service && !isServiceValid && <p id="walk-in-service-error" className="mt-1 text-xs text-danger">Layanan sudah tidak aktif. Pilih layanan lain.</p>}
      </div>
      <button type="submit" disabled={!canAddWalkIn} className="btn-primary min-h-12 justify-center sm:mt-5">Tambah Antrean</button>
    </form>
    {message && <p role="alert" className="text-danger">{message}</p>}
    <section className="card-premium p-4 space-y-3"><h2 className="font-bold text-primary">Daftar Antrean</h2>
      {!entries.length && <p className="text-muted">Antrean kosong.</p>}
      {queuePage.rows.map((entry, index) => <article key={entry.id} className="flex flex-wrap items-center gap-3 py-3 border-b border-border last:border-0">
        <div className="flex-1 min-w-[min(100%,10rem)] wrap-anywhere"><p className="font-bold">{queuePage.pagination.start + index + 1}. {entry.customer_name}</p><p className="text-xs text-muted">{services.find(s => s.id === entry.service_id)?.nama_layanan || '-'} · {entry.status === 'Waiting' ? 'Menunggu' : 'Sedang dilayani'}</p></div>
        {entry.status === 'Waiting' ? <>
          <select aria-label="Kapster" value={barber[entry.id] || ''} onChange={e => setBarber(previous => ({ ...previous, [entry.id]: e.target.value }))} className="min-h-12 border border-border rounded-lg p-2 bg-surface-input">
            <option value="">Pilih kapster</option>
            {availableBarbers.map(row => <option key={row.id} value={row.id}>{row.nama}</option>)}
          </select>
          <button disabled={busy || !availableBarbers.some(row => row.id === barber[entry.id])} className="btn-primary min-h-12" onClick={() => void save({ ...entry, barber_id: barber[entry.id], status: 'In Progress' })}>Mulai</button>
        </> : <button className="btn-primary min-h-12" onClick={() => onCheckout(entry)}>Bayar</button>}
        <button disabled={busy} className="btn-secondary min-h-12" onClick={() => void save({ ...entry, status: 'Cancelled' })}>Batalkan</button>
      </article>)}
      <Pagination label="antrean walk-in" {...queuePage.pagination} />
    </section>
  </div>;
}
