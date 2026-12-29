import {
  Activity,
  AlertTriangle,
  Database,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  QuarantinedMutation,
  QueuedMutation,
} from '../utils/storageAdapter';
import {
  getStorageAdapter,
  retryQuarantinedMutation,
} from '../utils/storageEngine';
import { flushMutationQueue } from '../utils/syncEngine';
import ActiveQueue from './sync/ActiveQueue';
import QuarantineQueue from './sync/QuarantineQueue';
import SyncMetricsPanel from './sync/SyncMetricsPanel';

type SyncMetrics = {
  total_sync_attempts: number;
  successful_syncs: number;
} & Partial<
  Record<
    '0-200ms' | '200-500ms' | '500-1000ms' | '1000-5000ms' | '>5000ms',
    number
  >
>;

type SyncState = { frozen?: boolean };

function queueTimestamp(item: QueuedMutation): number {
  const timestamp = Date.parse(item.created_at ?? '');

  return Number.isNaN(timestamp) ? Number.MAX_VALUE : timestamp;
}

export default function QueueInspector({
  userRole = 'Kasir/Front Desk',
}: {
  userRole?: string;
}) {
  const [activeQueue, setActiveQueue] = useState<QueuedMutation[]>([]);
  const [quarantined, setQuarantined] = useState<QuarantinedMutation[]>([]);
  const [metrics, setMetrics] = useState<SyncMetrics | null>(null);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [activeTab, setActiveTab] = useState<
    'active' | 'quarantine' | 'metrics'
  >('active');
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    try {
      const db = await getStorageAdapter();

      const [rawQueue, rawQuarantined, rawMetrics, rawState] =
        await Promise.all([
          db
            .getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE')
            .catch((): QueuedMutation[] => []),
          db
            .getAll<QuarantinedMutation>('QUARANTINED_MUTATIONS')
            .catch((): QuarantinedMutation[] => []),
          db
            .get<SyncMetrics>('SYNC_ENGINE_STATE', 'sync_metrics_histogram')
            .catch((): null => null),
          db
            .get<SyncState>('SYNC_ENGINE_STATE', 'state')
            .catch((): null => null),
        ]);

      const sortedQueue = [...rawQueue].sort(
        (a, b) => queueTimestamp(a) - queueTimestamp(b),
      );

      setActiveQueue(sortedQueue);
      setQuarantined(rawQuarantined);
      setMetrics(
        rawMetrics || {
          total_sync_attempts: 0,
          successful_syncs: 0,
          '0-200ms': 0,
          '200-500ms': 0,
          '500-1000ms': 0,
          '1000-5000ms': 0,
          '>5000ms': 0,
        },
      );
      setSyncState(rawState ?? null);
    } catch (err) {
      console.error('[QUEUE-INSPECTOR] Failed to load stores:', err);
    }
  };

  useEffect(() => {
    loadData();

    window.addEventListener('pos-queue-updated', loadData);
    window.addEventListener('fsrms-sync-complete', loadData);
    window.addEventListener('pwa-sync-complete', loadData);
    window.addEventListener('fsrms-observability-event', loadData);

    return () => {
      window.removeEventListener('pos-queue-updated', loadData);
      window.removeEventListener('fsrms-sync-complete', loadData);
      window.removeEventListener('pwa-sync-complete', loadData);
      window.removeEventListener('fsrms-observability-event', loadData);
    };
  }, []);

  const handleForceSync = async () => {
    setLoading(true);
    try {
      await flushMutationQueue();
      await loadData();
    } catch (err) {
      console.error('[QUEUE-INSPECTOR] Force sync failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteActive = async (id: string) => {
    try {
      const db = await getStorageAdapter();
      const tx = db.transaction(['OFFLINE_MUTATION_QUEUE'], 'readwrite');

      await tx.objectStore('OFFLINE_MUTATION_QUEUE').delete(id);
      await tx.done;

      window.dispatchEvent(new CustomEvent('pos-queue-updated'));
      await loadData();
    } catch (err) {
      console.error('[QUEUE-INSPECTOR] Failed to delete queue item:', err);
    }
  };

  const handleDeleteQuarantined = async (queueId: string) => {
    try {
      const db = await getStorageAdapter();
      const tx = db.transaction(['QUARANTINED_MUTATIONS'], 'readwrite');

      await tx.objectStore('QUARANTINED_MUTATIONS').delete(queueId);
      await tx.done;
      await loadData();
    } catch (err) {
      console.error(
        '[QUEUE-INSPECTOR] Failed to delete quarantined item:',
        err,
      );
    }
  };

  const handleRetryQuarantined = async (item: QuarantinedMutation) => {
    try {
      const restored = await retryQuarantinedMutation(item.queueId);

      if (!restored) return;

      window.dispatchEvent(new CustomEvent('pos-queue-updated'));
      await loadData();

      await flushMutationQueue();
    } catch (err) {
      console.error('[QUEUE-INSPECTOR] Failed to retry quarantined item:', err);
    }
  };

  const handleClearAll = async () => {
    if (
      !confirm(
        'Are you sure you want to clear the entire queue and quarantined database? This cannot be undone.',
      )
    ) {
      return;
    }

    try {
      const db = await getStorageAdapter();
      const tx = db.transaction(
        ['OFFLINE_MUTATION_QUEUE', 'QUARANTINED_MUTATIONS'],
        'readwrite',
      );

      const qStore = tx.objectStore('OFFLINE_MUTATION_QUEUE');
      const items = await qStore.getAll<QueuedMutation>();

      for (const item of items) {
        await qStore.delete(item.id);
      }

      const quarantineStore = tx.objectStore('QUARANTINED_MUTATIONS');
      const quarantinedItems =
        await quarantineStore.getAll<QuarantinedMutation>();

      for (const item of quarantinedItems) {
        await quarantineStore.delete(item.queueId);
      }

      await tx.done;
      window.dispatchEvent(new CustomEvent('pos-queue-updated'));
      await loadData();
    } catch (err) {
      console.error('[QUEUE-INSPECTOR] Failed to clear stores:', err);
    }
  };

  return (
    <div className='bg-surface border border-border-subtle rounded-2xl shadow-premium-md overflow-hidden flex flex-col font-sans'>
      {/* Header */}
      <div className='bg-surface border-b border-border-subtle/60 px-6 py-4.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4'>
        <div className='flex items-center gap-3'>
          <div className='w-10 h-10 rounded-xl bg-surface-dim flex items-center justify-center text-primary-muted'>
            <Database className='w-5 h-5' />
          </div>
          <div>
            <h3 className='text-sm font-bold text-on-surface uppercase tracking-wider'>
              Queue Inspector
            </h3>
            <p className='text-[11px] text-muted font-semibold mt-0.5'>
              Offline-first sync buffer controls and latency diagnostics.
            </p>
          </div>
        </div>

        {userRole === 'Owner/Manager' && (
          <div className='flex flex-wrap gap-2'>
            {syncState?.frozen && (
              <span className='bg-danger-container text-danger-strong border border-danger-border px-2.5 py-1.5 rounded-xl text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse'>
                <ShieldAlert className='w-3.5 h-3.5' />
                Engine Frozen
              </span>
            )}
            <button
              onClick={handleForceSync}
              disabled={loading || activeQueue.length === 0}
              className={`px-4 py-2 bg-surface-container text-primary border border-border-subtle hover:bg-secondary hover:text-on-solid disabled:opacity-55 transition-all rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-premium-sm`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Force Sync
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className='flex flex-wrap border-b border-border-subtle/50 bg-surface-container/20 px-2 sm:px-4'>
        <button
          onClick={() => setActiveTab('active')}
          className={`px-2 sm:px-4 py-3 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1.5 ${
            activeTab === 'active'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-light hover:text-primary'
          }`}
        >
          <Database className='w-3.5 h-3.5' />
          Active Buffer
          <span
            className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
              activeQueue.length > 0
                ? 'bg-secondary text-on-solid'
                : 'bg-neutral-surface text-muted '
            }`}
          >
            {activeQueue.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('quarantine')}
          className={`px-2 sm:px-4 py-3 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1.5 ${
            activeTab === 'quarantine'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-light hover:text-primary'
          }`}
        >
          <AlertTriangle className='w-3.5 h-3.5' />
          DLQ Quarantine
          <span
            className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
              quarantined.length > 0
                ? 'bg-danger text-on-solid animate-pulse'
                : 'bg-neutral-surface text-muted '
            }`}
          >
            {quarantined.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('metrics')}
          className={`px-2 sm:px-4 py-3 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1.5 ${
            activeTab === 'metrics'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-light hover:text-primary'
          }`}
        >
          <Activity className='w-3.5 h-3.5' />
          Telemetry Latency
        </button>
      </div>

      {/* Content */}
      <div className='p-3 sm:p-6 min-h-55 bg-surface'>
        {/* Active Tab */}
        {activeTab === 'active' && (
          <ActiveQueue
            activeQueue={activeQueue}
            userRole={userRole}
            handleDeleteActive={handleDeleteActive}
          />
        )}

        {/* Quarantine Tab */}
        {activeTab === 'quarantine' && (
          <QuarantineQueue
            quarantined={quarantined}
            userRole={userRole}
            handleRetryQuarantined={handleRetryQuarantined}
            handleDeleteQuarantined={handleDeleteQuarantined}
          />
        )}

        {/* Metrics Tab */}
        {activeTab === 'metrics' && <SyncMetricsPanel metrics={metrics} />}
      </div>

      {/* Danger Zone */}
      {userRole === 'Owner/Manager' && (
        <div className='border-t border-danger-soft bg-danger-container/20 px-6 py-4.5'>
          <div className='flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4'>
            <div className='space-y-0.5'>
              <p className='text-[10px] font-bold text-on-danger-container uppercase tracking-wider flex items-center gap-1.5'>
                <ShieldAlert className='w-3.5 h-3.5' />
                Danger Zone
              </p>
              <p className='text-xs text-danger font-semibold leading-relaxed'>
                Permanently deletes the entire active queue and quarantined
                store. This action cannot be undone.
              </p>
            </div>
            <button
              onClick={handleClearAll}
              className='shrink-0 px-4 py-2 bg-surface text-danger border border-danger-border hover:bg-danger hover:text-on-solid transition-all rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-premium-sm'
            >
              <Trash2 className='w-3.5 h-3.5' />
              Clear Inspector
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
