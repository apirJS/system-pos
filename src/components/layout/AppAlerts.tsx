import {
  AlertCircle,
  Lock
} from 'lucide-react';
import { errorMessage } from '../../lib/errorMessage';
import type { SystemUser, WorkspaceRole } from '../../types';

type AlertDetail = { reason?: string; message?: string };

interface AppAlertsProps {
  currentUser: SystemUser;
  userRole: WorkspaceRole;
  quarantinedCount: number;
  onOpenSettings: () => void;
  softAlert: AlertDetail | null;
  hardFailure: AlertDetail | null;
  syncEngineState: { frozen: boolean; reason?: string } | null;
  setSoftAlert: (value: null) => void;
  setHardFailure: (value: null) => void;
  setSyncEngineState: (value: null) => void;
}

export default function AppAlerts({ currentUser, userRole, quarantinedCount, onOpenSettings, softAlert, hardFailure, syncEngineState, setSoftAlert, setHardFailure, setSyncEngineState }: AppAlertsProps) {
  return (
    <>
      {hardFailure && (
        <div className="bg-danger-strong text-on-solid font-semibold text-xs px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shadow-premium-md select-none z-20">
          <div className="flex items-center gap-3 min-w-0 wrap-anywhere">
            <AlertCircle className="w-4 h-4 text-on-solid shrink-0 animate-bounce" />
            <span>
              CRITICAL SYSTEM HARD FAILURE: {hardFailure.reason || hardFailure.message || 'System corruption or queue overflow detected. Operations frozen.'}
            </span>
          </div>
          <button
            onClick={() => setHardFailure(null)}
            className="bg-surface text-on-danger-container px-3 py-1 rounded text-[10px] font-bold shadow-premium-sm hover:bg-danger-container uppercase tracking-widest cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {softAlert && (
        <div className="bg-warning text-on-solid font-semibold text-xs px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shadow-premium-md select-none z-20">
          <div className="flex items-center gap-3 min-w-0 wrap-anywhere">
            <AlertCircle className="w-4 h-4 text-on-solid shrink-0" />
            <span>
              SYSTEM WARNING: {softAlert.reason || softAlert.message || 'Minor transaction mismatch or queue limit warning.'}
            </span>
          </div>
          <button
            onClick={() => setSoftAlert(null)}
            className="bg-surface text-warning-strong px-3 py-1 rounded text-[10px] font-bold shadow-premium-sm hover:bg-warning-container uppercase tracking-widest cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {syncEngineState?.frozen && (
        <div className="bg-on-danger-container text-on-solid font-semibold text-xs px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shadow-premium-md select-none z-20">
          <div className="flex items-center gap-3 min-w-0 wrap-anywhere">
            <Lock className="w-4 h-4 text-on-solid shrink-0" />
            <span>
              SYNC ENGINE FROZEN: {syncEngineState.reason || 'Sync engine has been locked due to safety anomaly check.'}
            </span>
          </div>
          {userRole === 'Owner/Manager' ? (
            <button
              onClick={async () => {
                const { resumeSyncEngine } = await import('../../utils/controlPlane');

                try {
                  await resumeSyncEngine(currentUser);
                  setSyncEngineState(null);
                } catch (err) {
                  alert(errorMessage(err, 'Sinkronisasi belum bisa dilanjutkan.'));
                }
              }}
              className="bg-surface text-on-danger-container px-3 py-1 rounded text-[10px] font-bold shadow-premium-sm hover:bg-danger-container uppercase tracking-widest cursor-pointer"
            >
              Resume Engine
            </button>
          ) : (
            <span className="text-[10px] opacity-75 italic">Only Owner/Manager can resume</span>
          )}
        </div>
      )}

      {quarantinedCount > 0 && (
        <div className="bg-danger text-on-solid font-semibold text-xs px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shadow-premium-md select-none anim-pulse z-20">
          <div className="flex items-center gap-3 min-w-0 wrap-anywhere">
            <AlertCircle className="w-4 h-4 text-on-solid shrink-0 animate-bounce" />
            <span>⚠ PERINGATAN: Terdapat {quarantinedCount} transaksi terisolasi (Quarantine) yang gagal disinkronkan ke server. Hubungi Tim IT segera!</span>
          </div>
          <button
            onClick={onOpenSettings}
            className="bg-surface text-danger-strong px-3 py-1 rounded text-[10px] font-bold shadow-premium-sm hover:bg-danger-container uppercase tracking-widest cursor-pointer"
          >
            Buka Pengaturan IT
          </button>
        </div>
      )}
    </>
  );
}
