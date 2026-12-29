import {
  Clock
} from 'lucide-react';

type SyncMetrics = {
  total_sync_attempts: number;
  successful_syncs: number;
} & Partial<Record<'0-200ms' | '200-500ms' | '500-1000ms' | '1000-5000ms' | '>5000ms', number>>;

interface SyncMetricsPanelProps {
  metrics: SyncMetrics | null;
}

export default function SyncMetricsPanel({ metrics }: SyncMetricsPanelProps) {
  const getPercent = (value: number, total: number) => {
    if (!total || total === 0) return 0;

    return Math.round((value / total) * 100);
  };

  return (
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
  );
}
