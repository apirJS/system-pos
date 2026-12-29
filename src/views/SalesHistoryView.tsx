import { useEffect, useState } from 'react';
import ShiftHistory from '../components/ShiftHistory';
import Pagination from '../components/layout/Pagination';
import ReceiptModal from '../components/pos/ReceiptModal';
import CommissionReport from '../components/sales/CommissionReport';
import SaleCorrectionDialog from '../components/sales/SaleCorrectionDialog';
import TransactionTable from '../components/sales/TransactionTable';
import type { DailyRefund } from '../components/sales/salesHistoryTypes';
import { usePagination } from '../hooks/usePagination';
import { formatJakartaDate, jakartaDate, jakartaDayBounds, jakartaTime } from '../lib/jakartaCalendar';
import {
  paymentLabels,
  paymentShare,
  rupiah,
  type ReceiptData
} from '../lib/posSales';
import { downloadCsv, loadReportPages } from '../lib/reportCsv';
import { supabase } from '../lib/supabaseClient';
import type { OfflineTransactionItem } from '../types';
import type { QueuedMutation } from '../utils/storageAdapter';
import {
  decryptData,
  getSessionCredentials,
  getStorageAdapter,
} from '../utils/storageEngine';

type ReceiptRow = Omit<ReceiptData, 'items'> & {
  cash_shifts: { operator_name: string | null } | null;
  sale_refunds: ReceiptData['refund'] | NonNullable<ReceiptData['refund']>[];
  transaction_items: (OfflineTransactionItem & {
    services: { nama_layanan: string } | null;
    barbers: { nama: string } | null;
  })[];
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
  const [notice, setNotice] = useState('');
  const today = jakartaDate();
  const day = date ?? today;
  const isToday = day === today;
  const isLoading = result?.day !== day;
  const sales = result?.day === day ? result.sales : [];
  const refunds = result?.day === day ? result.refunds : [];
  const salesPage = usePagination(sales, { scope: day });
  const refundsPage = usePagination(refunds, { scope: day });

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

  const doneSales = sales.filter(row => row.status === 'Done');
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
      <section className='card-premium p-4 space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 className='font-bold text-primary'>Daftar Nota</h2>
          {owner && !isLoading && <button type='button' className='btn-secondary min-h-12 disabled:opacity-50'
            disabled={!sales.length && !refunds.length} onClick={exportSales}>Unduh Transaksi CSV</button>}
        </div>
        {isLoading && <p role='status' className='text-muted'>Memuat riwayat transaksi…</p>}
        {!isLoading && !sales.length && (
          <p className='text-muted'>{isOnline ? 'Belum ada transaksi pada tanggal ini.' : 'Belum ada nota tersimpan di perangkat untuk tanggal ini.'}</p>
        )}
        {salesPage.rows.length > 0 && <TransactionTable
          sales={salesPage.rows}
          isOnline={isOnline}
          canCorrect={isToday || owner}
          isToday={isToday}
          onOpenReceipt={setSelected}
          onCorrect={sale => {
            setCorrection(isToday ? 'void' : 'refund');
            setVoidSale(sale);
            setNotice('');
          }}
        />}
        <Pagination label='riwayat transaksi' {...salesPage.pagination} />
      </section>
      {refunds.length > 0 && <section className='card-premium p-4 space-y-3'>
        <h2 className='font-bold text-primary'>Refund pada tanggal ini</h2>
        <div className='responsive-table-container overflow-hidden rounded-xl border border-border-subtle'>
          <table className='responsive-table compact-table w-full text-left text-sm' aria-label='Refund harian'>
            <thead className='border-b border-border-subtle bg-surface-container-low text-xs text-muted'>
              <tr>
                <th scope='col' className='w-20'>Waktu WIB</th>
                <th scope='col' className='w-24'>No. nota</th>
                <th scope='col'>Alasan</th>
                <th scope='col' className='w-32 text-right'>Jumlah</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-border-subtle'>
              {refundsPage.rows.map(refund => (
                <tr key={refund.sale_id}>
                  <td data-label='Waktu WIB' className='tabular-nums text-muted'>
                    <time dateTime={refund.created_at}>{jakartaTime(new Date(refund.created_at))}</time>
                  </td>
                  <td data-label='No. nota' className='font-mono text-xs text-muted'><span title={refund.sale_id}>{refund.sale_id.slice(0, 8)}</span></td>
                  <td data-label='Alasan'>{refund.reason}</td>
                  <td data-label='Jumlah' className='text-right font-semibold tabular-nums'>{rupiah(refund.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination label='refund' {...refundsPage.pagination} />
      </section>}
      {owner && !isLoading && <CommissionReport sales={sales} refunds={refunds} day={day} isToday={isToday} />}
      {owner && <ShiftHistory isOnline={isOnline} />}
      {selected && (
        <ReceiptModal
          receipt={selected}
          isOnline={isOnline}
          onClose={() => setSelected(null)}
        />
      )}
      {voidSale && (
        <SaleCorrectionDialog key={voidSale.id} sale={voidSale} correction={correction} isOnline={isOnline} isToday={isToday}
          owner={owner} refundShiftId={refundShiftId} notice={notice} setNotice={setNotice} onClose={() => setVoidSale(null)} />
      )}
    </div>
  );
}
