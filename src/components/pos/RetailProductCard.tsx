import type { ReactNode } from 'react';
import { Package } from 'lucide-react';
import { rupiah } from '../../lib/posSales';
import type { RetailProduct } from '../../types';

export default function RetailProductCard({ product, children }: { product: RetailProduct; children?: ReactNode }) {
  return (
    <article className="card-premium flex min-w-0 flex-col gap-4 p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-primary">
          <Package aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted wrap-anywhere">{product.category}</p>
          <h3 className="font-semibold text-on-surface wrap-anywhere">{product.name}</h3>
          <p className="text-xs text-muted wrap-anywhere">SKU {product.sku}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold tabular-nums text-primary">{rupiah(product.sell_price)}</p>
        <p className={`rounded-lg border px-2 py-1 text-xs font-medium ${product.stock
          ? 'border-border bg-surface-dim text-on-surface'
          : 'border-warning-border bg-warning-container text-on-warning-container'}`}>
          {product.stock ? `Stok ${product.stock} unit` : 'Stok habis'}
        </p>
      </div>
      {children}
    </article>
  );
}
