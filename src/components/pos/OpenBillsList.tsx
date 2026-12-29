import type { OpenBill } from '../../hooks/pos/cartDraft';
import { usePagination } from '../../hooks/usePagination';
import { Customer } from '../../types';
import Pagination from '../layout/Pagination';

interface OpenBillsListProps {
  openBills: OpenBill[];
  billError: string;
  customers: Customer[];
  hasCart: boolean;
  billBusy: boolean;
  resumeOrder: (bill: OpenBill) => Promise<void>;
}

export default function OpenBillsList({ openBills, billError, customers, hasCart, billBusy, resumeOrder }: OpenBillsListProps) {
  const { rows, pagination } = usePagination(openBills, { pageSize: 5 });

  return (
    <>
      {(openBills.length > 0 || billError) && (
        <details className="card-premium mb-3 p-3" open={billError ? true : undefined}>
          <summary className="cursor-pointer font-semibold text-primary">Pesanan Terbuka ({openBills.length})</summary>
          {billError && <p role="alert" className="text-danger">{billError}</p>}
          {hasCart && <p className="text-xs text-muted">Selesaikan atau simpan keranjang saat ini untuk membuka pesanan lain.</p>}
          {rows.map(bill => (
            <div key={bill.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm">
              <span>{bill.walkInName || customers.find(customer => customer.id === bill.selectedCustomerId)?.name || 'Tamu'}
                {' · '}{bill.cart.reduce((sum, line) => sum + line.quantity, 0)} item
                {' · '}{new Date(bill.savedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</span>
              <button type="button" className="btn-secondary disabled:opacity-50"
                disabled={billBusy || hasCart} onClick={() => resumeOrder(bill)}>Lanjutkan</button>
            </div>
          ))}
          <Pagination label="pesanan terbuka" {...pagination} />
        </details>
      )}
    </>
  );
}
