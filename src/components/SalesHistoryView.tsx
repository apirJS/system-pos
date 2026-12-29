import type { OfflineTransactionItem } from '../types';
import type { QueuedMutation } from '../utils/storageAdapter';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isOwnerPin } from '../lib/inputValidation';
import { formatJakartaDate, jakartaDate, jakartaDayBounds, jakartaTime } from '../lib/jakartaCalendar';
import {
  commissionForLine,
  paymentLabels,
  paymentShare,
  rupiah,
  type ReceiptData,
} from '../lib/posSales';
import {
  decryptData,
  getSessionCredentials,
  getStorageAdapter,
} from '../utils/storageEngine';
import { downloadCsv, loadReportPages } from '../lib/reportCsv';
import ShiftHistory from './ShiftHistory';
import ReceiptModal from './pos/ReceiptModal';

type ReceiptRow = Omit<ReceiptData, 'items'> & {
  cash_shifts: { operator_name: string | null } | null;
  sale_refunds: ReceiptData['refund'] | NonNullable<ReceiptData['refund']>[];
  transaction_items: (OfflineTransactionItem & {
    services: { nama_layanan: string } | null;
    barbers: { nama: string } | null;
  })[];
};

type DailyRefund = NonNullable<ReceiptData['refund']> & {
  sale_id: string;
  sale: Pick<ReceiptData, 'total_amount' | 'tip_amount' | 'tip_barber_id' | 'items'>;
};

type RefundRow = Omit<DailyRefund, 'sale'> & { sale: DailyRefund['sale'] | DailyRefund['sale'][] | null };

