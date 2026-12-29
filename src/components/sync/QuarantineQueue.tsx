import {
  CheckCircle,
  Play,
  Trash2
} from 'lucide-react';
import { usePagination } from '../../hooks/usePagination';
import type { QuarantinedMutation } from '../../utils/storageAdapter';
import Pagination from '../layout/Pagination';

interface QuarantineQueueProps {
  quarantined: QuarantinedMutation[];
  userRole: string;
  handleRetryQuarantined: (item: QuarantinedMutation) => Promise<void>;
  handleDeleteQuarantined: (id: string) => Promise<void>;
}

export default function QuarantineQueue({ quarantined, userRole, handleRetryQuarantined, handleDeleteQuarantined }: QuarantineQueueProps) {
  const { rows, pagination } = usePagination(quarantined, { pageSize: 5 });

  return (
    <div className="space-y-4">
      {quarantined.length > 0 ? (
        <div className="space-y-3.5">
          {rows.map((item) => (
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
      <Pagination label="karantina sinkronisasi" {...pagination} />
    </div>
  );
}
