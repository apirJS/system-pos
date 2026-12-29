import {
  CalendarDays,
  Info,
  TrendingUp
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { jakartaDate } from '../../lib/jakartaCalendar';
import { downloadCsv } from '../../lib/reportCsv';
import type { DashboardViewProps } from './dashboardTypes';

interface RevenueChartProps {
  hybridRevenue: NonNullable<DashboardViewProps['hybridRevenue']>;
  activityData: NonNullable<DashboardViewProps['activityData']>;
}

export default function RevenueChart({ hybridRevenue, activityData }: RevenueChartProps) {
  const { finalRevenueSeries = [] } = hybridRevenue;

  const [timeScale, setTimeScale] = useState<'keseluruhan' | 'harian' | 'mingguan' | 'bulanan' | 'tahunan'>('keseluruhan');

  // 1. Generate scale dataset dynamically based on selected timeScale using actual transaction data
  const activeScaleData = useMemo(() => {
    if (timeScale === 'harian') {
      // Daily: Use hourly activityData representing time of day
      return activityData.map(item => ({
        label: item.label,
        value: item.value,
        raw: item.value >= 1000000
          ? `Rp ${(item.value / 1000000).toFixed(1).replace('.0', '')} jt`
          : item.value >= 1000
            ? `Rp ${(item.value / 1000).toFixed(0)}K`
            : `Rp ${item.value}`
      }));
    }

    if (timeScale === 'mingguan') {
      // Weekly: Group the current week's dates (Monday to Sunday) in Asia/Jakarta timezone
      const weekDates = (() => {
        const formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
        const parts = formatter.formatToParts(new Date());
        const m = parts.find(p => p.type === 'month')!.value;
        const d = parts.find(p => p.type === 'day')!.value;
        const y = parts.find(p => p.type === 'year')!.value;

        const today = new Date(`${y}-${m}-${d}T00:00:00`);
        const day = today.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
        const diff = today.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(today);

        monday.setDate(diff);

        const dates: string[] = [];

        for (let i = 0; i < 7; i++) {
          const current = new Date(monday);

          current.setDate(monday.getDate() + i);
          const yr = current.getFullYear();
          const mo = (current.getMonth() + 1).toString().padStart(2, '0');
          const da = current.getDate().toString().padStart(2, '0');

          dates.push(`${yr}-${mo}-${da}`);
        }

        return dates;
      })();

      const revenueMap: Record<string, number> = {};

      finalRevenueSeries.forEach(item => {
        revenueMap[item.date] = item.total;
      });

      const DAY_LABELS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

      return weekDates.map((dateStr, idx) => {
        const total = revenueMap[dateStr] || 0;

        return {
          label: DAY_LABELS[idx],
          value: total,
          raw: total >= 1000000
            ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
            : total >= 1000
              ? `Rp ${(total / 1000).toFixed(0)}K`
              : `Rp ${total}`
        };
      });
    }

    if (timeScale === 'bulanan') {
      // Monthly: YYYY-MM
      const monthMap: Record<string, number> = {};

      finalRevenueSeries.forEach(item => {
        const monthStr = item.date.slice(0, 7); // YYYY-MM

        monthMap[monthStr] = (monthMap[monthStr] || 0) + item.total;
      });

      const sortedMonths = Object.entries(monthMap).sort((a, b) => a[0].localeCompare(b[0]));
      const last6Months = sortedMonths.slice(-6);

      const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];

      return last6Months.map(([month, total]) => {
        const [yr, mo] = month.split('-');
        const monthLabel = `${MONTH_LABELS[parseInt(mo, 10) - 1]} '${yr.slice(2)}`;

        return {
          label: monthLabel,
          value: total,
          raw: total >= 1000000
            ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
            : total >= 1000
              ? `Rp ${(total / 1000).toFixed(0)}K`
              : `Rp ${total}`
        };
      });
    }

    if (timeScale === 'tahunan') {
      // Yearly: YYYY
      const yearMap: Record<string, number> = {};

      finalRevenueSeries.forEach(item => {
        const yearStr = item.date.slice(0, 4); // YYYY

        yearMap[yearStr] = (yearMap[yearStr] || 0) + item.total;
      });

      const sortedYears = Object.entries(yearMap).sort((a, b) => a[0].localeCompare(b[0]));

      return sortedYears.map(([yr, total]) => ({
        label: yr,
        value: total,
        raw: total >= 1000000
          ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
          : total >= 1000
            ? `Rp ${(total / 1000).toFixed(0)}K`
            : `Rp ${total}`
      }));
    }

    // timeScale === 'keseluruhan' (default)
    const yearMap: Record<string, number> = {};

    finalRevenueSeries.forEach(item => {
      const yearStr = item.date.slice(0, 4);

      yearMap[yearStr] = (yearMap[yearStr] || 0) + item.total;
    });

    const currentYear = new Date().getFullYear();
    const years = [
      (currentYear - 3).toString(),
      (currentYear - 2).toString(),
      (currentYear - 1).toString(),
      currentYear.toString()
    ];

    return years.map(yr => {
      const total = yearMap[yr] || 0;

      return {
        label: yr,
        value: total,
        raw: total >= 1000000
          ? `Rp ${(total / 1000000).toFixed(1).replace('.0', '')} jt`
          : total >= 1000
            ? `Rp ${(total / 1000).toFixed(0)}K`
            : `Rp ${total}`
      };
    });
  }, [timeScale, finalRevenueSeries, activityData]);

  // 2. Check if there is data
  const hasRevenueData = useMemo(() => {
    return Array.isArray(activeScaleData) && activeScaleData.some(d => d.value !== 0);
  }, [activeScaleData]);

  // 3. Calculate coordinates for line chart
  const lineChartPoints = useMemo(() => {
    if (!hasRevenueData || !activeScaleData || activeScaleData.length === 0) return { path: '', area: '', points: [], lower: 0, upper: 0 };

    const upper = Math.max(...activeScaleData.map(d => d.value), 0);
    const lower = Math.min(...activeScaleData.map(d => d.value), 0);
    const svgWidth = 500;
    const svgHeight = 130;
    const paddingLeft = 50;
    const paddingRight = 15;
    const paddingTop = 15;
    const paddingBottom = 20;

    const chartWidth = svgWidth - paddingLeft - paddingRight;
    const chartHeight = svgHeight - paddingTop - paddingBottom;
    const len = activeScaleData.length;
    const valueY = (value: number) => paddingTop + (upper - value) / (upper - lower) * chartHeight;
    const zeroY = valueY(0).toFixed(1);

    const points = activeScaleData.map((bar, i) => {
      const x = len > 1 ? paddingLeft + (i / (len - 1)) * chartWidth : paddingLeft + chartWidth / 2;
      const y = valueY(bar.value);

      return { x, y, raw: bar.raw, label: bar.label, value: bar.value };
    });

    // Generate SVG path d string
    const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

    // Generate SVG area path string
    const areaD = `${pathD} L ${points[len - 1].x.toFixed(1)} ${zeroY} L ${points[0].x.toFixed(1)} ${zeroY} Z`;

    return { path: pathD, area: areaD, points, lower, upper };
  }, [activeScaleData, hasRevenueData]);

  // 4. Trend Direction calculation
  const revenueTrend = useMemo(() => {
    if (!hasRevenueData || !activeScaleData || activeScaleData.length < 2) return 'Stable';
    const values = activeScaleData.map(d => d.value);
    const half = Math.floor(values.length / 2);
    const firstHalf = values.slice(0, half);
    const secondHalf = values.slice(half);

    const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;

    if (avgSecond > avgFirst * 1.05) return 'Up';
    if (avgSecond < avgFirst * 0.95) return 'Down';

    return 'Stable';
  }, [activeScaleData, hasRevenueData]);

  const formatYLabel = (val: number) => {
    if (val >= 1000000) return `Rp ${(val / 1000000).toFixed(1).replace('.0', '')} jt`;
    if (val >= 1000) return `Rp ${(val / 1000).toFixed(0)}K`;

    return `Rp ${val}`;
  };

  const trendBadge = useMemo(() => {
    if (revenueTrend === 'Up') {
      return (
        <span className="bg-success-container border border-success-border text-success-strong text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 font-mono uppercase tracking-wide">
          ▲ Tren: Meningkat
        </span>
      );
    }

    if (revenueTrend === 'Down') {
      return (
        <span className="bg-danger-container border border-danger-border text-danger-strong text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 font-mono uppercase tracking-wide">
          ▼ Tren: Menurun
        </span>
      );
    }

    return (
      <span className="bg-background border border-neutral-border text-muted text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-0.5 font-mono uppercase tracking-wide">
        ■ Tren: Stabil
      </span>
    );
  }, [revenueTrend]);

  return (
    <div className="xl:col-span-2 bg-surface rounded-2xl p-4 sm:p-6 min-w-0 border border-border shadow-premium-sm flex flex-col justify-between min-h-[350px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-secondary" />
          <h3 className="text-sm font-bold text-primary">
            {timeScale === 'keseluruhan' ? 'Grafik Pendapatan' :
              timeScale === 'harian' ? 'Grafik Pendapatan Hari Ini' :
                timeScale === 'mingguan' ? 'Grafik Pendapatan Minggu Ini' :
                  timeScale === 'bulanan' ? 'Grafik Pendapatan Bulanan' :
                    'Grafik Pendapatan Tahunan'}
          </h3>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {trendBadge}
          <button type="button" className="btn-secondary min-h-12 disabled:opacity-50" disabled={!hasRevenueData}
            onClick={() => downloadCsv(`pendapatan-${timeScale}-${jakartaDate()}.csv`, [
              ['Periode WIB', 'Pendapatan bersih'], ...activeScaleData.map(row => [row.label, row.value]),
            ])}>Unduh Pendapatan CSV</button>
          <div className="flex flex-wrap bg-surface-dim p-0.5 rounded-lg border border-border">
            {(['keseluruhan', 'harian', 'mingguan', 'bulanan', 'tahunan'] as const).map((scale) => (
              <button
                key={scale}
                onClick={() => setTimeScale(scale)}
                className={`text-[9px] font-bold px-2 sm:px-2.5 py-1 rounded-md transition-all uppercase tracking-wider cursor-pointer ${timeScale === scale
                    ? 'bg-secondary text-on-solid shadow-premium-brand'
                    : 'text-primary/60 hover:text-primary hover:bg-surface/80'
                  }`}
              >
                {scale === 'keseluruhan' ? 'Semua' : scale === 'harian' ? 'Hari' : scale === 'mingguan' ? 'Minggu' : scale === 'bulanan' ? 'Bulan' : 'Tahun'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 w-full h-44 pt-2 flex flex-col justify-between relative">
        {hasRevenueData ? (
          <div className="w-full h-full">
            <svg viewBox="0 0 500 130" className="w-full h-full">
              <defs>
                <linearGradient id="revenueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-secondary)" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="var(--color-secondary)" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Gridlines */}
              {[0, 0.5, 1].map((ratio, idx) => {
                const y = 15 + ratio * 95;

                return (
                  <g key={idx}>
                    <line
                      x1="50"
                      y1={y}
                      x2="485"
                      y2={y}
                      stroke="var(--color-border)"
                      strokeWidth="1"
                      strokeDasharray="4,4"
                      opacity="1"
                    />
                    <text
                      x="45"
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--color-primary)"
                      className="text-[9px] font-mono font-bold opacity-60"
                    >
                      {formatYLabel(Math.round(lineChartPoints.upper + (lineChartPoints.lower - lineChartPoints.upper) * ratio))}
                    </text>
                  </g>
                );
              })}

              {/* Shaded Area under path */}
              <path d={lineChartPoints.area} fill="url(#revenueAreaGrad)" />

              {/* Smooth trendline */}
              <path
                d={lineChartPoints.path}
                fill="none"
                stroke="var(--color-secondary)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Vertex point circles with interactive tooltips */}
              {lineChartPoints.points.map((p, idx) => (
                <g key={idx} className="group/dot cursor-pointer">
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="3"
                    fill="var(--color-surface)"
                    stroke="var(--color-secondary)"
                    strokeWidth="2"
                    className="transition-all duration-150 group-hover/dot:fill-secondary"
                  />

                  <foreignObject
                    x={Math.min(410, Math.max(0, p.x - 45))}
                    y={p.y - 32}
                    width="90"
                    height="28"
                    className="pointer-events-none opacity-0 group-hover/dot:opacity-100 transition-opacity duration-150 z-50 overflow-visible"
                  >
                    <div className="bg-primary text-on-solid text-[9px] px-1.5 py-0.5 rounded-lg shadow-premium-brand text-center leading-none font-bold">
                      <span className="block opacity-80">{p.label}</span>
                      <span className="block mt-0.5 text-on-solid/85">{p.raw}</span>
                    </div>
                  </foreignObject>
                </g>
              ))}

              {/* X Axis Labels */}
              {lineChartPoints.points.filter((_, idx, points) =>
                idx % Math.ceil(points.length / 8) === 0 ||
                (timeScale === 'harian' && idx === points.length - 1)
              ).map((p, idx) => (
                <text
                  key={idx}
                  x={p.x}
                  y="125"
                  textAnchor="middle"
                  fill="var(--color-primary)"
                  className="text-[9px] font-bold opacity-60"
                >
                  {p.label}
                </text>
              ))}
            </svg>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-light text-sm space-y-2 py-10">
            <TrendingUp className="w-8 h-8 text-placeholder animate-pulse" />
            <span className="text-xs font-medium">
              {timeScale === 'keseluruhan' ? 'Belum ada data pendapatan keseluruhan' :
                timeScale === 'harian' ? 'Belum ada data pendapatan hari ini' :
                  timeScale === 'mingguan' ? 'Belum ada data pendapatan minggu ini' :
                    timeScale === 'bulanan' ? 'Belum ada data pendapatan bulan ini' :
                      'Belum ada data pendapatan tahun ini'}
            </span>
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-[10px] text-primary font-medium opacity-70">
        <span>
          {timeScale === 'keseluruhan' ? 'Ikhtisar tren pendapatan tahunan keseluruhan.' :
            timeScale === 'harian' ? 'Pendapatan per jam (WIB).' :
              timeScale === 'mingguan' ? 'Ikhtisar tren pendapatan harian minggu ini.' :
                timeScale === 'bulanan' ? 'Ikhtisar tren pendapatan mingguan bulan ini.' :
                  'Ikhtisar tren pendapatan bulanan tahun ini.'}
        </span>
        <span className="text-secondary font-bold flex items-center gap-1 uppercase">
          <Info className="w-3.5 h-3.5" /> Sync Engine Connected
        </span>
      </div>
    </div>
  );
}
