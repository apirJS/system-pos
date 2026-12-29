import { useMemo } from 'react';
import { addCalendarDays, jakartaDate, jakartaDayBounds } from '../lib/jakartaCalendar';
import type { WorkspaceRole } from '../types';
import { Appointment, Customer, Treatment } from '../types';
import {
  selectAverageTicketSize,
  selectBookingStatistics,
  selectGuestRatio,
  selectHourlyRevenue,
  selectHybridRevenueSeries,
  selectMembershipTierCounts,
  selectPaymentMethodSplits,
  selectRevenue,
  selectShiftSummary,
  selectSystemDiagnostics,
  selectTopServices,
  selectTransactionCount,
  selectYesterdayRevenue,
  selectYesterdayTransactionCount
} from '../utils/dashboardSelectors';
import { useDashboardData } from './useDashboardData';

interface DashboardSummaryInput {
  dashboard: ReturnType<typeof useDashboardData>;
  treatments: Treatment[];
  customers: Customer[];
  appointments: Appointment[];
  userRole: WorkspaceRole;
}

export function useDashboardSummary({ dashboard, treatments, customers, appointments, userRole }: DashboardSummaryInput) {
  const { offlineQueue, activeShift, shiftExpectedCash, systemSnapshot, clockDrift, integrityReport, onlineSalesData } = dashboard;
  const today = jakartaDate();
  const [startOfDay, endOfDay] = jakartaDayBounds(today);
  const [startOfYesterday] = jakartaDayBounds(addCalendarDays(today, -1));
  const unpostedQueue = useMemo(() => {
    const postedIds = new Set(onlineSalesData.recentTransactionIds);

    return offlineQueue.filter(item => item.type !== 'CREATE_TRANSACTION' || !postedIds.has(item.id));
  }, [offlineQueue, onlineSalesData.recentTransactionIds]);

  const totalSalesToday = useMemo(() => selectRevenue(onlineSalesData.sum, unpostedQueue, startOfDay), [onlineSalesData.sum, unpostedQueue, startOfDay]);
  const successTransactionsCount = useMemo(() => selectTransactionCount(onlineSalesData.count, unpostedQueue, startOfDay), [onlineSalesData.count, unpostedQueue, startOfDay]);

  const yesterdaySales = useMemo(() => selectYesterdayRevenue(onlineSalesData.yesterdaySum || 0, unpostedQueue, startOfYesterday, startOfDay), [onlineSalesData.yesterdaySum, unpostedQueue, startOfYesterday, startOfDay]);
  const yesterdayTransactionsCount = useMemo(() => selectYesterdayTransactionCount(onlineSalesData.yesterdayCount || 0, unpostedQueue, startOfYesterday, startOfDay), [onlineSalesData.yesterdayCount, unpostedQueue, startOfYesterday, startOfDay]);

  const guestRatio = useMemo(() => selectGuestRatio(onlineSalesData.rawTxs, offlineQueue), [onlineSalesData.rawTxs, offlineQueue]);
  const topServices = useMemo(() => selectTopServices(onlineSalesData.serviceCounts, offlineQueue, treatments), [onlineSalesData.serviceCounts, offlineQueue, treatments]);

  const averageTicketSize = useMemo(() => selectAverageTicketSize(totalSalesToday, successTransactionsCount), [totalSalesToday, successTransactionsCount]);
  const paymentMethodSplits = useMemo(() => selectPaymentMethodSplits(onlineSalesData.rawTxs, offlineQueue), [onlineSalesData.rawTxs, offlineQueue]);
  const membershipTierCounts = useMemo(() => selectMembershipTierCounts(customers), [customers]);
  const shiftSummary = useMemo(() => {
    const summary = selectShiftSummary(activeShift, onlineSalesData.rawTxs);

    return shiftExpectedCash === null ? summary : { ...summary, expectedCash: shiftExpectedCash };
  }, [activeShift, onlineSalesData.rawTxs, shiftExpectedCash]);
  const bookingStats = useMemo(() => selectBookingStatistics(appointments, today), [appointments, today]);
  const systemDiagnostics = useMemo(() => selectSystemDiagnostics(userRole, systemSnapshot, clockDrift, integrityReport), [userRole, systemSnapshot, clockDrift, integrityReport]);
  const safeModeViewModel = useMemo(() => ({
    isSafeModeActive: integrityReport?.overallStatus === 'CRITICAL',
    degradedBannerMessage: integrityReport?.overallStatus === 'CRITICAL' ? 'WARNING: Critical database integrity issues detected. Shift sync disabled.' : ''
  }), [integrityReport]);

  const hybridRevenue = useMemo(() => selectHybridRevenueSeries(onlineSalesData.serverRevenue, offlineQueue), [onlineSalesData.serverRevenue, offlineQueue]);

  const activityData = useMemo(
    () => selectHourlyRevenue(onlineSalesData.hourlySales, unpostedQueue, [startOfDay, endOfDay]),
    [onlineSalesData.hourlySales, unpostedQueue, startOfDay, endOfDay],
  );

  return { totalSalesToday, successTransactionsCount, yesterdaySales, yesterdayTransactionsCount, guestRatio, topServices, averageTicketSize, paymentMethodSplits, membershipTierCounts, shiftSummary, bookingStats, systemDiagnostics, safeModeViewModel, hybridRevenue, activityData };
}
