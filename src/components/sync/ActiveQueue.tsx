import {
  CheckCircle,
  Trash2
} from 'lucide-react';
import { usePagination } from '../../hooks/usePagination';
import type { QueuedMutation } from '../../utils/storageAdapter';
import Pagination from '../layout/Pagination';

interface ActiveQueueProps {
  activeQueue: QueuedMutation[];
  userRole: string;
  handleDeleteActive: (id: string) => Promise<void>;
}

export default function ActiveQueue({ activeQueue, userRole, handleDeleteActive }: ActiveQueueProps) {
  const { rows, pagination } = usePagination(activeQueue, { pageSize: 5 });

  return (
    <div className="space-y-4">
      {activeQueue.length > 0 ? (
        <div className="border border-border-subtle rounded-xl responsive-table-container shadow-premium-sm">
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
              {rows.map((item) => (
                <tr key={item.id} className="hover:bg-surface-container/10 transition-colors">
                  <td data-label="Type" className="p-3">
                    <span className="bg-surface-dim text-on-surface border border-outline-variant/50 px-2 py-0.5 rounded-md text-[9px] font-bold uppercase font-mono">
                      {item.type}
                    </span>
                  </td>
                  <td data-label="Queue ID" className="p-3 font-mono text-[10px] text-muted-light">{item.id.substring(0, 8)}...</td>
                  <td data-label="Retries" className="p-3">
                    <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${item.retryCount > 0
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
      <Pagination label="antrean sinkronisasi aktif" {...pagination} />
    </div>
  );
}
