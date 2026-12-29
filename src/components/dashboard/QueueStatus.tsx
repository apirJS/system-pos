import {
  CheckCircle2,
  Database
} from 'lucide-react';

interface QueueStatusProps {
  queueCount: number;
  isOnline: boolean;
}

export default function QueueStatus({ queueCount, isOnline }: QueueStatusProps) {
  return (
    <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 shadow-premium-md flex flex-col justify-between min-h-[220px]">
      <div>
        <h3 className="text-sm font-semibold text-on-surface mb-4 uppercase tracking-wider flex items-center gap-1.5">
          <Database className="w-4 h-4 text-primary-muted" />
          Queue Sync Health
        </h3>
        <div className="space-y-4">
          <div className="bg-surface-container p-3.5 rounded-xl border border-border-subtle flex justify-between items-center">
            <div>
              <span className="text-[9px] font-bold text-muted uppercase tracking-wider block">Antrean Lokal</span>
              <span className="text-lg font-bold text-on-surface font-mono">{queueCount} Records</span>
            </div>
            {queueCount > 0 && isOnline && (
              <button
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('pos-queue-updated'));
                  }
                }}
                className="bg-surface border border-border-subtle text-on-surface hover:bg-surface-container text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-xl transition-all cursor-pointer"
              >
                Sync Queue
              </button>
            )}
          </div>

          {queueCount > 0 ? (
            <div className="text-[10px] font-medium text-gold-accent bg-surface-container border border-border-subtle rounded-xl p-3 leading-relaxed">
              ⚠️ Ada {queueCount} data menunggu diunggah. Sinkronisasi otomatis berjalan di latar belakang.
            </div>
          ) : (
            <div className="text-[10px] font-semibold text-success-strong bg-surface-container border border-border-subtle rounded-xl p-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-success-strong" />
              Semua transaksi tersinkronisasi 100% dengan cloud.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
