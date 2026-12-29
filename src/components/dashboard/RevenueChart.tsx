import { Download, TrendingUp } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { addCalendarDays, jakartaDate } from '../../lib/jakartaCalendar';
import { downloadCsv } from '../../lib/reportCsv';
import RevenuePlot from './RevenuePlot';
import type { DashboardViewProps } from './dashboardTypes';

interface RevenueChartProps {
  hybridRevenue: NonNullable<DashboardViewProps['hybridRevenue']>;
  activityData: NonNullable<DashboardViewProps['activityData']>;
}

const periods = {
  keseluruhan: { label: 'Semua', description: 'Tahunan · 4 tahun terakhir' },
  harian: { label: 'Hari', description: 'Hari ini · per jam (WIB)' },
  mingguan: { label: 'Minggu', description: 'Minggu ini · per hari (WIB)' },
  bulanan: { label: 'Bulan', description: 'Bulanan · hingga 6 periode' },
  tahunan: { label: 'Tahun', description: 'Pendapatan per tahun' },
} as const;

type Period = keyof typeof periods;

const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];

export default function RevenueChart({ hybridRevenue, activityData }: RevenueChartProps) {
  const headingId = useId();
  const [period, setPeriod] = useState<Period>('keseluruhan');
  const { finalRevenueSeries } = hybridRevenue;
  const rows = useMemo(() => {
    if (period === 'harian') return activityData;

    const keyLength = period === 'mingguan' ? 10 : period === 'bulanan' ? 7 : 4;
    const totals = new Map<string, number>();

    for (const { date, total } of finalRevenueSeries ?? []) {
      const key = date.slice(0, keyLength);

      totals.set(key, (totals.get(key) ?? 0) + total);
    }

    if (period === 'mingguan') {
      const today = jakartaDate();
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
      const monday = addCalendarDays(today, -((weekday + 6) % 7));

      return days.map((label, index) => ({
        label,
        value: totals.get(addCalendarDays(monday, index)) ?? 0,
      }));
    }

    if (period === 'keseluruhan') {
      const year = new Date().getFullYear();

      return Array.from({ length: 4 }, (_, index) => {
        const label = String(year - 3 + index);

        return { label, value: totals.get(label) ?? 0 };
      });
    }

    const sorted = [...totals].sort(([first], [second]) => first.localeCompare(second));

    if (period === 'bulanan') {
      return sorted.slice(-6).map(([month, value]) => ({
        label: `${months[Number(month.slice(5)) - 1]} '${month.slice(2, 4)}`,
        value,
      }));
    }

    return sorted.map(([label, value]) => ({ label, value }));
  }, [period, finalRevenueSeries, activityData]);

  const hasRevenue = rows.some(row => row.value !== 0);
  let trendLabel = '—';
  let trendColor = 'text-muted';

  if (hasRevenue && rows.length > 1) {
    const split = Math.floor(rows.length / 2);
    const first = rows.slice(0, split).reduce((sum, row) => sum + row.value, 0) / split;
    const second = rows.slice(split).reduce((sum, row) => sum + row.value, 0) / (rows.length - split);

    if (second > first * 1.05) {
      trendLabel = 'Meningkat';
      trendColor = 'text-success-strong';
    } else if (second < first * 0.95) {
      trendLabel = 'Menurun';
      trendColor = 'text-danger-strong';
    } else {
      trendLabel = 'Stabil';
    }
  }

  return (
    <section aria-labelledby={headingId} className="@container min-w-0 rounded-2xl border border-border bg-surface p-4 shadow-premium-sm sm:p-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 @min-[34rem]:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div>
          <h3 id={headingId} className="text-base font-bold text-primary">Grafik Pendapatan</h3>
          <p className="mt-0.5 text-xs leading-snug text-muted-light">{periods[period].description}</p>
        </div>

        <div
          role="group"
          aria-label="Periode pendapatan"
          className="col-span-2 row-start-2 grid grid-cols-5 rounded-lg border border-border bg-surface-container-low p-0.5 @min-[34rem]:col-span-1 @min-[34rem]:col-start-2 @min-[34rem]:row-start-1"
        >
          {(Object.keys(periods) as Period[]).map(value => (
            <button
              type="button"
              key={value}
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className={`min-h-9 cursor-pointer rounded-md px-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-secondary @min-[34rem]:px-2 ${
                period === value ? 'bg-secondary text-on-solid' : 'text-muted hover:bg-surface-dim hover:text-primary'
              }`}
            >
              {periods[value].label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-label="Unduh pendapatan CSV"
          disabled={!hasRevenue}
          onClick={() => downloadCsv(`pendapatan-${period}-${jakartaDate()}.csv`, [
            ['Periode WIB', 'Pendapatan bersih'], ...rows.map(row => [row.label, row.value]),
          ])}
          className="col-start-2 row-start-1 inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-bold text-primary hover:bg-surface-dim focus-visible:outline-2 focus-visible:outline-secondary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent @min-[34rem]:col-start-3"
        >
          <Download aria-hidden="true" className="size-4" />
          CSV
        </button>
      </header>

      <div className="mt-5">
        {hasRevenue ? (
          <RevenuePlot rows={rows} />
        ) : (
          <div className="flex h-52 flex-col items-center justify-center gap-2 px-3 text-center text-sm text-muted-light @min-[34rem]:h-60">
            <TrendingUp aria-hidden="true" className="size-6 text-primary-muted" />
            <p>Belum ada pendapatan pada periode ini.</p>
          </div>
        )}
      </div>

      <p className="mt-3 border-t border-border-subtle pt-3 text-sm text-muted">
        Tren: <span className={`font-semibold ${trendColor}`}>{trendLabel}</span>
      </p>
    </section>
  );
}
