import {
  ChevronDown,
  ChevronUp,
  Database,
  ShieldCheck
} from 'lucide-react';
import { useState } from 'react';
import { usePagination } from '../../hooks/usePagination';
import type { SystemDiagnostics } from '../../utils/dashboardSelectors';
import Pagination from '../layout/Pagination';

interface DiagnosticsPanelProps {
  systemDiagnostics: SystemDiagnostics;
}

export default function DiagnosticsPanel({ systemDiagnostics }: DiagnosticsPanelProps) {
  const [isSystemDiagnosticsOpen, setIsSystemDiagnosticsOpen] = useState(false);
  const { rows, pagination } = usePagination(systemDiagnostics.localIssues ?? [], { pageSize: 5 });

  return (
    <section className="bg-surface border border-border-subtle rounded-2xl p-4 shadow-premium-sm">
      <button
        onClick={() => setIsSystemDiagnosticsOpen(!isSystemDiagnosticsOpen)}
        className="w-full flex flex-wrap gap-2 justify-between items-center text-xs font-bold text-on-surface uppercase tracking-wider cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4.5 h-4.5 text-gold-accent" />
          <span>SRE Diagnostics &amp; Telemetry Panel</span>
        </div>
        <div className="flex items-center gap-2 bg-surface-container border border-border-subtle px-2.5 py-1 rounded-xl text-[9px]">
          OWNER MODE
          {isSystemDiagnosticsOpen ? <ChevronUp className="w-3.5 h-3.5 text-gold-accent" /> : <ChevronDown className="w-3.5 h-3.5 text-gold-accent" />}
        </div>
      </button>

      {isSystemDiagnosticsOpen && (
        <div className="mt-4 pt-4 border-t border-border-subtle grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-semibold text-neutral-strong">
          <div className="space-y-4">
            <h4 className="text-[10px] font-bold text-on-surface uppercase tracking-widest border-b border-neutral-surface pb-1">Circuit Breaker &amp; Clock Sync</h4>

            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="bg-surface-container p-3 rounded-xl border border-border-subtle">
                <span className="text-[9px] font-bold text-muted-light uppercase block mb-1">Breaker Status</span>
                <span className={`text-xs font-bold ${systemDiagnostics.circuitBreakerStatus === 'CLOSED' ? 'text-success-strong' : 'text-danger'}`}>
                  {systemDiagnostics.circuitBreakerStatus}
                </span>
              </div>
              <div className="bg-surface-container p-3 rounded-xl border border-border-subtle">
                <span className="text-[9px] font-bold text-muted-light uppercase block mb-1">Sync Failures</span>
                <span className="text-xs font-bold text-danger">{systemDiagnostics.circuitBreakerFailures}</span>
              </div>
              <div className="bg-surface-container p-3 rounded-xl border border-border-subtle col-span-2 flex justify-between items-center">
                <div>
                  <span className="text-[9px] font-bold text-muted-light uppercase block mb-1">Clock Drift</span>
                  <span className="text-xs font-bold text-on-surface">{systemDiagnostics.clockDriftMs} ms</span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${Math.abs(systemDiagnostics.clockDriftMs) < 5000 ? 'bg-success-soft text-success-strong' : 'bg-warning-soft text-gold-accent'}`}>
                  {Math.abs(systemDiagnostics.clockDriftMs) < 5000 ? 'NORMAL' : 'DRIFTED'}
                </span>
              </div>
            </div>

            <div className="bg-surface-container p-3 rounded-xl border border-border-subtle flex justify-between items-center font-mono">
              <span className="text-xs text-muted">Integrity Checker Status</span>
              <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${systemDiagnostics.integrityStatus === 'CLEAN' ? 'bg-success-soft text-success-strong' : 'bg-danger-soft text-danger'}`}>
                {systemDiagnostics.integrityStatus}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="text-[10px] font-bold text-on-surface uppercase tracking-widest border-b border-neutral-surface pb-1">Dead Letter Queue (Quarantined)</h4>
            {systemDiagnostics.localIssues && systemDiagnostics.localIssues.length > 0 ? (
              <div className="space-y-2 border border-danger-soft p-2 rounded-xl bg-danger-container/50">
                {rows.map((issue, index) => (
                  <div key={pagination.start + index} className="p-2.5 bg-surface rounded-lg border border-danger-border/50 font-mono text-xs leading-tight space-y-1 wrap-anywhere">
                    <div className="flex justify-between items-center text-on-danger-container">
                      <span className="font-bold">{issue.type}</span>
                      <span className="text-muted-light text-[10px]">{issue.quarantinedAt?.split('T')[1]?.substring(0, 8)}</span>
                    </div>
                    <p className="text-muted truncate">Err: {issue.reason}</p>
                    <span className="text-muted-light text-[10px] block select-all">Correlation: {issue.correlationId}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-success-container border border-success-border text-success-strong p-4 rounded-xl text-center flex flex-col items-center justify-center gap-1 min-h-[120px]">
                <Database className="w-6 h-6 text-success-strong mb-1" />
                <p className="text-xs font-bold">Dead Letter Queue Clean</p>
                <p className="text-[10px] text-success-strong/80">No quarantined sync mutations detected.</p>
              </div>
            )}
            <Pagination label="diagnostik sinkronisasi" {...pagination} />
          </div>
        </div>
      )}
    </section>
  );
}
