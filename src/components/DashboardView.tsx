import { useState, useMemo } from 'react';
import { SHOP_NAME } from '../brand';
import { 
  TrendingUp, 
  TrendingDown,
  Wallet, 
  Receipt, 
  MoreHorizontal, 
  Info, 
  Activity,
  Award,
  CalendarDays,
  Users,
  ShieldAlert,
  ShieldCheck,
  Shield,
  Clock,
  Lock,
  Unlock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Database,
  RefreshCw,
  UserCheck,
  CheckCircle2
} from 'lucide-react';
import { safeAddToQueue, clearActiveShift } from '../utils/storageEngine';

interface DashboardViewProps {
  userRole: 'Owner/Manager' | 'Kasir/Front Desk' | 'Terapis';
  syncStatus?: 'HEALTHY' | 'WARNING' | 'CRITICAL';
  queueCount?: number;
  totalSalesToday?: number;
  successTransactionsCount?: number;
  yesterdaySales?: number;
  yesterdayTransactionsCount?: number;
  guestRatio?: number;
  topServices?: Array<{
    name: string;
    percentage: number;
    count: number;
    color: string;
    textClass: string;
  }>;
  activityData?: Array<{
    label: string;
    value: number;
    raw: string;
    peak?: boolean;
  }>;
  averageTicketSize?: number;
  paymentMethodSplits?: { Cash: number; QRIS: number; BankTransfer: number };
  membershipTierCounts?: { Platinum: number; Gold: number; Silver: number };
  shiftSummary?: {
    id?: string;
    operatorName: string;
    shiftStatus: 'Open' | 'Closed';
    startingCash: number;
    expectedCash: number;
    shiftDuration: string;
  };
  bookingStats?: {
    total: number;
    done: number;
    inProgress: number;
    scheduled: number;
  };
  systemDiagnostics?: any | null;
  safeModeViewModel?: {
    isSafeModeActive: boolean;
    degradedBannerMessage: string;
  };
  isOnline?: boolean;
  hybridRevenue?: {
    finalRevenueSeries: Array<{ date: string; total: number }>;
    serverRevenueSeries: Array<{ date: string; total: number }>;
    offlineDeltaSeries: Array<{ date: string; total: number }>;
    conflictResolutionLog: Array<{ type: string; message: string; timestamp: string }>;
  };
}

function getISOWeekString(dateStr: string): string {
  const parts = dateStr.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  
  const target = new Date(year, month, day);
  const dayNum = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNum + 3);
  const firstThursday = target.getTime();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  const weekNum = 1 + Math.ceil((firstThursday - target.getTime()) / 604800000);
  const weekYear = new Date(firstThursday).getFullYear();
  return `${weekYear}-W${weekNum.toString().padStart(2, '0')}`;
}

