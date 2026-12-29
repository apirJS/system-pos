type Cell = string | number | null | undefined;

export function reportCsv(rows: Cell[][]) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    if (typeof value === 'number') return String(value);
    const text = value ?? '';
    const cleaned = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text;

    return '"' + cleaned.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}

export function downloadCsv(filename: string, rows: Cell[][]) {
  const file = new Blob([reportCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function loadReportPages<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const pageSize = 200;
  const rows: T[] = [];

  for (let start = 0; ; start += pageSize) {
    const { data, error } = await load(start, start + pageSize - 1);

    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return rows;
  }
}
