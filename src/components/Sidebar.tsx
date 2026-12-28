import { 
  ShoppingBag, 
  Users, 
  Bookmark, 
  Package,
  Calendar, 
  Settings, 
  Plus, 
  User, 
  LogOut,
  Scissors,
  LayoutDashboard,
  ChevronRight
} from 'lucide-react';
import { SHOP_NAME } from '../brand';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onLogout: () => void;
  userRole?: string;
  currentUser?: {
    email: string;
    nama_lengkap: string;
  };
}

export default function Sidebar({ 
  currentTab, 
  onTabChange, 
  onLogout, 
  userRole = 'Kasir/Front Desk',
  currentUser
}: SidebarProps) {
  // Navigation tabs - filtered based on RBAC rules!
  const navItems = [
    ...(userRole === 'Owner/Manager' ? [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'pos', label: 'Terminal POS', icon: ShoppingBag }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'walk-in', label: 'Antrean Walk-in', icon: Scissors }, { id: 'history', label: 'Riwayat Transaksi', icon: Calendar }] : []),
    { id: 'customers', label: 'Basis Data Pelanggan', icon: Users },
    { id: 'catalog', label: 'Katalog Layanan', icon: Bookmark },
    ...(userRole !== 'Terapis' ? [{ id: 'products', label: 'Produk Ritel', icon: Package }] : []),
    { id: 'appointments', label: 'Matriks Janji Temu', icon: Calendar },
    ...(userRole === 'Owner/Manager' ? [{ id: 'users', label: 'Manajemen Pengguna', icon: Users }] : []),
    { id: 'settings', label: 'Pengaturan & Sinkronisasi', icon: Settings },
  ];

  // Role display label mapping
  const roleLabel = userRole === 'Owner/Manager' 
    ? 'PEMILIK/MANAJER'
    : userRole === 'Kasir/Front Desk'
    ? 'KASIR/RESEPSIONIS'
    : 'BARBER';

  const roleColor = userRole === 'Owner/Manager'
    ? 'bg-surface-dim text-primary border border-border'
    : userRole === 'Kasir/Front Desk'
    ? 'bg-surface-hover text-secondary border border-border'
    : 'bg-background text-muted border border-neutral-border';

  return (
    <aside className="app-sidebar hidden xl:flex flex-col bg-sidebar-bg border-r border-border shadow-premium-sm h-full w-[260px] shrink-0 relative z-40 font-sans">
      
      {/* ── HEADER ── */}
      <div className="sidebar-brand px-5 pt-6 pb-4 border-b border-border">
        <div className="flex items-center gap-2.5 mb-0.5">
          {/* Logo Icon */}
          <div className="w-8 h-8 rounded-xl bg-secondary flex items-center justify-center shadow-premium-brand shrink-0">
            <Scissors aria-hidden="true" className="w-4 h-4 text-on-solid" />
          </div>
          <div className="sidebar-label">
            <h1 className="text-base font-extrabold text-primary tracking-tight leading-none">AuraDesk</h1>
            <p className="text-[9px] font-bold text-secondary uppercase tracking-widest leading-tight mt-0.5 opacity-80">
              {SHOP_NAME}
            </p>
          </div>
        </div>
      </div>

      {/* ── CTA BUTTON ── */}
      <div className="sidebar-quick px-4 pt-4 pb-2">
        {userRole !== 'Terapis' ? (
          <button 
            onClick={() => onTabChange('pos')}
            className="w-full bg-secondary text-on-solid hover:bg-primary transition-all duration-200 rounded-full py-2.5 px-4 flex justify-center items-center gap-2 font-bold cursor-pointer text-xs shadow-premium-brand hover:shadow-premium-brand-hover hover:-translate-y-0.5 active:translate-y-0 uppercase tracking-wider"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="sidebar-label">Pemesanan POS Cepat</span>
          </button>
        ) : (
          <div className="w-full bg-background text-muted-light border border-neutral-border rounded-full py-2.5 px-4 flex justify-center items-center gap-2 font-semibold text-xs select-none opacity-70 cursor-not-allowed">
            <Plus className="w-3.5 h-3.5" />
            Menu POS Terkunci
          </div>
        )}
      </div>

      {/* ── NAVIGATION ── */}
      <nav className="flex-1 min-h-0 flex flex-col gap-0.5 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = currentTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              aria-label={item.label}
              title={item.label}
              className={`
                group flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-[13px] 
                transition-all duration-200 cursor-pointer w-full text-left
                ${isActive 
                  ? 'bg-sidebar-active-bg text-sidebar-active-text font-semibold shadow-premium-sm'
                  : 'text-sidebar-inactive-text hover:bg-surface-hover hover:text-sidebar-active-text'
                }
              `}
            >
              <IconComponent 
                className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                  isActive ? 'text-secondary' : 'text-muted-light group-hover:text-secondary'
                }`} 
              />
              <span className="sidebar-label flex-1 leading-none">{item.label}</span>
              {isActive && (
                <ChevronRight className="sidebar-label w-3.5 h-3.5 text-accent ml-auto shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {/* ── FOOTER / USER SECTION ── */}
      <div className="sidebar-footer px-4 pt-3 pb-4 border-t border-border">
        {/* User Info Card */}
        <div className="bg-surface-hover rounded-2xl px-3 py-3 mb-3 border border-border">
          <div className="flex items-center gap-3">
            {/* Avatar */}
            <div className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center shrink-0 shadow-premium-brand">
              <User className="w-4 h-4 text-on-solid" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-primary block truncate max-w-[140px] leading-tight">
                {currentUser?.nama_lengkap || currentUser?.email || 'Pengguna'}
              </span>
              <span className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 inline-block px-1.5 py-0.5 rounded-md ${roleColor}`}>
                {roleLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Logout */}
        <button 
          onClick={onLogout}
          aria-label="Sistem Keluar"
          className="w-full text-[11px] font-semibold tracking-wide text-muted flex items-center gap-2 hover:text-primary px-1.5 cursor-pointer transition-colors group"
        >
          <LogOut className="w-3.5 h-3.5 group-hover:text-secondary transition-colors" />
          Sistem Keluar
        </button>
      </div>
    </aside>
  );
}