export default function SalesHistoryView({
  isOnline,
  owner,
  refundShiftId,
}: {
  isOnline: boolean;
  owner: boolean;
  refundShiftId?: string;
}) {
  const [date, setDate] = useState<string | null>(null);
  const [result, setResult] = useState<{ day: string; sales: ReceiptData[]; refunds: DailyRefund[] } | null>(null);
  const [selected, setSelected] = useState<ReceiptData | null>(null);
  const [correction, setCorrection] = useState<'void' | 'refund'>('void');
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
  const canCorrect = isOnline && (correction === 'void' ? isToday : owner && !!refundShiftId)
    && !busy && !!voidReason && voidReason.length <= 200 && isPinValid;
  const isLoading = result?.day !== day;
  const sales = result?.day === day ? result.sales : [];
  const refunds = result?.day === day ? result.refunds : [];

  const load = async () => {
    const [start, end] = jakartaDayBounds(day);
    const db = await getStorageAdapter();
    const key = `sales-history:${start}`;
    let loadError = '';
    const cached = await db.get<{ rows: ReceiptData[]; refunds?: DailyRefund[] }>('SYNC_ENGINE_STATE', key);
    let remote: ReceiptData[] = cached?.rows ?? [];
    let dailyRefunds: DailyRefund[] = cached?.refunds ?? [];

    if (isOnline) {
      try {
        const [data, refundData] = await Promise.all([
          loadReportPages((from, to) => supabase.from('transactions')
            .select(
              'id,created_at,total_amount,discount_amount,payment_method,payment_parts,tip_amount,tip_barber_id,manual_discount_amount,cash_received,customer_name,customer_phone,status,offline_media,cash_shifts(operator_name),sale_refunds(amount,cash_amount,tip_amount,reason,created_at),transaction_items(service_id,product_id,price_at_sale,quantity,barber_id,commission_rate,service_name,product_name,barber_name,services(nama_layanan),barbers(nama))',
            )
            .gte('created_at', start).lt('created_at', end).in('status', ['Done', 'Voided'])
            .order('created_at', { ascending: false }).order('id').range(from, to)
            .overrideTypes<ReceiptRow[], { merge: false }>()),
          loadReportPages((from, to) => supabase.from('sale_refunds')
            .select('sale_id,amount,cash_amount,tip_amount,reason,created_at,sale:transactions!sale_refunds_sale_id_fkey(total_amount,tip_amount,tip_barber_id,items:transaction_items(barber_id,barber_name,price_at_sale,quantity,commission_rate))')
            .gte('created_at', start).lt('created_at', end).order('created_at', { ascending: false }).order('sale_id').range(from, to)
            .overrideTypes<RefundRow[], { merge: false }>()),
        ]);

        remote = data.map((row) => ({
          ...row,
          operator_name: row.cash_shifts?.operator_name,
          refund: Array.isArray(row.sale_refunds) ? row.sale_refunds[0] : row.sale_refunds,
          tip_barber_name: row.transaction_items.find(line => line.barber_id === row.tip_barber_id)?.barber_name,
          items: row.transaction_items.map((line) => ({
            ...line,
            price_at_sale: Number(line.price_at_sale),
            quantity: Number(line.quantity),
            service_name: line.service_name || line.services?.nama_layanan,
            barber_name: line.barber_name || line.barbers?.nama,
          })),
        }));
        dailyRefunds = refundData.map(row => ({ ...row, sale: Array.isArray(row.sale) ? row.sale[0] : row.sale }));
        await db.put('SYNC_ENGINE_STATE', { id: key, rows: remote, refunds: dailyRefunds });
      } catch (error) {
        loadError = error instanceof Error ? error.message : 'Riwayat belum bisa dimuat.';
      }
    }

    const local = await db.getAll<ReceiptData>('LOCAL_TRANSACTION_CACHE');
    const pending = await db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE');
    const credentials = await getSessionCredentials();
    const map = new Map<string, ReceiptData>();

    for (const record of local)
      if (Array.isArray(record.items)) map.set(record.id, record);
    for (const record of pending.filter(
      (row) => row.type === 'CREATE_TRANSACTION',
    )) {
      try {
        const { payload } = await decryptData<{ payload: ReceiptData }>(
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
      refunds: dailyRefunds,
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
        setResult({ day, sales: loaded.sales, refunds: loaded.refunds });
        if (loaded.loadError) setNotice(loaded.loadError);
      } catch (error) {
        if (disposed || request !== latestRequest) return;
        setResult({ day, sales: [], refunds: [] });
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

  const confirmCorrection = async () => {
    if (!voidSale || !canCorrect) return;
    setBusy(true);
    setNotice('');
    try {
      const payload = { sale_id: voidSale.id, reason: voidReason, pin };
      const { data, error } = correction === 'refund'
        ? await supabase.rpc('refund_pos_sale', { ...payload, shift: refundShiftId })
        : await supabase.rpc('void_pos_sale', payload);

      if (error || data !== 'OK') throw new Error(error?.message || data);
      setVoidSale(null);
      setNotice(correction === 'refund' ? 'Refund tercatat.' : 'Transaksi dibatalkan.');
      window.dispatchEvent(new CustomEvent('global-sync-complete'));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Koreksi gagal.');
    } finally {
      setPin('');
      setBusy(false);
    }
  };

  const commissions = new Map<string, { id: string; name: string; quantity: number; amount: number; tips: number }>();
  const addCommission = (sale: DailyRefund['sale'], direction: 1 | -1) => {
    if (!sale) return;
    for (const item of sale.items) {
      if (!item.barber_id) continue;
      const row = commissions.get(item.barber_id) || {
        id: item.barber_id, name: item.barber_name || '-', quantity: 0, amount: 0, tips: 0,
      };

      row.quantity += direction * Number(item.quantity);
      row.amount += direction * commissionForLine(item, sale);
      commissions.set(item.barber_id, row);
    }

    const tipped = commissions.get(sale.tip_barber_id ?? '');

    if (tipped) tipped.tips += direction * Number(sale.tip_amount ?? 0);
  };

  const doneSales = sales.filter(row => row.status === 'Done');

  for (const sale of doneSales) addCommission(sale, 1);
  for (const refund of refunds) addCommission(refund.sale, -1);
  const netRevenue = doneSales.reduce((sum, sale) => sum + Number(sale.total_amount) - Number(sale.tip_amount ?? 0), 0)
    - refunds.reduce((sum, refund) => sum + Number(refund.amount) - Number(refund.tip_amount), 0);

  const exportSales = () => downloadCsv(`transaksi-${day}.csv`, [
    ['Waktu WIB', 'ID nota', 'Status', 'Pelanggan', 'Kasir', 'Metode', 'Tunai', 'QRIS', 'Transfer', 'Diskon', 'Tip', 'Total', 'Keterangan'],
    ...sales.map(sale => [jakartaTime(new Date(sale.created_at)), sale.id, sale.status === 'Voided' ? 'Void'
      : sale.pending ? 'Menunggu sync' : 'Selesai', sale.customer_name, sale.operator_name,
      paymentLabels[sale.payment_method], paymentShare(sale, 'Cash'), paymentShare(sale, 'QRIS'), paymentShare(sale, 'Bank Transfer'),
      Number(sale.discount_amount), Number(sale.tip_amount ?? 0), Number(sale.total_amount), sale.refund ? 'Refund tercatat' : '']),
    ...refunds.map(refund => [jakartaTime(new Date(refund.created_at)), refund.sale_id, 'Refund', '', '', '',
      -Number(refund.cash_amount), null, null, 0, -Number(refund.tip_amount), -Number(refund.amount), refund.reason]),
  ]);

  return (
    <div className='space-y-5 min-w-0'>
      <header className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h1 className='text-xl font-bold text-primary'>Riwayat Transaksi</h1>
          <p className='text-sm text-muted'>
            {isToday ? 'Hari ini' : formatJakartaDate(day)} · WIB
          </p>
          {!isLoading && <p className='text-sm text-muted'>
          {sales.length} nota · Pendapatan bersih {rupiah(netRevenue)}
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
      {owner && <ShiftHistory isOnline={isOnline} />}
      {owner && !isLoading && (
        <section className='card-premium p-4 space-y-3'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <h2 className='font-bold text-primary'>Komisi Kapster · {isToday ? 'Hari Ini' : formatJakartaDate(day)}</h2>
            <button type='button' className='btn-secondary min-h-12 disabled:opacity-50' disabled={!commissions.size}
              onClick={() => downloadCsv(`komisi-${day}.csv`, [
                ['Kapster', 'Item bersih', 'Komisi', 'Tip'],
                ...[...commissions.values()].map(row => [row.name, row.quantity, row.amount, row.tips]),
              ])}>Unduh Komisi CSV</button>
          </div>
          <p className='text-xs text-muted'>
            Komisi dihitung dari pendapatan bersih per layanan setelah diskon.
            Refund mengurangi komisi dan tip pada tanggal pengembalian dana. Nota void dikecualikan.
          </p>
          <div className='overflow-x-auto'>
            <table className='w-full text-left text-sm'>
              <thead>
                <tr>
                  <th className='p-2'>Kapster</th>
                  <th className='p-2'>Item bersih</th>
                  <th className='p-2'>Komisi</th>
                  <th className='p-2'>Tip</th>
                </tr>
              </thead>
              <tbody>
                {[...commissions.values()].map((row) => (
                  <tr key={row.id}>
                    <td className='p-2'>{row.name}</td>
                    <td className='p-2'>{row.quantity}</td>
                    <td className='p-2'>{rupiah(row.amount)}</td>
                    <td className='p-2'>{rupiah(row.tips)}</td>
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
      {refunds.length > 0 && <section className='card-premium p-4 space-y-2'>
        <h2 className='font-bold text-primary'>Refund pada tanggal ini</h2>
        {refunds.map(refund => <p key={refund.sale_id} className='text-sm wrap-anywhere'>
          {refund.sale_id.slice(0, 8)} · {rupiah(refund.amount)} · {refund.reason}
        </p>)}
      </section>}
      <section className='card-premium p-4 space-y-2'>
        {owner && !isLoading && <button type='button' className='btn-secondary min-h-12 disabled:opacity-50'
          disabled={!sales.length && !refunds.length} onClick={exportSales}>Unduh Transaksi CSV</button>}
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
                · {sale.id.slice(0, 8)} · {paymentLabels[sale.payment_method]} ·{' '}
                {sale.status === 'Voided'
                  ? 'Void'
                  : sale.refund ? 'Refund'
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
            {!sale.refund && sale.status === 'Done' && !sale.pending && (isToday || owner) && (
              <button
                disabled={!isOnline}
                className='min-h-12 px-4 border border-danger-border rounded-xl text-danger disabled:opacity-50'
                onClick={() => {
                  setCorrection(isToday ? 'void' : 'refund');
                  setVoidSale(sale);
                  setReason('');
                  setPin('');
                  setNotice('');
                }}
              >
                {isToday ? 'Void' : 'Refund'}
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
              void confirmCorrection();
            }}
            role='dialog' aria-modal='true' aria-labelledby='correction-title'
            className='max-h-[90dvh] overflow-y-auto w-full max-w-sm rounded-2xl bg-surface p-4 space-y-3'
          >
            <h2 id='correction-title' className='font-bold text-danger'>
              {correction === 'refund' ? 'Refund penuh' : 'Void'} {rupiah(voidSale.total_amount)}
            </h2>
            {correction === 'refund' && <p className='text-sm text-muted'>
              {refundShiftId ? 'Kembalikan dana sesuai metode pada nota, lalu catat di sini. Produk pada nota dikembalikan ke stok.'
                : 'Buka shift Owner di Terminal POS untuk mencatat refund.'}
            </p>}
            {notice && (
              <p role='alert' className='text-danger'>
                {notice}
              </p>
            )}
            <label className='block'>
              Alasan
              <input
                required
                maxLength={200}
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
                disabled={!canCorrect}
                className='min-h-12 rounded-lg px-4 bg-danger text-on-solid disabled:opacity-50'
              >
                Konfirmasi {correction === 'refund' ? 'Refund' : 'Void'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
