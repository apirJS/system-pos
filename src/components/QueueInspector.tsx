import type { QueuedMutation, QuarantinedMutation } from '../utils/storageAdapter';
import { useState, useEffect } from 'react';
import { 
  Database, 
  Trash2, 
  RefreshCw, 
  Play, 
  AlertTriangle, 
  Activity, 
  ShieldAlert, 
  CheckCircle,
  Clock
} from 'lucide-react';
import { getStorageAdapter, retryQuarantinedMutation } from '../utils/storageEngine';
import { flushMutationQueue } from '../utils/syncEngine';

type SyncMetrics = {
  total_sync_attempts: number;
  successful_syncs: number;
} & Partial<Record<'0-200ms' | '200-500ms' | '500-1000ms' | '1000-5000ms' | '>5000ms', number>>;

type SyncState = { frozen?: boolean };

export default function QueueInspector({ userRole = 'Kasir/Front Desk' }: { userRole?: string }) {
  const [activeQueue, setActiveQueue] = useState<QueuedMutation[]>([]);
  const [quarantined, setQuarantined] = useState<QuarantinedMutation[]>([]);
  const [metrics, setMetrics] = useState<SyncMetrics | null>(null);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'quarantine' | 'metrics'>('active');
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    try {
      const db = await getStorageAdapter();
      
      const [rawQueue, rawQuarantined, rawMetrics, rawState] = await Promise.all([
        db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE').catch((): QueuedMutation[] => []),
        db.getAll<QuarantinedMutation>('QUARANTINED_MUTATIONS').catch((): QuarantinedMutation[] => []),
        db.get<SyncMetrics>('SYNC_ENGINE_STATE', 'sync_metrics_histogram').catch((): null => null),
        db.get<SyncState>('SYNC_ENGINE_STATE', 'state').catch((): null => null)
      ]);

      const sortedQueue = [...rawQueue].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );

      setActiveQueue(sortedQueue);
      setQuarantined(rawQuarantined);
      setMetrics(rawMetrics || {
        total_sync_attempts: 0,
        successful_syncs: 0,
        '0-200ms': 0,
        '200-500ms': 0,
        '500-1000ms': 0,
        '1000-5000ms': 0,
        '>5000ms': 0
      });
      setSyncState(rawState);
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
      console.error('[QUEUE-INSPECTOR] Failed to delete quarantined item:', err);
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
    if (!confirm('Are you sure you want to clear the entire queue and quarantined database? This cannot be undone.')) {
      return;
    }

    try {
      const db = await getStorageAdapter();
      const tx = db.transaction(['OFFLINE_MUTATION_QUEUE', 'QUARANTINED_MUTATIONS'], 'readwrite');
      
      const qStore = tx.objectStore('OFFLINE_MUTATION_QUEUE');
      const items = await qStore.getAll<QueuedMutation>();

      for (const item of items) {
        await qStore.delete(item.id);
      }

      const quarantineStore = tx.objectStore('QUARANTINED_MUTATIONS');
      const quarantinedItems = await quarantineStore.getAll<QuarantinedMutation>();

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

  const getPercent = (value: number, total: number) => {
    if (!total || total === 0) return 0;

    return Math.round((value / total) * 100);
  };

  return (
    <div className="bg-surface border border-border-subtle rounded-2xl shadow-premium-md overflow-hidden flex flex-col font-sans">
      {/* Header */}
      <div className="bg-surface border-b border-border-subtle/60 px-6 py-4.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface-dim flex items-center justify-center text-primary-muted">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">Queue Inspector</h3>
            <p className="text-[11px] text-muted font-semibold mt-0.5">Offline-first sync buffer controls and latency diagnostics.</p>
          </div>
        </div>
        
        {userRole === 'Owner/Manager' && (
          <div className="flex flex-wrap gap-2">
            {syncState?.frozen && (
              <span className="bg-danger-container text-danger-strong border border-danger-border px-2.5 py-1.5 rounded-xl text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                <ShieldAlert className="w-3.5 h-3.5" />
                Engine Frozen
              </span>
            )}
            <button
              onClick={handleForceSync}
              disabled={loading || activeQueue.length === 0}
              className={`px-4 py-2 bg-surface-container text-primary border border-border-subtle hover:bg-secondary hover:text-on-solid disabled:opacity-55 transition-all rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-premium-sm`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Force Sync
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-border-subtle/50 bg-surface-container/20 px-2 sm:px-4">
        <button
          onClick={() => setActiveTab('active')}
          className={`px-2 sm:px-4 py-3 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1.5 ${
            activeTab === 'active' 
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-light hover:text-primary'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          Active Buffer
          <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
            activeQueue.length > 0 ? 'bg-secondary text-on-solid' : 'bg-neutral-surface text-muted bg-neutral-surface'
          }`}>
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
          <AlertTriangle className="w-3.5 h-3.5" />
          DLQ Quarantine
          <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
            quarantined.length > 0 ? 'bg-danger text-on-solid animate-pulse' : 'bg-neutral-surface text-muted bg-neutral-surface'
          }`}>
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
          <Activity className="w-3.5 h-3.5" />
          Telemetry Latency
        </button>
      </div>

      {/* Content */}
      <div className="p-3 sm:p-6 min-h-[220px] bg-surface">
        {/* Active Tab */}
        {activeTab === 'active' && (
          <div className="space-y-4">
            {activeQueue.length > 0 ? (
              <div className="border border-border-subtle rounded-xl responsive-table-container overflow-y-auto max-h-80 shadow-premium-sm">
                <table className="responsive-table w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-surface-container/10 border-b border-border-subtle text-muted-light font-bold uppercase tracking-wider text-[9px]">
                      <th className="p-3">Type</th>
                      <th className="p-3">ID / Queue ID</th>
                      <th className="p-3">Retries</th>
                      <th className="p-3">Correlation ID</th>
                      <th className="p-3">Timestamp</th>
                      {userRole === 'Owner/Manager' && <th className="p-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/30 text-muted font-semibold">
                    {activeQueue.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-container/10 transition-colors">
                        <td data-label="Type" className="p-3">
                          <span className="bg-surface-dim text-on-surface border border-outline-variant/50 px-2 py-0.5 rounded-md text-[9px] font-bold uppercase font-mono">
                            {item.type}
                          </span>
                        </td>
                        <td data-label="Queue ID" className="p-3 font-mono text-[10px] text-muted-light">{item.id.substring(0, 8)}...</td>
                        <td data-label="Retries" className="p-3">
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                            item.retryCount > 0 
                              ? 'bg-warning-container text-warning-strong border-warning-border'
                              : 'bg-success-container text-on-success-container border-success-border'
                          }`}>
                            {item.retryCount || 0} / 5
                          </span>
                        </td>
                        <td data-label="Correlation ID" className="p-3 font-mono text-[9px] text-muted-light">{item.correlationId || 'N/A'}</td>
                        <td data-label="Timestamp" className="p-3 text-[10px] text-muted-light">{new Date(item.created_at || Date.now()).toLocaleTimeString()}</td>
                        {userRole === 'Owner/Manager' && (
                          <td data-label="Actions" className="p-3 text-right">
                            <button
                              onClick={() => handleDeleteActive(item.id)}
                              className="text-placeholder hover:text-danger p-1 cursor-pointer transition-colors"
                              title="Drop mutation"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-12 bg-surface-container/10 border border-dashed border-border-subtle rounded-2xl">
                <CheckCircle className="w-9 h-9 text-success-strong mx-auto mb-2" />
                <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">Sync Queue Empty</h4>
                <p className="text-[11px] text-muted-light font-semibold mt-1">All mutations have been synchronized successfully.</p>
              </div>
            )}
          </div>
        )}

        {/* Quarantine Tab */}
        {activeTab === 'quarantine' && (
          <div className="space-y-4">
            {quarantined.length > 0 ? (
              <div className="space-y-3.5 max-h-80 overflow-y-auto">
                {quarantined.map((item) => (
                  <div key={item.queueId} className="border border-danger-border bg-danger-container/30 rounded-xl p-4 text-xs flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div className="space-y-2 grow min-w-0 w-full sm:w-auto wrap-anywhere">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-danger-soft text-on-danger-container border border-danger-border px-2 py-0.5 rounded-md text-[9px] font-bold uppercase font-mono">
                          {item.type}
                        </span>
                        <span className="text-[9px] font-bold text-on-surface font-mono">
                          QueueID: {item.queueId.substring(0, 8)}...
                        </span>
                        <span className="text-[9px] font-bold bg-neutral-surface text-neutral-strong px-2 py-0.5 rounded-md border border-neutral-border font-mono">
                          CorrelID: {item.correlationId || 'N/A'}
                        </span>
                      </div>
                      
                      <div className="text-[10px] font-bold text-on-danger-container font-mono bg-surface border border-danger-border p-3 rounded-xl whitespace-pre-wrap max-w-full wrap-anywhere shadow-premium-sm">
                        <span className="font-bold block text-on-danger-container uppercase text-[9px] mb-1">Incident Trace Log:</span>
                        {item.errorLog || item.incident_metadata?.error || 'Unknown Non-Transient Sync error'}
                      </div>
                      
                      <div className="text-[10px] text-muted-light flex flex-wrap gap-2 sm:gap-4 font-semibold">
                        <span>Quarantined At: {new Date(item.quarantinedAt).toLocaleString()}</span>
                        <span>Total Retry Attempts: {item.retryCount}</span>
                      </div>
                    </div>

                    {userRole === 'Owner/Manager' ? (
                      <div className="flex gap-2 w-full sm:w-auto flex-row sm:flex-col justify-end shrink-0">
                        <button
                          onClick={() => handleRetryQuarantined(item)}
                          className="bg-surface hover:bg-success hover:text-on-solid border border-success-border text-success px-3 py-2 rounded-xl text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 flex-1 sm:flex-initial cursor-pointer transition-all shadow-premium-sm"
                          title="Reset retry count and append back to Active queue"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Re-Queue
                        </button>
                        <button
                          onClick={() => handleDeleteQuarantined(item.queueId)}
                          className="bg-surface hover:bg-danger hover:text-on-solid border border-danger-border text-danger-strong px-3 py-2 rounded-xl text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 flex-1 sm:flex-initial cursor-pointer transition-all shadow-premium-sm"
                        >
                          <Trash2 className="w-3 h-3" />
                          Discard
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end text-right w-full sm:w-auto shrink-0">
                        <span className="text-[10px] text-muted-light font-semibold italic">Hanya Owner yang dapat re-queue/discard</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 bg-surface-container/10 border border-dashed border-border-subtle rounded-2xl">
                <CheckCircle className="w-9 h-9 text-success-strong mx-auto mb-2" />
                <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">DLQ Healthy &amp; Clear</h4>
                <p className="text-[11px] text-muted-light font-semibold mt-1">No transactions have been quarantined. Zero non-transient mutations.</p>
              </div>
            )}
          </div>
        )}

        {/* Metrics Tab */}
        {activeTab === 'metrics' && (
          <div className="space-y-6">
            {/* Counts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-surface-container/10 border border-border-subtle/60 rounded-xl p-4 text-center shadow-premium-sm">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-light">Sync Attempts</span>
                <p className="text-lg font-bold text-on-surface mt-1 font-mono">{metrics?.total_sync_attempts || 0}</p>
              </div>
              <div className="bg-success-container/30 border border-success-border/60 rounded-xl p-4 text-center shadow-premium-sm">
                <span className="text-[10px] font-bold uppercase tracking-wider text-on-success-container">Successful Syncs</span>
                <p className="text-lg font-bold text-success-strong mt-1 font-mono">{metrics?.successful_syncs || 0}</p>
              </div>
              <div className="bg-surface-dim/40 border border-outline-variant/50 rounded-xl p-4 text-center shadow-premium-sm">
                <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface">Sync Success Rate</span>
                <p className="text-lg font-bold text-primary mt-1 font-mono">
                  {getPercent(metrics?.successful_syncs, metrics?.total_sync_attempts)}%
                </p>
              </div>
            </div>

            {/* Latency distribution */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-primary-muted" />
                Latency Distribution Histogram
              </h4>
              
              <div className="space-y-3">
                {([
                  { label: '0-200 ms (Optimized)', key: '0-200ms', color: 'bg-success' },
                  { label: '200-500 ms (Normal)', key: '200-500ms', color: 'bg-success-accent' },
                  { label: '500-1000 ms (Degraded)', key: '500-1000ms', color: 'bg-warning-accent' },
                  { label: '1000-5000 ms (Poor)', key: '1000-5000ms', color: 'bg-warning-intense' },
                  { label: '>5000 ms (Timeout risk)', key: '>5000ms', color: 'bg-danger' }
                ] as const).map((bucket) => {
                  const count = metrics?.[bucket.key] || 0;
                  const total = (metrics?.['0-200ms'] || 0) + (metrics?.['200-500ms'] || 0) + (metrics?.['500-1000ms'] || 0) + (metrics?.['1000-5000ms'] || 0) + (metrics?.['>5000ms'] || 0);
                  const percent = getPercent(count, total);
                  
                  return (
                    <div key={bucket.key} className="space-y-1">
                      <div className="flex flex-wrap gap-1 justify-between text-xs font-semibold text-neutral-strong">
                        <span>{bucket.label}</span>
                        <span className="font-mono text-[11px]">{count} ({percent}%)</span>
                      </div>
                      <div className="w-full bg-surface-container/30 border border-border-subtle/30 h-2.5 rounded-full overflow-hidden">
                        <div 
                          className={`${bucket.color} h-full transition-all duration-500`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Danger Zone */}
      {userRole === 'Owner/Manager' && (
        <div className="border-t border-danger-soft bg-danger-container/20 px-6 py-4.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-[10px] font-bold text-on-danger-container uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Danger Zone
              </p>
              <p className="text-xs text-danger font-semibold leading-relaxed">
                Permanently deletes the entire active queue and quarantined store. This action cannot be undone.
              </p>
            </div>
            <button
              onClick={handleClearAll}
              className="shrink-0 px-4 py-2 bg-surface text-danger border border-danger-border hover:bg-danger hover:text-on-solid transition-all rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-premium-sm"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Inspector
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
