import {
  Bell,
  CheckCircle,
  CloudOff,
  Lock,
  User
} from 'lucide-react';
import type { SystemUser, WorkspaceRole } from '../../types';

interface AppHeaderProps {
  isOnline: boolean;
  isNetworkOnline: boolean;
  pendingSyncCount: number;
  currentUser: SystemUser;
  userRole: WorkspaceRole;
  lockTerminal: () => void;
  notificationsCount: number;
  onReauthenticate: () => void;
  onDismissNotifications: () => void;
}

export default function AppHeader({ isOnline, isNetworkOnline, pendingSyncCount, currentUser, userRole, lockTerminal, notificationsCount, onReauthenticate, onDismissNotifications }: AppHeaderProps) {
  return (
    <header className="bg-surface border-b border-outline-variant grid grid-cols-[minmax(0,1fr)_auto] sm:flex sm:flex-wrap justify-between items-center gap-x-2 gap-y-1 px-3 sm:px-5 xl:px-8 py-2 sm:py-3 min-h-16 w-full shrink-0 z-10 transition-all shadow-premium-sm">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <span className="text-xs font-bold uppercase tracking-widest text-primary select-none font-mono">AuraDesk</span>
        <div className="hidden sm:block h-4 w-px bg-outline-variant" />
        <span className="hidden sm:block text-xs font-semibold text-outline uppercase tracking-wider font-mono">Console View</span>
      </div>

      <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-4 min-w-0">

        {/* Interactive Network status Simulation tool removed */}

        {/* Dynamic Status Display alert */}
        {isOnline ? (
          <div className="bg-success-container text-success-strong font-bold text-[11px] px-2 sm:px-3.5 py-1.5 rounded-full flex items-center gap-1.5 min-w-0 w-fit col-start-1 row-start-2 border border-success-border select-none anim-fade-in font-mono">
            <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Supabase Connected</span>
          </div>
        ) : isNetworkOnline ? (
          <button type="button" onClick={onReauthenticate} className="btn-secondary min-h-12 col-start-1 row-start-2">
            Masuk kembali untuk sinkronisasi
          </button>
        ) : (
          <div className="bg-warning-container text-on-warning-container font-semibold text-[11px] px-2 sm:px-3.5 py-1.5 rounded-full flex items-center gap-1.5 min-w-0 w-fit col-start-1 row-start-2 shadow-premium-sm border border-warning-border select-none anim-pulse font-mono">
            <CloudOff className="w-3.5 h-3.5 text-warning" />
            <span>{pendingSyncCount} Antrean Offline (IndexedDB)</span>
          </div>
        )}

        {/* User Session Badge — menampilkan nama & role dari Supabase Auth JWT */}
        <div className="flex items-center gap-2 min-w-0 col-start-2 row-start-2 bg-surface-container px-2 sm:px-3 py-1.5 rounded-lg border border-outline-variant/60">
          <User className="w-3.5 h-3.5 text-primary shrink-0" />
          <div className="flex flex-col min-w-0 leading-tight">
            <span className="text-[11px] font-bold text-on-surface truncate max-w-30">
              {currentUser.nama_lengkap || currentUser.email}
            </span>
            <span className="text-xs font-semibold text-outline font-mono uppercase tracking-wider">
              {userRole === 'Terapis' ? 'Barber' : userRole}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 col-start-2 row-start-1 justify-self-end sm:border-l sm:border-outline-variant sm:pl-4 shrink-0">
          <button type="button" onClick={lockTerminal} aria-label="Kunci Layar" title="Kunci Layar"
            className="text-on-surface-variant hover:text-primary hover:bg-surface-container-high p-2 rounded-full">
            <Lock className="w-4 h-4" />
          </button>
          <button
            onClick={onDismissNotifications}
            className="text-on-surface-variant hover:text-primary transition-colors hover:bg-surface-container-high p-2 rounded-full relative cursor-pointer"
            title="Notifications Log"
          >
            <Bell className="w-4 h-4" />
            {notificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
