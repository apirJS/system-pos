import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { WorkspaceRole } from '../types';
import { runAllAnomalyChecks, startOfflineTracking } from '../utils/anomalyDetector';
import { runIntegrityCheck } from '../utils/integrityChecker';
import { hasInvalidCustomerIds, runCustomerIdRecovery } from '../utils/recoveryMigration';
import { bootstrapPublicCredentials } from '../utils/storageEngine';

export async function triggerManualSync() {
  try {
    const worker = navigator.serviceWorker?.controller;

    if (worker) {
      worker.postMessage({ type: 'BACKGROUND_SYNC_TRIGGER' });

      return;
    }

    const { flushMutationQueue } = await import('../utils/syncEngine');

    await flushMutationQueue();
  } catch (err) {
    console.error("Critical failure executing FIFO sync:", err);
  }
}

interface AppSyncOptions {
  isLoggedIn: boolean;
  isOnline: boolean;
  userRole: WorkspaceRole;
  loadQueueCounts: () => Promise<void>;
  suspendServerSession: () => Promise<void>;
  fetchServices: () => Promise<void>;
  fetchCustomers: () => Promise<void>;
  refreshProducts: () => Promise<void>;
}

export function useAppSync({
  isLoggedIn, isOnline, userRole, loadQueueCounts, suspendServerSession, fetchServices, fetchCustomers, refreshProducts,
}: AppSyncOptions) {
  const queryClient = useQueryClient();
  const [isAuthReady, setIsAuthReady] = useState(false);

  const runIntegrityAndAnomalyChecks = async () => {
    if (!isLoggedIn) return;
    try {
      const { supabase } = await import('../lib/supabaseClient');

      if (userRole !== 'Owner/Manager') await runIntegrityCheck(null, { silent: true });
      await runAllAnomalyChecks(supabase, null);
    } catch (err) {
      console.error('[App] Error running integrity/anomaly checks:', err);
    }
  };

  useEffect(() => {
    let monitorId: ReturnType<typeof startOfflineTracking> | null = null;

    if (!isOnline) {
      monitorId = startOfflineTracking();
    }

    return () => {
      if (monitorId) clearInterval(monitorId);
    };
  }, [isOnline]);

  // Atomic Invalidation & CustomEvent Listener
  useEffect(() => {
    const handleQueueUpdated = () => {
      loadQueueCounts();
      if (isLoggedIn && isOnline) void triggerManualSync();
    };

    const handleSyncComplete = () => {
      loadQueueCounts();
      if (isOnline) {
        queryClient.invalidateQueries({ queryKey: ['dashboard-sales'] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        void refreshProducts();
        fetchServices();
        fetchCustomers(); // FIX: Refresh customers after sync so newly-synced records appear in the UI
        runIntegrityAndAnomalyChecks();
      }
    };

    const handleCustomerCreated = () => {
      fetchCustomers();
    };

    const handleWorkerSync = (event: MessageEvent) => {
      if (event.data?.type !== 'MUTATION_SYNC_RESULT') return;
      if (event.data.result?.sessionRequired) {
        handleServerSessionRequired();

        return;
      }

      handleSyncComplete();
      window.dispatchEvent(new CustomEvent('pwa-sync-complete'));
    };

    const handleServerSessionRequired = () => {
      if (isLoggedIn) void suspendServerSession().catch(err => console.warn('Failed to update local session:', err));
    };

    navigator.serviceWorker?.addEventListener('message', handleWorkerSync);
    window.addEventListener('pos-queue-updated', handleQueueUpdated);
    window.addEventListener('global-sync-complete', handleSyncComplete);
    window.addEventListener('customer-created', handleCustomerCreated);
    window.addEventListener('pos-server-session-required', handleServerSessionRequired);

    return () => {
      navigator.serviceWorker?.removeEventListener('message', handleWorkerSync);
      window.removeEventListener('pos-queue-updated', handleQueueUpdated);
      window.removeEventListener('global-sync-complete', handleSyncComplete);
      window.removeEventListener('customer-created', handleCustomerCreated);
      window.removeEventListener('pos-server-session-required', handleServerSessionRequired);
    };
  }, [isLoggedIn, isOnline, queryClient]);

  useEffect(() => {
    loadQueueCounts();
    runIntegrityAndAnomalyChecks();
  }, [isLoggedIn, isOnline, userRole]);

  useEffect(() => {
    // Customer ID Recovery Migration
    // Repairs any customer whose id was generated with Math.random (short string)
    // instead of crypto.randomUUID(). Runs once on startup; skipped on clean systems.
    const runIdRecovery = async () => {
      try {
        const needsRepair = await hasInvalidCustomerIds();

        if (needsRepair) {
          console.warn('[App] Invalid customer IDs detected. Running recovery migration...');
          const stats = await runCustomerIdRecovery();

          console.log('[App] Recovery migration complete:', stats);
          // Refresh customer list so repaired customers appear immediately
          await fetchCustomers();
        }
      } catch (err) {
        console.error('[App] Recovery migration failed:', err);
      }
    };

    runIdRecovery();
  }, []);

  // Bootstrap: Simpan supabaseUrl & supabaseAnonKey ke IndexedDB saat mount.
  // WAJIB dilakukan dari main thread sebelum SW membutuhkan credentials.
  // import.meta.env tidak tersedia di Service Worker context, sehingga nilai ini
  // harus di-relay melalui IndexedDB oleh main thread.
  useEffect(() => {
    const bootstrapSWCredentials = async () => {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseAnonKey) {
        console.error('Bootstrap: VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY tidak terbaca. Service Worker tidak akan bisa sync!');

        return;
      }

      try {
        await bootstrapPublicCredentials(supabaseUrl, supabaseAnonKey);
        setIsAuthReady(true);
      } catch (err) {
        console.error('Bootstrap: Gagal menyimpan public credentials ke IndexedDB.', err);
      }
    };

    bootstrapSWCredentials();
  }, []);

  return isAuthReady;
}
