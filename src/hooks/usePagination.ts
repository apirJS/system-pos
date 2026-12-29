import { useState } from 'react';

export function usePagination<T>(records: readonly T[], { pageSize = 10, scope = '' } = {}) {
  const [position, setPosition] = useState({ scope, page: 1 });
  const total = records.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = position.scope === scope ? Math.min(position.page, pageCount) : 1;

  if (position.scope !== scope || position.page !== page) {
    setPosition({ scope, page });
  }

  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, total);
  const setPage = (next: number) => setPosition({ scope, page: Math.max(1, Math.min(next, pageCount)) });

  return {
    rows: records.slice(start, end),
    pagination: { page, pageCount, start, end, total, setPage },
  };
}
