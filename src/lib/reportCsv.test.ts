import { expect, test } from 'vitest';
import { loadReportPages, reportCsv } from './reportCsv';

test('quotes CSV text and keeps spreadsheet formulas inert while retaining numeric totals', () => {
  expect(reportCsv([['Fenina, "Cabang"', ' =SUM(1,2)', -25000]])).toBe(
    '\uFEFF"Fenina, ""Cabang""","\' =SUM(1,2)",-25000\r\n',
  );
});

test('reads all rows beyond the first report page', async () => {
  const records = Array.from({ length: 425 }, (_, index) => index);

  await expect(loadReportPages((start, end) =>
    Promise.resolve({ data: records.slice(start, end + 1), error: null }),
  )).resolves.toEqual(records);
});
