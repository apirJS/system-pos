import { jakartaTime } from '../../lib/jakartaCalendar';
import { paymentLabels, rupiah, type ReceiptData } from '../../lib/posSales';
import TableActions from '../layout/TableActions';

interface TransactionTableProps {
  sales: ReceiptData[];
  isOnline: boolean;
  canCorrect: boolean;
  isToday: boolean;
  onOpenReceipt: (sale: ReceiptData) => void;
  onCorrect: (sale: ReceiptData) => void;
}

const saleStatuses = {
  void: { label: 'Void', style: 'bg-danger-container text-danger-strong' },
  refund: { label: 'Refund', style: 'bg-steel-container text-steel-foreground' },
  pending: { label: 'Menunggu sinkronisasi', style: 'bg-warning-container text-warning-strong' },
  done: { label: 'Selesai', style: 'bg-success-container text-success-strong' },
};

export default function TransactionTable({ sales, isOnline, canCorrect, isToday, onOpenReceipt, onCorrect }: TransactionTableProps) {
  return (
    <div className='responsive-table-container overflow-hidden rounded-xl border border-border-subtle'>
      <table className='responsive-table compact-table w-full text-left text-sm' aria-label='Nota transaksi'>
        <thead className='border-b border-border-subtle bg-surface-container-low text-xs text-muted'>
          <tr>
            <th scope='col' className='w-20'>Waktu WIB</th>
            <th scope='col' className='w-24'>No. nota</th>
            <th scope='col'>Pelanggan</th>
            <th scope='col' className='w-25'>Pembayaran</th>
            <th scope='col' className='w-28 text-right'>Total</th>
            <th scope='col' className='w-30'>Status</th>
            <th scope='col' className='w-18 text-right'>Aksi</th>
          </tr>
        </thead>
        <tbody className='divide-y divide-border-subtle'>
          {sales.map(sale => {
            const status = saleStatuses[sale.status === 'Voided' ? 'void' : sale.refund ? 'refund' : sale.pending ? 'pending' : 'done'];
            const canCorrectSale = canCorrect && sale.status === 'Done' && !sale.refund && !sale.pending;

            return (
              <tr key={sale.id} className='hover:bg-surface-hover'>
                <td data-label='Waktu WIB' className='tabular-nums text-muted'>
                  <time dateTime={sale.created_at}>{jakartaTime(new Date(sale.created_at))}</time>
                </td>
                <td data-label='No. nota' className='font-mono text-xs text-muted'><span title={sale.id}>{sale.id.slice(0, 8)}</span></td>
                <td data-label='Pelanggan' className='font-semibold text-on-surface'>{sale.customer_name || 'Walk-in'}</td>
                <td data-label='Pembayaran' className='text-muted'>{paymentLabels[sale.payment_method]}</td>
                <td data-label='Total' className='text-right font-semibold tabular-nums text-on-surface'>{rupiah(sale.total_amount)}</td>
                <td data-label='Status'>
                  <span className={`w-fit rounded-md px-2 py-1 text-xs font-semibold ${status.style}`}>{status.label}</span>
                </td>
                <td data-label='Aksi'>
                  <TableActions
                    label={`Aksi nota ${sale.customer_name || 'Walk-in'}`}
                    actions={[
                      { label: 'Lihat / Cetak', onSelect: () => onOpenReceipt(sale) },
                      ...(canCorrectSale ? [{
                        label: isToday ? 'Void' : 'Refund',
                        disabled: !isOnline,
                        danger: true,
                        onSelect: () => onCorrect(sale),
                      }] : []),
                    ]}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
