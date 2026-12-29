import {
  Lock,
  ShieldAlert
} from 'lucide-react';
import { SHOP_NAME } from '../brand';
import BookingSummary from '../components/dashboard/BookingSummary';
import DashboardKpis from '../components/dashboard/DashboardKpis';
import DashboardShift from '../components/dashboard/DashboardShift';
import DiagnosticsPanel from '../components/dashboard/DiagnosticsPanel';
import QueueStatus from '../components/dashboard/QueueStatus';
import RevenueChart from '../components/dashboard/RevenueChart';
import ServiceMixChart from '../components/dashboard/ServiceMixChart';
import type { DashboardViewProps } from '../components/dashboard/dashboardTypes';

export default function DashboardView({
  userRole,
  syncStatus = 'HEALTHY',
  queueCount = 0,
  totalSalesToday = 0,
  successTransactionsCount = 0,
  yesterdaySales = 0,
  yesterdayTransactionsCount = 0,
  topServices = [],
  activityData = [],
  averageTicketSize = 0,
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
  return (
    <div className="@container space-y-6 font-sans bg-background min-w-0 wrap-anywhere" id="dashboard-view">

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
      <DashboardKpis yesterdaySales={yesterdaySales} totalSalesToday={totalSalesToday} successTransactionsCount={successTransactionsCount}
        yesterdayTransactionsCount={yesterdayTransactionsCount} averageTicketSize={averageTicketSize} queueCount={queueCount}
        syncStatus={syncStatus} shiftSummary={shiftSummary} />

      {/* ────────────────── 2. REVENUE & PERFORMANCE ANALYTICS ────────────────── */}
      {userRole === 'Owner/Manager' ? (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 @min-[56rem]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">

          {/* Revenue Trend Line Chart */}
          <RevenueChart hybridRevenue={hybridRevenue} activityData={activityData} />

          {/* Donut Chart: Top Services */}
          <ServiceMixChart topServices={topServices} successTransactionsCount={successTransactionsCount} />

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
        <DashboardShift shiftSummary={shiftSummary} />

        {/* Sync Status & Queue Health */}
        <QueueStatus queueCount={queueCount} isOnline={isOnline} />

        {/* Appointments Booking Stats */}
        <BookingSummary bookingStats={bookingStats} />

      </div>

      {/* ────────────────── SRE TELEMETRY COLLAPSIBLE PANEL ────────────────── */}
      {userRole === 'Owner/Manager' && systemDiagnostics !== null && (
        <DiagnosticsPanel systemDiagnostics={systemDiagnostics} />
      )}

    </div>
  );
}
