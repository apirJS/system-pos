import { useEffect, useState } from 'react';
import type { Appointment, Barber, Treatment } from '../types';
import { supabase } from '../lib/supabaseClient';
import { readBarberFields } from '../lib/barberFields';
import { decryptData, getSessionCredentials, getStorageAdapter, safeAddToQueue } from '../utils/storageEngine';

export type WalkIn = { id: string; customer_name: string; service_id: string; barber_id: string | null; status: 'Waiting' | 'In Progress' | 'Done' | 'Cancelled'; created_at: string };

export default function WalkInView({ services, barbers, appointments, isOnline, onCheckout }: { services: Treatment[]; barbers: Barber[]; appointments: Appointment[]; isOnline: boolean; onCheckout: (entry: WalkIn) => void }) {
  const [entries, setEntries] = useState<WalkIn[]>([]);
  const [name, setName] = useState('');
  const [service, setService] = useState('');
  const [barber, setBarber] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const db = await getStorageAdapter();
    let rows: WalkIn[] = (await db.get('SYNC_ENGINE_STATE', 'walk-in-cache'))?.rows || [];
    if (isOnline) {
      const { data, error } = await supabase.from('walk_ins').select('*').in('status', ['Waiting', 'In Progress']).order('created_at');
      if (error) setMessage(error.message);
      else { rows = data; await db.put('SYNC_ENGINE_STATE', { id: 'walk-in-cache', rows }); }
    }
    const pending = await db.getAll('OFFLINE_MUTATION_QUEUE');
    const credentials = await getSessionCredentials();
    const merged = new Map(rows.map(row => [row.id, readBarberFields(row)]));
    for (const entry of pending.filter(row => ['UPSERT_WALK_IN', 'CREATE_TRANSACTION'].includes(row.type))) {
      try {
        const { payload } = await decryptData(entry.payload, credentials?.token || '');
        if (entry.type === 'UPSERT_WALK_IN') merged.set(payload.id, readBarberFields(payload));
        else if (payload.walk_in_id) merged.delete(payload.walk_in_id);
      } catch { /* Queue inspector handles failed decryptions. */ }
    }
    setEntries([...merged.values()].filter(row => row.status === 'Waiting' || row.status === 'In Progress').sort((a,b) => a.created_at.localeCompare(b.created_at)));
  };
  useEffect(() => {
    const refresh = () => void load().catch(error => setMessage(String(error)));
    refresh();
    for (const event of ['pwa-sync-complete', 'global-sync-complete', 'pos-queue-updated']) window.addEventListener(event, refresh);
    return () => { for (const event of ['pwa-sync-complete', 'global-sync-complete', 'pos-queue-updated']) window.removeEventListener(event, refresh); };
  }, [isOnline]);

  const save = async (entry: WalkIn) => {
    setBusy(true);
    setMessage('');
    try {
      if (entry.status === 'In Progress' && (entries.some(row => row.id !== entry.id && row.status === 'In Progress' && row.barber_id === entry.barber_id) || appointments.some(row => row.status === 'In Progress' && row.barber_id === entry.barber_id))) throw new Error('Kursi kapster sedang terisi.');
      const db = await getStorageAdapter();
      if (isOnline && !await db.get('OFFLINE_MUTATION_QUEUE', entry.id)) {
        const { error } = await supabase.from('walk_ins').upsert(entry);
        if (error) throw error;
      } else await safeAddToQueue({ type: 'UPSERT_WALK_IN', payload: entry });
      await load();
      return true;
    } catch (error) { setMessage(error instanceof Error ? error.message : String((error as any)?.message || error)); return false; }
    finally { setBusy(false); }
  };
  const active = barbers.filter(t => t.is_active);
  return <div className="space-y-5 min-w-0">
    <header><h1 className="text-xl text-primary font-bold">Antrean Walk-in</h1><p className="text-sm text-muted">{entries.filter(e => e.status === 'Waiting').length} menunggu · {entries.filter(e => e.status === 'In Progress').length} sedang dilayani</p></header>
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">{active.map(t => {
      const guest = entries.find(e => e.status === 'In Progress' && e.barber_id === t.id)?.customer_name || appointments.find(e => e.status === 'In Progress' && e.barber_id === t.id)?.patientName;
      return <article key={t.id} className="card-premium p-4"><h2 className="font-bold">{t.nama}</h2><p className={guest ? 'text-warning' : 'text-success'}>{guest ? `Terisi · ${guest}` : 'Kursi tersedia'}</p></article>;
    })}</section>
    <form className="card-premium p-4 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end" onSubmit={async event => {
      event.preventDefault();
      if (!name.trim() || !service) return;
      if (await save({ id: crypto.randomUUID(), customer_name: name.trim(), service_id: service, barber_id: null, status: 'Waiting', created_at: new Date().toISOString() })) { setName(''); setService(''); }
    }}>
      <label className="text-sm font-semibold">Nama tamu<input required maxLength={150} value={name} onChange={e => setName(e.target.value)} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" /></label>
      <div><label htmlFor="walk-in-service" className="text-sm font-semibold">Layanan</label><select id="walk-in-service" required value={service} onChange={e => setService(e.target.value)} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input"><option value="">Pilih layanan</option>{services.filter(s => s.is_active !== false).map(s => <option key={s.id} value={s.id}>{s.nama_layanan}</option>)}</select></div>
      <button disabled={busy} className="btn-primary min-h-12 justify-center">Tambah Antrean</button>
    </form>
    {message && <p role="alert" className="text-danger">{message}</p>}
    <section className="card-premium p-4 space-y-3"><h2 className="font-bold text-primary">Daftar Antrean</h2>
      {!entries.length && <p className="text-muted">Antrean kosong.</p>}
      {entries.map((entry, index) => <article key={entry.id} className="flex flex-wrap items-center gap-3 py-3 border-b border-border last:border-0">
        <div className="flex-1 min-w-[10rem]"><p className="font-bold">{index + 1}. {entry.customer_name}</p><p className="text-xs text-muted">{services.find(s => s.id === entry.service_id)?.nama_layanan || '-'} · {entry.status === 'Waiting' ? 'Menunggu' : 'Sedang dilayani'}</p></div>
        {entry.status === 'Waiting' ? <><select aria-label="Kapster" value={barber[entry.id] || ''} onChange={e => setBarber(previous => ({ ...previous, [entry.id]: e.target.value }))} className="min-h-12 border border-border rounded-lg p-2 bg-surface-input"><option value="">Pilih kapster</option>{active.filter(t => !entries.some(e => e.status === 'In Progress' && e.barber_id === t.id) && !appointments.some(a => a.status === 'In Progress' && a.barber_id === t.id)).map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
          <button disabled={busy || !barber[entry.id]} className="btn-primary min-h-12" onClick={() => void save({ ...entry, barber_id: barber[entry.id], status: 'In Progress' })}>Mulai</button></> : <button className="btn-primary min-h-12" onClick={() => onCheckout(entry)}>Bayar</button>}
        <button disabled={busy} className="btn-secondary min-h-12" onClick={() => void save({ ...entry, status: 'Cancelled' })}>Batalkan</button>
      </article>)}
    </section>
  </div>;
}
