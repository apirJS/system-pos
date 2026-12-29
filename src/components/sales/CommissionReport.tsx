import { formatJakartaDate } from '../../lib/jakartaCalendar';
import {
  commissionForLine,
  rupiah,
  type ReceiptData
} from '../../lib/posSales';
import { downloadCsv } from '../../lib/reportCsv';
import type { DailyRefund } from './salesHistoryTypes';

interface CommissionReportProps {
  sales: ReceiptData[];
  refunds: DailyRefund[];
  day: string;
  isToday: boolean;
}

export default function CommissionReport({ sales, refunds, day, isToday }: CommissionReportProps) {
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

  return (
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
  );
}
