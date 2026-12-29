import type { CashShift } from '../types';
import type { QueuedMutation } from '../utils/storageAdapter';
import type { SelectorOnlineTransaction } from '../utils/dashboardSelectors';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStorageAdapter, loadActiveShift, detectClockDrift } from '../utils/storageEngine';
import { getSystemStateSnapshot } from '../utils/observability';
import { runIntegrityCheck } from '../utils/integrityChecker';
import { expectedShiftCash } from '../lib/posSales';

import { addCalendarDays, jakartaDate, jakartaDayBounds } from '../lib/jakartaCalendar';

type DashboardSale = Omit<SelectorOnlineTransaction, 'transaction_items'> & {
  created_at: string;
  transaction_items: { service_id: string | null; quantity: number }[];
};

export function useDashboardData(isOnline: boolean, userRole: string) {
  const [offlineQueue, setOfflineQueue] = useState<QueuedMutation[]>([]);
  const [quarantinedCount, setQuarantinedCount] = useState<number>(0);
  const [activeShift, setActiveShift] = useState<CashShift | null>(null);
  const [shiftExpectedCash, setShiftExpectedCash] = useState<number | null>(null);
  const [systemSnapshot, setSystemSnapshot] = useState<Awaited<ReturnType<typeof getSystemStateSnapshot>> | null>(null);
  const [clockDrift, setClockDrift] = useState<Awaited<ReturnType<typeof detectClockDrift>> | null>(null);
  const [integrityReport, setIntegrityReport] = useState<Awaited<ReturnType<typeof runIntegrityCheck>> | null>(null);
  const [isLoadingOffline, setIsLoadingOffline] = useState(true);

  const loadOfflineData = async () => {
    setIsLoadingOffline(true);
    try {
      const db = await getStorageAdapter();
      const isOwner = userRole === 'Owner/Manager';

      // 1. Basic cashier data (always loaded, lightweight envelopes only)
      const [queueItems, quarantinedTotal, shiftData] = await Promise.all([
        db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE').catch((): QueuedMutation[] => []),
        db.count('QUARANTINED_MUTATIONS').catch(() => 0),
        loadActiveShift().catch((): null => null)
      ]);

      setOfflineQueue(queueItems || []);
      setQuarantinedCount(quarantinedTotal);
      setActiveShift(shiftData);
      if (shiftData) {
        const { supabase } = await import('../lib/supabaseClient');
        const cash = await expectedShiftCash(supabase, shiftData, isOnline).catch(() => expectedShiftCash(supabase, shiftData, false));

        setShiftExpectedCash(cash);
      } else setShiftExpectedCash(null);

      // 2. Role-Gated Telemetry Queries (Skipped for Cashiers)
      if (isOwner) {
        const [snapshot, drift] = await Promise.all([
          getSystemStateSnapshot().catch((): null => null),
          detectClockDrift().catch((): null => null)
        ]);

        let integrity: Awaited<ReturnType<typeof runIntegrityCheck>> | null = null;

        if (isOnline) {
          const { supabase } = await import('../lib/supabaseClient');

          integrity = await runIntegrityCheck(supabase, { runDbChecks: true, silent: true }).catch((): null => null);
        } else {
          integrity = await runIntegrityCheck(null, { runDbChecks: false, silent: true }).catch((): null => null);
        }

        setSystemSnapshot(snapshot);
        setClockDrift(drift);
        setIntegrityReport(integrity);
      } else {
        // Clear telemetry states for non-owners
        setSystemSnapshot(null);
        setClockDrift(null);
        setIntegrityReport(null);
      }
    } catch (err) {
      console.warn('Failed to load offline data for dashboard hook:', err);
    } finally {
      setIsLoadingOffline(false);
    }
  };

  useEffect(() => {
    loadOfflineData();

    // Event-driven revalidation triggers
    const handleQueueUpdated = () => loadOfflineData();
    const handleSyncComplete = () => loadOfflineData();
    const handleShiftUpdated = () => loadOfflineData();
    const handleRevalidate = () => loadOfflineData();

    window.addEventListener('pos-queue-updated', handleQueueUpdated);
    window.addEventListener('global-sync-complete', handleSyncComplete);
    window.addEventListener('pwa-sync-complete', handleSyncComplete);
    window.addEventListener('shift-updated', handleShiftUpdated);
    
    // Tab Focus & Visibility Change revalidation
    window.addEventListener('focus', handleRevalidate);
    window.addEventListener('visibilitychange', handleRevalidate);

    return () => {
      window.removeEventListener('pos-queue-updated', handleQueueUpdated);
      window.removeEventListener('global-sync-complete', handleSyncComplete);
      window.removeEventListener('pwa-sync-complete', handleSyncComplete);
      window.removeEventListener('shift-updated', handleShiftUpdated);
      window.removeEventListener('focus', handleRevalidate);
      window.removeEventListener('visibilitychange', handleRevalidate);
    };
  }, [userRole, isOnline]);

  const today = jakartaDate();
  const [startOfDay, endOfDay] = jakartaDayBounds(today);
  const [startOfYesterday] = jakartaDayBounds(addCalendarDays(today, -1));
  const { data: onlineSalesData, isLoading: isLoadingOnline, refetch: refetchOnline } = useQuery({
    // Earlier persisted results lack the hourly sales and refund ledger.
    queryKey: ['dashboard-sales', 2, startOfDay],
    queryFn: async () => {
      const { supabase, isSupabaseReady } = await import('../lib/supabaseClient');

      if (!isSupabaseReady) throw new Error('Supabase credentials not ready');
      // Query 1: Today's and Yesterday's transactions (fast-path)
      const { data: allTxs, error: txsError } = await supabase
        .from('transactions')
        .select(`
          id, 
          total_amount,
          created_at,
          customer_id,
          payment_method,
          payment_parts,
          tip_amount,
          shift_id,
          transaction_items (
            service_id, quantity
          )
        `)
        .eq('status', 'Done')
        .gte('created_at', startOfYesterday)
        .lt('created_at', endOfDay).overrideTypes<DashboardSale[], { merge: false }>();
        
      if (txsError) throw txsError;

      const { data: refunds, error: refundError } = await supabase.from('sale_refunds')
        .select('sale_id,created_at,amount,tip_amount').gte('created_at', startOfYesterday).lt('created_at', endOfDay);

      if (refundError) throw refundError;
      const refundLedger = (refunds ?? []).map(row => ({
        id: `refund:${row.sale_id}`, created_at: row.created_at,
        total_amount: Number(row.tip_amount) - Number(row.amount),
      }));
      const todayRefunds = refundLedger.filter(row => Date.parse(row.created_at) >= Date.parse(startOfDay));
      const todayTxs = allTxs?.filter((tx) => Date.parse(tx.created_at) >= Date.parse(startOfDay)) || [];
      const yesterdayTxs = allTxs?.filter((tx) => Date.parse(tx.created_at) >= Date.parse(startOfYesterday) && Date.parse(tx.created_at) < Date.parse(startOfDay)) || [];

      // Query 2: Historical daily revenue aggregates
      let serverRevenue: Array<{ date: string; total: number }> = [];

      try {
        const { data: viewData, error: viewError } = await supabase
          .from('v_daily_revenue')
          .select('date, total')
          .order('date', { ascending: true }).overrideTypes<{ date: string; total: number }[], { merge: false }>();

        if (viewError) throw viewError;
        
        serverRevenue = viewData?.map((item) => ({
          date: item.date,
          total: Number(item.total) || 0
        })) || [];
      } catch (err) {
        console.warn('v_daily_revenue view not available, falling back to lightweight direct select aggregation:', err);
        // Fallback: Query only total_amount and created_at columns from transactions (lightweight)
        const { data: fallbackTxs, error: fallbackError } = await supabase
          .from('transactions')
          .select('total_amount, tip_amount, created_at')
          .eq('status', 'Done').overrideTypes<Pick<DashboardSale, 'created_at' | 'tip_amount' | 'total_amount'>[], { merge: false }>();

        if (fallbackError) throw fallbackError;

        const dateMap: Record<string, number> = {};

        fallbackTxs?.forEach((tx) => {
          if (tx.created_at) {
            const d = new Date(tx.created_at);
            const dateStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }); // YYYY-MM-DD

            dateMap[dateStr] = (dateMap[dateStr] || 0) + (Number(tx.total_amount) || 0) - Number(tx.tip_amount ?? 0);
          }
        });

        serverRevenue = Object.entries(dateMap).map(([date, total]) => ({
          date,
          total
        })).sort((a, b) => a.date.localeCompare(b.date));
      }
      
      let count = todayTxs.length;
      const sum = todayTxs.reduce((acc, curr) => acc + Number(curr.total_amount) - Number(curr.tip_amount ?? 0), 0)
        + todayRefunds.reduce((total, row) => total + row.total_amount, 0);
      let yesterdayCount = yesterdayTxs.length;
      const yesterdaySum = yesterdayTxs.reduce((acc, curr) => acc + Number(curr.total_amount) - Number(curr.tip_amount ?? 0), 0)
        + refundLedger.filter(row => Date.parse(row.created_at) < Date.parse(startOfDay)).reduce((total, row) => total + row.total_amount, 0);
      
      const serviceCounts: Record<string, number> = {};
      
      todayTxs?.forEach((tx) => {
         tx.transaction_items?.forEach((item) => {
            if (item.service_id) {
               serviceCounts[item.service_id] = (serviceCounts[item.service_id] || 0) + Number(item.quantity || 1);
            }
         });
      });

      return {
        rawTxs: todayTxs,
        hourlySales: [...todayTxs, ...todayRefunds],
        recentTransactionIds: (allTxs || []).map(tx => tx.id),
        serverRevenue,
        count,
        sum,
        yesterdayCount,
        yesterdaySum,
        serviceCounts,
      };
    },
    enabled: isOnline,
  });

  return {
    offlineQueue,
    quarantinedCount,
    activeShift,
    shiftExpectedCash,
    systemSnapshot,
    clockDrift,
    integrityReport,
    onlineSalesData: onlineSalesData || {
      rawTxs: [],
      hourlySales: [],
      recentTransactionIds: [],
      serverRevenue: [],
      count: 0,
      sum: 0,
      yesterdayCount: 0,
      yesterdaySum: 0,
      serviceCounts: {},
    },
    isLoading: (isOnline && isLoadingOnline) || isLoadingOffline,
    refetch: () => {
      loadOfflineData();
      if (isOnline) refetchOnline();
    }
  };
}
export default useDashboardData;
