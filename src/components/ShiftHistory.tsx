import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePagination } from '../hooks/usePagination';
import { addCalendarDays, jakartaDate, jakartaDayBounds, jakartaTime } from '../lib/jakartaCalendar';
import { rupiah } from '../lib/posSales';
import { downloadCsv, loadReportPages } from '../lib/reportCsv';
import { supabase } from '../lib/supabaseClient';
import Pagination from './layout/Pagination';

function timeWib(value: string) {
  const date = new Date(value);

  return `${jakartaDate(date)} ${jakartaTime(date)}`;
}

type CashExpense = { id: string; reason: string; amount: number };

type CashRefund = { sale_id: string; reason: string; cash_amount: number };

export default function ShiftHistory({ isOnline }: { isOnline: boolean }) {
  const today = jakartaDate();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(addCalendarDays(today, -13));
  const [last, setLast] = useState(today);
  const valid = !!first && !!last && first <= last && last <= today;
  const query = useQuery({
    queryKey: ['closed-shifts', first, last],
    enabled: open && isOnline && valid,
    queryFn: async () => {
      const [start] = jakartaDayBounds(first);
      const [, end] = jakartaDayBounds(last);
      const rows = await loadReportPages((from, to) => supabase.from('cash_shifts')
        .select('id,operator_name,start_time,end_time,starting_cash,expected_cash,actual_cash,cash_expenses(id,amount,reason),sale_refunds(sale_id,cash_amount,reason)')
        .eq('status', 'Closed').gte('end_time', start).lt('end_time', end)
        .order('end_time', { ascending: false }).order('id').range(from, to));

      return rows.map(row => ({
        ...row,
        expenses: row.cash_expenses.reduce((sum, item) => sum + Number(item.amount), 0),
        refunds: row.sale_refunds.reduce((sum, item) => sum + Number(item.cash_amount), 0),
        difference: row.actual_cash === null ? null : Math.round((Number(row.actual_cash) - Number(row.expected_cash)) * 100) / 100,
      }));
    },
  });
  const rows = query.data ?? [];
  const shiftPage = usePagination(rows, { scope: `${first}:${last}` });

  return (
    <details className="card-premium space-y-3 p-4" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-bold text-primary">Rekap Shift Lama</summary>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm">Tutup sejak (WIB)
          <input type="date" value={first} max={last || today} onChange={event => setFirst(event.target.value)}
            className="block max-w-full min-h-12 rounded-lg border border-border bg-surface-input px-3" />
        </label>
        <label className="block text-sm">Sampai (WIB)
          <input type="date" value={last} min={first} max={today} onChange={event => setLast(event.target.value)}
            className="block max-w-full min-h-12 rounded-lg border border-border bg-surface-input px-3" />
        </label>
        <button type="button" disabled={!rows.length || !valid} className="btn-secondary min-h-12 disabled:opacity-50"
          onClick={() => downloadCsv(`shift-${first}-${last}.csv`, [
            ['ID shift', 'Kasir', 'Buka (WIB)', 'Tutup (WIB)', 'Saldo awal', 'Kas keluar', 'Refund tunai', 'Kas seharusnya', 'Kas terhitung', 'Selisih'],
            ...rows.map(row => [row.id, row.operator_name, timeWib(row.start_time), timeWib(row.end_time),
              Number(row.starting_cash), row.expenses, row.refunds, Number(row.expected_cash),
              row.actual_cash === null ? null : Number(row.actual_cash), row.difference]),
          ])}>Unduh Rekap Shift CSV</button>
      </div>
      {!valid && <p role="alert" className="text-sm text-danger">Pilih rentang tanggal yang valid.</p>}
      {!isOnline && <p className="text-sm text-muted">Sambungkan internet untuk memuat rekap shift.</p>}
      {isOnline && valid && query.isFetching && <p role="status" className="text-sm text-muted">Memuat rekap shift…</p>}
      {query.error && <p role="alert" className="text-sm text-danger">{query.error.message}</p>}
      {isOnline && valid && query.isSuccess && rows.length === 0 && <p className="text-sm text-muted">Tidak ada shift yang ditutup pada periode ini.</p>}
      {shiftPage.rows.map(row => (
        <details key={row.id} className="space-y-2 rounded-xl border border-border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{row.operator_name || 'Kasir'} · {timeWib(row.end_time)} WIB</summary>
          <dl className="grid grid-cols-1 gap-x-5 gap-y-1 sm:grid-cols-[max-content_1fr]">
            <dt>Waktu buka</dt><dd>{timeWib(row.start_time)} WIB</dd>
            <dt>Saldo awal</dt><dd>{rupiah(row.starting_cash)}</dd>
            <dt>Kas keluar</dt><dd>{rupiah(row.expenses)}</dd>
            <dt>Refund tunai</dt><dd>{rupiah(row.refunds)}</dd>
            <dt>Kas seharusnya</dt><dd>{rupiah(row.expected_cash)}</dd>
            <dt>Kas terhitung</dt><dd>{row.actual_cash === null ? '—' : rupiah(row.actual_cash)}</dd>
            <dt>Selisih</dt><dd>{row.difference === null ? '—' : rupiah(row.difference)}</dd>
          </dl>
          <ShiftOutflows expenses={row.cash_expenses} refunds={row.sale_refunds} />
        </details>
      ))}
      <Pagination label="rekap shift" {...shiftPage.pagination} />
    </details>
  );
}

function ShiftOutflows({ expenses, refunds }: { expenses: CashExpense[]; refunds: CashRefund[] }) {
  const records = [...expenses, ...refunds];
  const { rows, pagination } = usePagination(records, { pageSize: 5 });

  if (!records.length) return null;

  return (
    <>
      <ul className="border-t border-border pt-2 wrap-anywhere">
        {rows.map(item => 'id' in item
          ? <li key={`expense:${item.id}`}>Kas keluar · {item.reason} · {rupiah(item.amount)}</li>
          : <li key={`refund:${item.sale_id}`}>Refund · {item.reason} · {rupiah(item.cash_amount)} tunai</li>)}
      </ul>
      <Pagination label="kas keluar dan refund shift" {...pagination} />
    </>
  );
}
