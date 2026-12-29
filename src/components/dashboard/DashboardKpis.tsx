import {
  Activity,
  Clock,
  Database,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { useMemo } from 'react';
import type { DashboardViewProps } from './dashboardTypes';

interface DashboardKpisProps {
  yesterdaySales: number;
  totalSalesToday: number;
  successTransactionsCount: number;
  yesterdayTransactionsCount: number;
  averageTicketSize: number;
  queueCount: number;
  syncStatus: NonNullable<DashboardViewProps['syncStatus']>;
  shiftSummary: NonNullable<DashboardViewProps['shiftSummary']>;
}

export default function DashboardKpis({ yesterdaySales, totalSalesToday, successTransactionsCount, yesterdayTransactionsCount, averageTicketSize, queueCount, syncStatus, shiftSummary }: DashboardKpisProps) {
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

  return (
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
        <span className={`text-[10px] font-bold flex items-center gap-1 ${syncStatus === 'HEALTHY' ? 'text-success' :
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
  );
}