export default function DashboardView({ 
  userRole,
  syncStatus = 'HEALTHY',
  queueCount = 0,
  totalSalesToday = 0,
  successTransactionsCount = 0,
  yesterdaySales = 0,
  yesterdayTransactionsCount = 0,
  guestRatio = 0,
  topServices = [],
  activityData = [],
  averageTicketSize = 0,
  paymentMethodSplits = { Cash: 0, QRIS: 0, BankTransfer: 0 },
  membershipTierCounts = { Platinum: 0, Gold: 0, Silver: 0 },
  shiftSummary = {
    id: undefined,
    operatorName: '',
    shiftStatus: 'Closed',
    startingCash: 0,
    expectedCash: 0,
    shiftDuration: '00:00'
  },
  bookingStats = {
    total: 0,
    done: 0,
    inProgress: 0,
    scheduled: 0
  },
  systemDiagnostics = null,
  safeModeViewModel = {
    isSafeModeActive: false,
    degradedBannerMessage: ''
  },
  isOnline = true,
  hybridRevenue = {
    finalRevenueSeries: [],
    serverRevenueSeries: [],
    offlineDeltaSeries: [],
    conflictResolutionLog: []
  }
}: DashboardViewProps) {
  const {
    finalRevenueSeries = [],
    serverRevenueSeries = [],
    offlineDeltaSeries = [],
    conflictResolutionLog = []
  } = hybridRevenue;

  // Dynamic Growth Calculations
  const revenueGrowthPercentage = useMemo(() => {
    if (yesterdaySales === 0) {
      return totalSalesToday > 0 ? 100.0 : 0.0;
    }
    return ((totalSalesToday - yesterdaySales) / yesterdaySales) * 100;
  }, [totalSalesToday, yesterdaySales]);

  const transactionGrowthDiff = useMemo(() => {
    return successTransactionsCount - yesterdayTransactionsCount;
  }, [successTransactionsCount, yesterdayTransactionsCount]);


  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [actualCashInput, setActualCashInput] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [isSystemDiagnosticsOpen, setIsSystemDiagnosticsOpen] = useState(false);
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
    return Array.isArray(activeScaleData) && activeScaleData.some(d => d.value > 0);
  }, [activeScaleData]);

  // 3. Calculate coordinates for line chart
  const lineChartPoints = useMemo(() => {
    if (!hasRevenueData || !activeScaleData || activeScaleData.length === 0) return { path: '', area: '', points: [] };
    
    const maxVal = Math.max(...activeScaleData.map(d => d.value), 1);
    const svgWidth = 500;
    const svgHeight = 130;
    const paddingLeft = 50;
    const paddingRight = 15;
    const paddingTop = 15;
    const paddingBottom = 20;

    const chartWidth = svgWidth - paddingLeft - paddingRight;
    const chartHeight = svgHeight - paddingTop - paddingBottom;
    const len = activeScaleData.length;

    const points = activeScaleData.map((bar, i) => {
      const x = len > 1 ? paddingLeft + (i / (len - 1)) * chartWidth : paddingLeft + chartWidth / 2;
      const y = paddingTop + chartHeight - (bar.value / maxVal) * chartHeight;
      return { x, y, raw: bar.raw, label: bar.label, value: bar.value };
    });

    // Generate SVG path d string
    const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    
    // Generate SVG area path string
    const areaD = `${pathD} L ${points[len - 1].x.toFixed(1)} ${(paddingTop + chartHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(paddingTop + chartHeight).toFixed(1)} Z`;

    return { path: pathD, area: areaD, points };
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

  const maxRevenueValue = useMemo(() => {
    if (!activeScaleData || activeScaleData.length === 0) return 0;
    return Math.max(...activeScaleData.map(d => d.value), 0);
  }, [activeScaleData]);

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

  // SVG Chart Dimensions & Computations
  const size = 160;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Compute offset for donut slices
  let accumulatedPercentage = 0;

  // Variance calculation for shift closure
  const calculatedVariance = useMemo(() => {
    const actual = parseFloat(actualCashInput) || 0;
    const expected = shiftSummary?.expectedCash || 0;
    return actual - expected;
  }, [actualCashInput, shiftSummary]);

  const handleConfirmCloseShift = async () => {
    if (!shiftSummary?.id) return;
    const actualCash = parseFloat(actualCashInput);
    if (isNaN(actualCash)) return;

    const payload = {
      id: shiftSummary.id,
      end_time: new Date().toISOString(),
      actual_cash: actualCash,
      expected_cash: shiftSummary.expectedCash,
      status: 'Closed'
    };

    try {
      // 1. Queue CLOSE_CASH_SHIFT mutation offline-safe
      await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });
      
      // 2. Clear local active shift cache
      await clearActiveShift();

      // 3. Close modal and clean up inputs
      setIsCloseShiftModalOpen(false);
      setActualCashInput('');
      setConfirmChecked(false);

      // 4. Dispatch shift update signals for hooks revalidation
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shift-updated'));
        window.dispatchEvent(new CustomEvent('pos-queue-updated'));
      }
    } catch (err) {
      console.error('Failed to close shift from dashboard:', err);
      alert('Gagal menutup shift. Silakan coba lagi.');
    }
  };

  // Sync status configuration mapping
  const syncStatusConfig = {
    HEALTHY: {
      bg: 'bg-success-container border-success-border border-l-success text-on-success-container',
      icon: <ShieldCheck className="w-5 h-5 text-success" />,
      title: 'Sistem Sinkronisasi Sehat',
      desc: 'Semua transaksi offline berhasil terunggah. Cloud database terintegrasi sempurna.'
    },
    WARNING: {
      bg: 'bg-warning-container border-warning-border border-l-warning-accent text-on-warning-container',
      icon: <Shield className="w-5 h-5 text-warning animate-pulse" />,
      title: 'Menunggu Sinkronisasi',
      desc: `Sistem sedang offline atau terdapat ${queueCount} transaksi antrean lokal menunggu konektivitas pulih.`
    },
    CRITICAL: {
      bg: 'bg-danger-container border-danger-border border-l-danger text-on-danger-container',
      icon: <ShieldAlert className="w-5 h-5 text-danger animate-bounce" />,
      title: 'Butuh Tindakan SRE',
      desc: 'Terdapat transaksi gagal (Quarantined / DLQ) yang membutuhkan perhatian Administrator sistem.'
    }
  }[syncStatus] || {
    bg: 'bg-background border-neutral-border border-l-muted-light text-neutral-foreground',
    icon: <Info className="w-5 h-5 text-muted font-semibold font-semibold" />,
    title: 'Status Sinkronisasi',
    desc: 'Memuat status sinkronisasi sistem...'
  };

  return (
    <div className="space-y-6 font-sans bg-background min-w-0 wrap-anywhere" id="dashboard-view">
      
      {/* ── Page Header ── */}
      <div className="flex flex-wrap gap-2 justify-between items-center">
        <div>
          <h2 className="text-xl font-extrabold text-primary tracking-tight">Dashboard</h2>
          <p className="text-[11px] font-bold text-secondary uppercase tracking-widest mt-0.5 opacity-70">{SHOP_NAME}</p>
        </div>
        <div className="flex items-center gap-2 bg-surface border border-border rounded-full px-3 py-1.5 shadow-premium-sm">
          <span className={`w-2 h-2 rounded-full shrink-0 ${isOnline ? 'bg-success animate-pulse' : 'bg-danger'}`} />
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
            {isOnline ? 'Supabase Terhubung' : 'Mode Offline'}
          </span>
        </div>
      </div>
      
      {/* ── Safe Mode Banner ── */}
      {safeModeViewModel.isSafeModeActive && (
        <div className="bg-danger text-on-solid font-semibold text-xs px-6 py-4 rounded-2xl flex items-center gap-3 shadow-danger select-none animate-pulse">
          <ShieldAlert className="w-5 h-5 text-on-solid shrink-0" />
          <div className="flex-1">
            <span className="uppercase tracking-widest block font-bold text-[10px]">SAFE MODE ACTIVE</span>
            <p className="font-normal text-xs mt-0.5">{safeModeViewModel.degradedBannerMessage}</p>
          </div>
        </div>
      )}

      {/* ────────────────── 1. KPI ROW ────────────────── */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))] gap-3 sm:gap-4">
        
        {/* KPI 1: Daily Revenue */}
        <div className="bg-surface rounded-2xl p-4 sm:p-5 min-w-0 border border-border shadow-premium-sm flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-premium-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-muted-light uppercase tracking-widest">Pendapatan Hari Ini</span>
            <div className="w-7 h-7 rounded-lg bg-surface-dim flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5 text-secondary" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-primary tracking-tight leading-none">
            Rp {totalSalesToday.toLocaleString('id-ID')}
          </div>
          {revenueGrowthPercentage > 0 ? (
            <span className="text-[10px] font-semibold text-success flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-success" /> +{revenueGrowthPercentage.toFixed(1)}% dari kemarin
            </span>
          ) : revenueGrowthPercentage < 0 ? (
            <span className="text-[10px] font-semibold text-danger flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-danger" /> {revenueGrowthPercentage.toFixed(1)}% dari kemarin
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-muted-light flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-muted-light" /> +0% dari kemarin
            </span>
          )}
        </div>

        {/* KPI 2: Transaction Count */}
        <div className="bg-surface rounded-2xl p-4 sm:p-5 min-w-0 border border-border shadow-premium-sm flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-premium-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-muted-light uppercase tracking-widest">Total Transaksi</span>
            <div className="w-7 h-7 rounded-lg bg-surface-dim flex items-center justify-center">
              <Receipt className="w-3.5 h-3.5 text-secondary" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-primary tracking-tight leading-none">
            {successTransactionsCount}
          </div>
          {transactionGrowthDiff > 0 ? (
            <span className="text-[10px] font-semibold text-success flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-success" /> +{transactionGrowthDiff} kemarin
            </span>
          ) : transactionGrowthDiff < 0 ? (
            <span className="text-[10px] font-semibold text-danger flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-danger" /> {transactionGrowthDiff} kemarin
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-muted-light flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-muted-light" /> +0 kemarin
            </span>
          )}
        </div>

        {/* KPI 3: Average Ticket */}
        <div className="bg-surface rounded-2xl p-4 sm:p-5 min-w-0 border border-border shadow-premium-sm flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-premium-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-muted-light uppercase tracking-widest">Rata-rata Kunjungan</span>
            <div className="w-7 h-7 rounded-lg bg-surface-dim flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5 text-secondary" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-primary tracking-tight leading-none">
            Rp {averageTicketSize.toLocaleString('id-ID')}
          </div>
          <span className="text-[10px] font-semibold text-muted-light">
            Per sesi checkout
          </span>
        </div>

        {/* KPI 4: Queue Health */}
        <div className="bg-surface rounded-2xl p-4 sm:p-5 min-w-0 border border-border shadow-premium-sm flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-premium-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-muted-light uppercase tracking-widest">Antrean Mutasi</span>
            <div className="w-7 h-7 rounded-lg bg-surface-dim flex items-center justify-center">
              <Database className="w-3.5 h-3.5 text-secondary" />
            </div>
          </div>
          <div className="text-xl font-extrabold text-primary tracking-tight leading-none">
            {queueCount > 0 ? `${queueCount}` : '0'}
          </div>
          <span className={`text-[10px] font-bold flex items-center gap-1 ${
            syncStatus === 'HEALTHY' ? 'text-success' :
            syncStatus === 'WARNING' ? 'text-warning' : 'text-danger'
          }`}>
            {syncStatus === 'HEALTHY' ? '● Sync Sehat' :
             syncStatus === 'WARNING' ? '▲ Menunggu Sync' : '■ Perlu Tindakan'}
          </span>
        </div>

        {/* KPI 5: Active Shift */}
        <div className="bg-surface rounded-2xl p-4 sm:p-5 min-w-0 border border-border shadow-premium-sm flex flex-col gap-3 hover:-translate-y-0.5 hover:shadow-premium-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-muted-light uppercase tracking-widest">Shift Aktif</span>
            <div className="w-7 h-7 rounded-lg bg-surface-dim flex items-center justify-center">
              <Clock className="w-3.5 h-3.5 text-secondary" />
            </div>
          </div>
          <div className="text-base font-extrabold text-primary truncate leading-none">
            {shiftSummary.shiftStatus === 'Open' ? shiftSummary.operatorName : 'Tutup'}
          </div>
          <span className="text-[10px] font-bold text-secondary font-mono">
            {shiftSummary.shiftStatus === 'Open' ? `⏱ ${shiftSummary.shiftDuration}` : 'Tidak ada shift'}
          </span>
        </div>

      </div>

      {/* ────────────────── 2. REVENUE & PERFORMANCE ANALYTICS ────────────────── */}
      {userRole === 'Owner/Manager' ? (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
          
          {/* Revenue Trend Line Chart */}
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
                <div className="flex flex-wrap bg-surface-dim p-0.5 rounded-lg border border-border">
                  {(['keseluruhan', 'harian', 'mingguan', 'bulanan', 'tahunan'] as const).map((scale) => (
                    <button
                      key={scale}
                      onClick={() => setTimeScale(scale)}
                      className={`text-[9px] font-bold px-2 sm:px-2.5 py-1 rounded-md transition-all uppercase tracking-wider cursor-pointer ${
                        timeScale === scale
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
                            {formatYLabel(maxRevenueValue * (1 - ratio))}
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
                    {lineChartPoints.points.filter((_, idx) => lineChartPoints.points.length <= 8 || idx % 2 === 0).map((p, idx) => (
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
                 timeScale === 'harian' ? 'Ikhtisar tren pendapatan kumulatif per jam.' :
                 timeScale === 'mingguan' ? 'Ikhtisar tren pendapatan harian minggu ini.' :
                 timeScale === 'bulanan' ? 'Ikhtisar tren pendapatan mingguan bulan ini.' :
                 'Ikhtisar tren pendapatan bulanan tahun ini.'}
              </span>
              <span className="text-secondary font-bold flex items-center gap-1 uppercase">
                <Info className="w-3.5 h-3.5" /> Sync Engine Connected
              </span>
            </div>
          </div>

          {/* Donut Chart: Top Services */}
          <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 border border-border shadow-premium-sm flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4 border-b border-border pb-3">
                <h3 className="text-sm font-bold text-primary flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-secondary" />
                  Layanan Terfavorit
                </h3>
              </div>

              <div className="flex flex-col items-center justify-center">
                <div className="relative w-36 h-36 mb-4">
                  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="transform -rotate-90 w-full h-full">
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="transparent"
                      stroke="var(--color-surface-container)"
                      strokeWidth={strokeWidth}
                    />
                    {/* Reset accumulated percentage */}
                    {(() => { accumulatedPercentage = 0; return null; })()}
                    {topServices.map((item, idx) => {
                      const dashArray = (item.percentage / 100) * circumference;
                      const dashOffset = circumference - (accumulatedPercentage / 100) * circumference;
                      accumulatedPercentage += item.percentage;
                      
                      const isHovered = hoveredSlice === idx;

                      return (
                        <circle
                          key={idx}
                          cx={size / 2}
                          cy={size / 2}
                          r={radius}
                          fill="transparent"
                          stroke={item.color}
                          strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                          strokeDasharray={`${dashArray} ${circumference}`}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          className="transition-all duration-200 cursor-pointer"
                          onMouseEnter={() => setHoveredSlice(idx)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          style={{
                            transformOrigin: 'center',
                            transform: isHovered ? 'scale(1.01)' : 'scale(1)',
                          }}
                        />
                      );
                    })}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[9px] font-bold text-muted-light uppercase tracking-widest leading-none">Total</span>
                    <span className="text-2xl font-bold text-on-surface mt-0.5 font-mono">{successTransactionsCount}</span>
                  </div>
                </div>

                <div className="w-full space-y-1.5">
                  {topServices.slice(0, 3).map((item, idx) => (
                    <div 
                      key={idx} 
                      className={`flex items-center justify-between p-1.5 rounded-xl transition-all duration-200 cursor-pointer ${
                        hoveredSlice === idx ? 'bg-surface-container' : 'hover:bg-surface-container/50'
                      }`}
                      onMouseEnter={() => setHoveredSlice(idx)}
                      onMouseLeave={() => setHoveredSlice(null)}
                    >
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-2.5 h-2.5 rounded-full" 
                          style={{ backgroundColor: item.color }} 
                        />
                        <span className="text-xs font-semibold text-muted truncate max-w-30">{item.name}</span>
                      </div>
                      <div className="text-right text-xs">
                        <span className="font-bold text-on-surface font-mono">{item.percentage}%</span>
                        <span className="text-[10px] text-muted-light ml-1 font-normal">({item.count} Sesi)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

        </div>
      ) : (
        <div className="bg-surface border border-border-subtle rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
          <Lock className="w-12 h-12 text-primary-muted mx-auto" />
          <h3 className="text-base font-semibold text-on-surface">Akses Analitik Dibatasi</h3>
          <p className="text-sm text-on-surface/75 leading-relaxed font-normal">
            Hanya pengguna dengan peran <strong>Owner/Manager</strong> yang diizinkan untuk melihat data analitik dan finansial.
          </p>
        </div>
      )}

      {/* ────────────────── 3. APPOINTMENTS + QUEUE HEALTH + SHIFT OPERATION ────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        
        {/* Active Shift Controls */}
        <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 shadow-premium-md flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-sm font-semibold text-on-surface mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <Unlock className="w-4 h-4 text-primary-muted" />
              Shift Kasir Aktif
            </h3>
            {shiftSummary.shiftStatus === 'Open' ? (
              <div className="space-y-4 text-xs font-semibold text-on-surface">
                <div className="grid grid-cols-2 gap-3 border-y border-border-subtle py-3">
                  <div>
                    <span className="text-[10px] font-bold text-muted-light uppercase tracking-wider block">Operator</span>
                    <span className="font-bold">{shiftSummary.operatorName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-muted-light uppercase tracking-wider block">Modal Awal</span>
                    <span className="font-bold font-mono">Rp {shiftSummary.startingCash.toLocaleString('id-ID')}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center bg-surface-container p-3.5 rounded-xl border border-border-subtle">
                  <div>
                    <span className="text-[9px] font-bold text-muted uppercase tracking-wider block">Laci Kas Ekspektasi</span>
                    <span className="text-sm font-bold text-primary font-mono">Rp {shiftSummary.expectedCash.toLocaleString('id-ID')}</span>
                  </div>
                  <button 
                    onClick={() => {
                      setActualCashInput('');
                      setConfirmChecked(false);
                      setIsCloseShiftModalOpen(true);
                    }}
                    className="bg-primary text-on-solid hover:opacity-90 text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-xl transition-all shadow-premium-sm cursor-pointer"
                  >
                    Tutup Shift
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-surface-container border border-dashed border-border-subtle p-6 rounded-xl text-center flex flex-col items-center justify-center gap-2">
                <Lock className="w-6 h-6 text-muted-light" />
                <p className="text-xs text-muted font-normal">Shift kasir saat ini ditutup.</p>
                <p className="text-[10px] text-muted-light">Silakan buka shift kasir di menu Terminal POS untuk melayani transaksi.</p>
              </div>
            )}
          </div>
        </div>

        {/* Sync Status & Queue Health */}
        <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 shadow-premium-md flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-sm font-semibold text-on-surface mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-4 h-4 text-primary-muted" />
              Queue Sync Health
            </h3>
            <div className="space-y-4">
              <div className="bg-surface-container p-3.5 rounded-xl border border-border-subtle flex justify-between items-center">
                <div>
                  <span className="text-[9px] font-bold text-muted uppercase tracking-wider block">Antrean Lokal</span>
                  <span className="text-lg font-bold text-on-surface font-mono">{queueCount} Records</span>
                </div>
                {queueCount > 0 && isOnline && (
                  <button 
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('pos-queue-updated'));
                      }
                    }}
                    className="bg-surface border border-border-subtle text-on-surface hover:bg-surface-container text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-xl transition-all cursor-pointer"
                  >
                    Sync Queue
                  </button>
                )}
              </div>

              {queueCount > 0 ? (
                <div className="text-[10px] font-medium text-gold-accent bg-surface-container border border-border-subtle rounded-xl p-3 leading-relaxed">
                  ⚠️ Ada {queueCount} data menunggu diunggah. Sinkronisasi otomatis berjalan di latar belakang.
                </div>
              ) : (
                <div className="text-[10px] font-semibold text-success-strong bg-surface-container border border-border-subtle rounded-xl p-3 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-success-strong" />
                  Semua transaksi tersinkronisasi 100% dengan cloud.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Appointments Booking Stats */}
        <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 shadow-premium-md flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-sm font-semibold text-on-surface mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-primary-muted" />
              Reservasi Hari Ini
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-on-surface">
              <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex flex-col justify-between">
                <span className="text-[9px] font-bold text-muted-light uppercase tracking-wider">Total Booking</span>
                <span className="text-lg font-bold font-mono mt-1">{bookingStats.total}</span>
              </div>
              <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex flex-col justify-between">
                <span className="text-[9px] font-bold text-muted-light uppercase tracking-wider">Telah Selesai</span>
                <span className="text-lg font-bold font-mono mt-1 text-success-strong">{bookingStats.done}</span>
              </div>
              <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex flex-col justify-between col-span-2 flex-row items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold text-muted-light uppercase tracking-wider">Sedang Layanan / Terjadwal</span>
                  <span className="text-sm font-bold font-mono mt-0.5">
                    {bookingStats.inProgress} Layanan · {bookingStats.scheduled} Terjadwal
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* ────────────────── SRE TELEMETRY COLLAPSIBLE PANEL ────────────────── */}
      {userRole === 'Owner/Manager' && systemDiagnostics !== null && (
        <section className="bg-surface border border-border-subtle rounded-2xl p-4 shadow-premium-sm">
          <button 
            onClick={() => setIsSystemDiagnosticsOpen(!isSystemDiagnosticsOpen)}
            className="w-full flex flex-wrap gap-2 justify-between items-center text-xs font-bold text-on-surface uppercase tracking-wider cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4.5 h-4.5 text-gold-accent" />
              <span>SRE Diagnostics &amp; Telemetry Panel</span>
            </div>
            <div className="flex items-center gap-2 bg-surface-container border border-border-subtle px-2.5 py-1 rounded-xl text-[9px]">
              OWNER MODE
              {isSystemDiagnosticsOpen ? <ChevronUp className="w-3.5 h-3.5 text-gold-accent" /> : <ChevronDown className="w-3.5 h-3.5 text-gold-accent" />}
            </div>
          </button>

          {isSystemDiagnosticsOpen && (
            <div className="mt-4 pt-4 border-t border-border-subtle grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-semibold text-neutral-strong">
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-on-surface uppercase tracking-widest border-b border-neutral-surface pb-1">Circuit Breaker &amp; Clock Sync</h4>
                
                <div className="grid grid-cols-2 gap-3 font-mono">
                  <div className="bg-surface-container p-3 rounded-xl border border-border-subtle">
                    <span className="text-[9px] font-bold text-muted-light uppercase block mb-1">Breaker Status</span>
                    <span className={`text-xs font-bold ${systemDiagnostics.circuitBreakerStatus === 'CLOSED' ? 'text-success-strong' : 'text-danger'}`}>
                      {systemDiagnostics.circuitBreakerStatus}
                    </span>
                  </div>
                  <div className="bg-surface-container p-3 rounded-xl border border-border-subtle">
                    <span className="text-[9px] font-bold text-muted-light uppercase block mb-1">Sync Failures</span>
                    <span className="text-xs font-bold text-danger">{systemDiagnostics.circuitBreakerFailures}</span>
                  </div>
                  <div className="bg-surface-container p-3 rounded-xl border border-border-subtle col-span-2 flex justify-between items-center">
                    <div>
                      <span className="text-[9px] font-bold text-muted-light uppercase block mb-1">Clock Drift</span>
                      <span className="text-xs font-bold text-on-surface">{systemDiagnostics.clockDriftMs} ms</span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${Math.abs(systemDiagnostics.clockDriftMs) < 5000 ? 'bg-success-soft text-success-strong' : 'bg-warning-soft text-gold-accent'}`}>
                      {Math.abs(systemDiagnostics.clockDriftMs) < 5000 ? 'NORMAL' : 'DRIFTED'}
                    </span>
                  </div>
                </div>

                <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex justify-between items-center font-mono">
                  <span className="text-xs text-muted">Integrity Checker Status</span>
                  <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${systemDiagnostics.integrityStatus === 'CLEAN' ? 'bg-success-soft text-success-strong' : 'bg-danger-soft text-danger'}`}>
                    {systemDiagnostics.integrityStatus}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-on-surface uppercase tracking-widest border-b border-neutral-surface pb-1">Dead Letter Queue (Quarantined)</h4>
                {systemDiagnostics.localIssues && systemDiagnostics.localIssues.length > 0 ? (
                  <div className="max-h-40 overflow-y-auto space-y-2 border border-danger-soft p-2 rounded-xl bg-danger-container/50">
                    {systemDiagnostics.localIssues.map((issue: any, index: number) => (
                      <div key={index} className="p-2.5 bg-surface rounded-lg border border-danger-border/50 font-mono text-xs leading-tight space-y-1">
                        <div className="flex justify-between items-center text-on-danger-container">
                          <span className="font-bold">{issue.type}</span>
                          <span className="text-muted-light text-[10px]">{issue.quarantinedAt?.split('T')[1]?.substring(0,8)}</span>
                        </div>
                        <p className="text-muted truncate">Err: {issue.errorLog}</p>
                        <span className="text-muted-light text-[10px] block select-all">Correlation: {issue.correlationId}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-success-container border border-success-border text-success-strong p-4 rounded-xl text-center flex flex-col items-center justify-center gap-1 min-h-[120px]">
                    <Database className="w-6 h-6 text-success-strong mb-1" />
                    <p className="text-xs font-bold">Dead Letter Queue Clean</p>
                    <p className="text-[10px] text-success-strong/80">No quarantined sync mutations detected.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ────────────────── SHIFT CLOSE DOUBLE CONFIRMATION MODAL ────────────────── */}
      {isCloseShiftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-inverse-surface/40 backdrop-blur-md" onClick={() => setIsCloseShiftModalOpen(false)} />
          
          <div className="relative bg-surface border border-border-subtle max-w-md w-full max-h-[90dvh] rounded-3xl p-4 sm:p-6 shadow-premium-lg overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-border-subtle">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-primary-muted" />
                Konfirmasi Tutup Shift
              </h3>
              <button onClick={() => setIsCloseShiftModalOpen(false)} className="text-muted-light hover:text-muted font-bold cursor-pointer">
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="bg-surface-container p-4 rounded-2xl border border-border-subtle space-y-3 text-xs font-semibold text-on-surface">
                <div className="flex flex-wrap gap-2 justify-between items-center">
                  <span className="text-muted font-normal">Operator Sesi:</span>
                  <span className="font-bold">{shiftSummary.operatorName}</span>
                </div>
                <div className="flex flex-wrap gap-2 justify-between items-center">
                  <span className="text-muted font-normal">Modal Awal:</span>
                  <span className="font-bold font-mono">Rp {shiftSummary.startingCash.toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between items-center border-t border-border-subtle pt-2">
                  <span className="text-muted font-normal font-bold">Ekspektasi Uang di Laci:</span>
                  <span className="font-bold text-primary font-mono text-sm">Rp {shiftSummary.expectedCash.toLocaleString('id-ID')}</span>
                </div>
              </div>

              {/* Input Actual Cash */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Uang Tunai Fisik Aktual di Laci (Rupiah)
                </label>
                <div className="relative rounded-xl shadow-premium-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <span className="text-muted-light text-sm font-bold">Rp</span>
                  </div>
                  <input
                    type="number"
                    value={actualCashInput}
                    onChange={(e) => setActualCashInput(e.target.value)}
                    className="w-full bg-surface-container border border-border-subtle rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-secondary font-mono text-on-surface"
                    placeholder="Masukkan jumlah fisik kas laci..."
                  />
                </div>
              </div>

              {/* Variance display */}
              {actualCashInput.trim() !== '' && (
                <div className="flex justify-between items-center p-3 rounded-xl border text-xs font-bold font-mono bg-surface-container border-border-subtle text-on-surface">
                  <span>Selisih (Variance):</span>
                  <span className={`${
                    calculatedVariance === 0 ? 'text-success-strong' :
                    calculatedVariance > 0 ? 'text-success-strong' : 'text-danger'
                  }`}>
                    {calculatedVariance === 0 ? 'Sesuai (Rp 0)' :
                     calculatedVariance > 0 ? `Surplus +Rp ${calculatedVariance.toLocaleString('id-ID')}` :
                     `Defisit -Rp ${Math.abs(calculatedVariance).toLocaleString('id-ID')}`}
                  </span>
                </div>
              )}

              {/* Checkbox Gate */}
              <div className="flex items-start gap-2.5 pt-2 select-none">
                <input
                  type="checkbox"
                  id="confirm-close-check"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  className="mt-0.5 rounded text-primary focus:ring-primary w-3.5 h-3.5 cursor-pointer"
                />
                <label htmlFor="confirm-close-check" className="text-xs font-semibold text-muted leading-tight cursor-pointer">
                  Saya mengonfirmasi bahwa penghitungan uang kas fisik aktual di laci kasir telah sesuai dengan isian di atas.
                </label>
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="flex-1 bg-surface border border-border-subtle text-muted hover:bg-surface-container/50 text-xs font-bold uppercase tracking-wider py-3 rounded-xl transition-all cursor-pointer text-center"
              >
                Batalkan
              </button>
              <button
                onClick={handleConfirmCloseShift}
                disabled={!confirmChecked || actualCashInput.trim() === ''}
                className={`flex-1 text-xs font-bold uppercase tracking-wider py-3 rounded-xl transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                  confirmChecked && actualCashInput.trim() !== ''
                    ? 'bg-primary text-on-solid hover:opacity-95 shadow-premium-sm'
                    : 'bg-surface-container border border-border-subtle text-placeholder cursor-not-allowed'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Tutup Shift
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
