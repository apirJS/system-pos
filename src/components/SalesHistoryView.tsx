import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isOwnerPin } from '../lib/inputValidation';
import { formatJakartaDate, jakartaDate, jakartaDayBounds } from '../lib/jakartaCalendar';
import {
  commissionForLine,
  rupiah,
  type ReceiptData,
} from '../lib/posSales';
import {
  decryptData,
  getSessionCredentials,
  getStorageAdapter,
} from '../utils/storageEngine';
import ReceiptModal from './pos/ReceiptModal';

export default function SalesHistoryView({
  isOnline,
  owner,
}: {
  isOnline: boolean;
  owner: boolean;
}) {
  const [date, setDate] = useState<string | null>(null);
  const [result, setResult] = useState<{ day: string; sales: ReceiptData[] } | null>(null);
  const [selected, setSelected] = useState<ReceiptData | null>(null);
  const [voidSale, setVoidSale] = useState<ReceiptData | null>(null);
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const voidReason = reason.trim();
  const isPinValid = isOwnerPin(pin);
  const today = jakartaDate();
  const day = date ?? today;
  const isToday = day === today;
  const canVoid = isOnline && isToday && !busy && !!voidReason && isPinValid;
  const isLoading = result?.day !== day;
  const sales = result?.day === day ? result.sales : [];

  const load = async () => {
    const [start, end] = jakartaDayBounds(day);
    const db = await getStorageAdapter();
    const key = `sales-history:${start}`;
    let loadError = '';
    let remote: ReceiptData[] =
      (await db.get('SYNC_ENGINE_STATE', key))?.rows || [];
    if (isOnline) {
      const { data, error } = await supabase
        .from('transactions')
        .select(
          'id,created_at,total_amount,discount_amount,payment_method,payment_parts,tip_amount,tip_barber_id,manual_discount_amount,cash_received,customer_name,customer_phone,status,offline_media,cash_shifts(operator_name),transaction_items(service_id,product_id,price_at_sale,quantity,barber_id,commission_rate,service_name,product_name,barber_name,services(nama_layanan),barbers(nama))',
        )
        .gte('created_at', start)
        .lt('created_at', end)
        .in('status', ['Done', 'Voided'])
        .order('created_at', { ascending: false });
      if (error) loadError = error.message;
      else {
        remote = (data || []).map((row: any) => ({
          ...row,
          operator_name: row.cash_shifts?.operator_name,
          tip_barber_name: row.transaction_items.find(line => line.barber_id === row.tip_barber_id)?.barber_name,
          items: row.transaction_items.map((line: any) => ({
            ...line,
            price_at_sale: Number(line.price_at_sale),
            quantity: Number(line.quantity),
            service_name: line.service_name || line.services?.nama_layanan,
            barber_name: line.barber_name || line.barbers?.nama,
          })),
        }));
        await db.put('SYNC_ENGINE_STATE', { id: key, rows: remote });
      }
    }
    const local = await db.getAll('LOCAL_TRANSACTION_CACHE');
    const pending = await db.getAll('OFFLINE_MUTATION_QUEUE');
    const credentials = await getSessionCredentials();
    const map = new Map<string, ReceiptData>();
    for (const record of local)
      if (Array.isArray(record.items)) map.set(record.id, record);
    for (const record of pending.filter(
      (row) => row.type === 'CREATE_TRANSACTION',
    )) {
      try {
        const { payload } = await decryptData(
          record.payload,
          credentials?.token || '',
        );
        if (Array.isArray(payload.items))
          map.set(payload.id, { ...payload, pending: true });
      } catch {
        /* Existing unreadable entries remain visible in the queue inspector. */
      }
    }
    for (const row of remote) map.set(row.id, row);
    return {
      loadError,
      sales: [...map.values()]
        .filter(
          (row) =>
            Date.parse(row.created_at) >= Date.parse(start) &&
            Date.parse(row.created_at) < Date.parse(end),
        )
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    };
  };
  useEffect(() => {
    let latestRequest = 0;
    let disposed = false;
    const refresh = async () => {
      const request = ++latestRequest;
      try {
        const loaded = await load();
        if (disposed || request !== latestRequest) return;
        setResult({ day, sales: loaded.sales });
        if (loaded.loadError) setNotice(loaded.loadError);
      } catch (error) {
        if (disposed || request !== latestRequest) return;
        setResult({ day, sales: [] });
        setNotice(error instanceof Error ? error.message : String(error));
      }
    };
    void refresh();
    for (const name of [
      'global-sync-complete',
      'pos-queue-updated',
      'pwa-sync-complete',
    ])
      window.addEventListener(name, refresh);
    return () => {
      disposed = true;
      for (const name of [
        'global-sync-complete',
        'pos-queue-updated',
        'pwa-sync-complete',
      ])
        window.removeEventListener(name, refresh);
    };
  }, [isOnline, day]);

  const confirmVoid = async () => {
    if (!voidSale || !canVoid) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('void_pos_sale', {
        sale_id: voidSale.id,
        reason: voidReason,
        pin,
      });
      if (error || data !== 'OK') throw new Error(error?.message || data);
      setVoidSale(null);
      setNotice('Transaksi dibatalkan.');
      window.dispatchEvent(new CustomEvent('global-sync-complete'));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Void gagal');
    } finally {
      setPin('');
      setBusy(false);
    }
  };

  const commissions = new Map<
    string,
    { name: string; quantity: number; amount: number }
  >();
  for (const sale of sales.filter((row) => row.status === 'Done'))
    for (const item of sale.items) {
      if (!item.barber_id) continue;
      const row = commissions.get(item.barber_id) || {
        name: item.barber_name || '-',
        quantity: 0,
        amount: 0,
      };
      row.quantity += Number(item.quantity);
      row.amount += commissionForLine(item, sale);
      commissions.set(item.barber_id, row);
    }

  return (
    <div className='space-y-5 min-w-0'>
      <header className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h1 className='text-xl font-bold text-primary'>Riwayat Transaksi</h1>
          <p className='text-sm text-muted'>
            {isToday ? 'Hari ini' : formatJakartaDate(day)} · WIB
          </p>
          {!isLoading && <p className='text-sm text-muted'>
          {sales.length} nota ·{' '}
          {rupiah(
            sales
              .filter((s) => s.status === 'Done')
              .reduce((sum, s) => sum + Number(s.total_amount), 0),
          )}
          </p>}
        </div>
        <label className='block text-sm text-on-surface'>
          Tanggal transaksi
          <input
            type='date'
            max={today}
            value={day}
            onChange={(event) => {
              const value = event.target.value;
              if (value > today) return;
              setDate(value && value !== today ? value : null);
              setNotice('');
            }}
            className='block min-h-12 max-w-full rounded-lg border border-border bg-surface-input px-3'
          />
        </label>
      </header>
      {notice && (
        <p
          role='status'
          className='rounded-xl border border-border bg-surface p-3'
        >
          {notice}
        </p>
      )}
      {owner && !isLoading && (
        <section className='card-premium p-4 space-y-3'>
          <h2 className='font-bold text-primary'>Komisi Kapster · {isToday ? 'Hari Ini' : formatJakartaDate(day)}</h2>
          <p className='text-xs text-muted'>
            Komisi dihitung dari pendapatan bersih per layanan setelah diskon.
            Nota void tidak dihitung.
          </p>
          <div className='overflow-x-auto'>
            <table className='w-full text-left text-sm'>
              <thead>
                <tr>
                  <th className='p-2'>Kapster</th>
                  <th className='p-2'>Layanan</th>
                  <th className='p-2'>Komisi</th>
                </tr>
              </thead>
              <tbody>
                {[...commissions.values()].map((row) => (
                  <tr key={row.name}>
                    <td className='p-2'>{row.name}</td>
                    <td className='p-2'>{row.quantity}</td>
                    <td className='p-2'>{rupiah(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className='font-bold text-primary'>
            Total{' '}
            {rupiah(
              [...commissions.values()].reduce(
                (sum, row) => sum + row.amount,
                0,
              ),
            )}
          </p>
        </section>
      )}
      <section className='card-premium p-4 space-y-2'>
        {isLoading && <p role='status' className='text-muted'>Memuat riwayat transaksi…</p>}
        {!isLoading && !sales.length && (
          <p className='text-muted'>{isOnline ? 'Belum ada transaksi pada tanggal ini.' : 'Belum ada nota tersimpan di perangkat untuk tanggal ini.'}</p>
        )}
        {sales.map((sale) => (
          <article
            key={sale.id}
            className='flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-0'
          >
            <div className='flex-1 min-w-48'>
              <p className='font-bold text-on-surface'>
                {sale.customer_name || 'Walk-in'} · {rupiah(sale.total_amount)}
              </p>
              <p className='text-xs text-muted'>
                {new Date(sale.created_at).toLocaleTimeString('id-ID', {
                  timeZone: 'Asia/Jakarta',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · {sale.id.slice(0, 8)} · {sale.payment_method} ·{' '}
                {sale.status === 'Voided'
                  ? 'Void'
                  : sale.pending
                    ? 'Menunggu sync'
                    : 'Selesai'}
              </p>
            </div>
            <button
              className='btn-secondary min-h-12'
              onClick={() => setSelected(sale)}
            >
              Lihat / Cetak
            </button>
            {isToday && sale.status === 'Done' && !sale.pending && (
              <button
                disabled={!isOnline}
                className='min-h-12 px-4 border border-danger-border rounded-xl text-danger disabled:opacity-50'
                onClick={() => {
                  setVoidSale(sale);
                  setReason('');
                  setPin('');
                  setNotice('');
                }}
              >
                Void
              </button>
            )}
          </article>
        ))}
      </section>
      {selected && (
        <ReceiptModal
          receipt={selected}
          isOnline={isOnline}
          onClose={() => setSelected(null)}
        />
      )}
      {voidSale && (
        <div className='fixed inset-0 z-50 grid place-items-center bg-inverse-surface/40 p-3'>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void confirmVoid();
            }}
            className='w-full max-w-sm rounded-2xl bg-surface p-4 space-y-3'
          >
            <h2 className='font-bold text-danger'>
              Void {rupiah(voidSale.total_amount)}
            </h2>
            {notice && (
              <p role='alert' className='text-danger'>
                {notice}
              </p>
            )}
            <label className='block'>
              Alasan
              <input
                required
                placeholder='Contoh: Salah pilih layanan'
                value={reason}
                aria-invalid={!!reason && !voidReason}
                aria-describedby={reason && !voidReason ? 'void-reason-error' : undefined}
                onChange={(e) => setReason(e.target.value)}
                className='w-full min-h-12 border border-border bg-surface-input rounded-lg px-3'
              />
            </label>
            {reason && !voidReason && <p id='void-reason-error' className='text-xs text-danger'>Masukkan alasan pembatalan transaksi.</p>}
            <label className='block'>
              PIN Owner
              <input
                required
                type='password'
                inputMode='numeric'
                pattern='[0-9]{6}'
                placeholder='Masukkan PIN 6 digit'
                value={pin}
                aria-invalid={!!pin && !isPinValid}
                aria-describedby={pin && !isPinValid ? 'void-pin-error' : undefined}
                onChange={(e) => setPin(e.target.value)}
                className='w-full min-h-12 border border-border bg-surface-input rounded-lg px-3'
              />
            </label>
            {pin && !isPinValid && <p id='void-pin-error' className='text-xs text-danger'>PIN Owner harus berisi 6 angka.</p>}
            <div className='flex gap-2'>
              <button
                type='button'
                className='btn-secondary min-h-12'
                onClick={() => {
                  setVoidSale(null);
                  setPin('');
                }}
              >
                Batal
              </button>
              <button
                type='submit'
                disabled={!canVoid}
                className='min-h-12 rounded-lg px-4 bg-danger text-on-solid disabled:opacity-50'
              >
                Konfirmasi Void
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
