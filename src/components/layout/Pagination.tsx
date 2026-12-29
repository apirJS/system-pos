import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { usePagination } from '../../hooks/usePagination';

type PaginationProps = ReturnType<typeof usePagination>['pagination'] & {
  label: string;
  rangeLabel?: string;
};

const number = new Intl.NumberFormat('id-ID');
const buttonClass = 'inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-surface text-primary hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 disabled:cursor-default cursor-pointer';

export default function Pagination({ label, rangeLabel, page, pageCount, start, end, total, setPage }: PaginationProps) {
  if (pageCount <= 1) return null;
  const first = number.format(start + 1);
  const range = start + 1 === end ? first : `${first}–${number.format(end)}`;

  return (
    <nav aria-label={`Paginasi ${label}`} className='flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border-subtle px-1 pt-2 text-xs text-muted'>
      <span role='status' className='tabular-nums'>
        {rangeLabel ?? `${range} dari ${number.format(total)}`}
        <span className='sr-only'> · Halaman {page} dari {pageCount}</span>
      </span>
      <div className='flex items-center gap-1.5'>
        <button type='button' className={buttonClass} disabled={page === 1} onClick={() => setPage(page - 1)} aria-label='Halaman sebelumnya'>
          <ChevronLeft aria-hidden='true' className='size-4' />
        </button>
        <span aria-hidden='true' className='min-w-9 text-center font-semibold tabular-nums text-on-surface'>{page}/{pageCount}</span>
        <button type='button' className={buttonClass} disabled={page === pageCount} onClick={() => setPage(page + 1)} aria-label='Halaman berikutnya'>
          <ChevronRight aria-hidden='true' className='size-4' />
        </button>
      </div>
    </nav>
  );
}
