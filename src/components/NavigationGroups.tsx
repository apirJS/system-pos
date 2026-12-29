import {
  Bookmark, Calendar, ChevronRight, LayoutDashboard, Package, Receipt,
  Scissors, Settings, ShoppingBag, Users, type LucideIcon,
} from 'lucide-react';

interface NavigationItem {
  id: string;
  label: string;
  icon: LucideIcon;
  allowed?: 'owner' | 'pos';
  mobileShortcut?: boolean;
  mobileLabel?: string;
}

const groups: { id: string; label: string; items: NavigationItem[] }[] = [
  { id: 'sales', label: 'Penjualan', items: [
    { id: 'pos', label: 'Terminal POS', icon: ShoppingBag, allowed: 'pos', mobileShortcut: true },
    { id: 'history', label: 'Riwayat Transaksi', icon: Receipt, allowed: 'pos' },
  ] },
  { id: 'customers', label: 'Pelanggan & Jadwal', items: [
    { id: 'walk-in', label: 'Antrean Walk-in', icon: Scissors, allowed: 'pos' },
    { id: 'appointments', label: 'Matriks Janji Temu', icon: Calendar, mobileShortcut: true },
    { id: 'customers', label: 'Basis Data Pelanggan', icon: Users, mobileShortcut: true },
  ] },
  { id: 'catalog', label: 'Katalog', items: [
    { id: 'catalog', label: 'Katalog Layanan', icon: Bookmark },
    { id: 'products', label: 'Produk Ritel', icon: Package, allowed: 'pos' },
  ] },
  { id: 'management', label: 'Pengelolaan', items: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, allowed: 'owner' },
    { id: 'users', label: 'Manajemen Pengguna', mobileLabel: 'Manajemen Staf', icon: Users, allowed: 'owner' },
    { id: 'settings', label: 'Pengaturan & Sinkronisasi', mobileLabel: 'Pengaturan', icon: Settings },
  ] },
];

export default function NavigationGroups({
  currentTab, onTabChange, userRole, mobile = false,
}: {
  currentTab: string;
  onTabChange: (tab: string) => void;
  userRole: string;
  mobile?: boolean;
}) {
  const visibleGroups = groups.map(group => ({
    ...group,
    items: group.items.filter(item =>
      (!mobile || !item.mobileShortcut) &&
      (item.allowed !== 'owner' || userRole === 'Owner/Manager') &&
      (item.allowed !== 'pos' || userRole !== 'Terapis')),
  })).filter(group => group.items.length > 0);

  return (
    <nav aria-label={mobile ? 'Menu lainnya' : 'Navigasi utama'}
      className={mobile ? 'space-y-3' : 'min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-2'}>
      {visibleGroups.map(group => {
        const headingId = `${mobile ? 'mobile' : 'sidebar'}-nav-${group.id}`;

        return (
          <div key={group.id} role="group" aria-labelledby={headingId}
            className="border-t border-border pt-2 first:border-t-0 first:pt-0">
            <h2 id={headingId} className={`mb-1 text-[10px] font-bold uppercase tracking-wider text-muted ${mobile ? 'px-1' : 'sidebar-label px-3'}`}>
              {group.label}
            </h2>
            <div className={mobile ? 'grid grid-cols-2 gap-1.5' : 'space-y-0.5'}>
              {group.items.map(({ id, label, icon: Icon, mobileLabel }) => {
                const isActive = currentTab === id;
                const name = mobile ? mobileLabel ?? label : label;

                return (
                  <button key={id} type="button" onClick={() => onTabChange(id)}
                    aria-label={name} title={name} aria-current={isActive ? 'page' : undefined}
                    className={`group flex w-full min-w-0 items-center rounded-xl px-3 py-2.5 text-left font-medium transition-colors focus-visible:outline-2 focus-visible:outline-secondary ${mobile
                      ? 'min-h-12 gap-2 text-xs'
                      : 'gap-3 text-[13px]'} ${isActive
                      ? 'bg-sidebar-active-bg text-sidebar-active-text font-semibold'
                      : 'text-sidebar-inactive-text hover:bg-surface-hover hover:text-sidebar-active-text'}`}>
                    <Icon aria-hidden="true" className={`size-4 shrink-0 ${isActive ? 'text-secondary' : 'text-muted group-hover:text-secondary'}`} />
                    <span className={`min-w-0 flex-1 leading-snug wrap-anywhere ${mobile ? '' : 'sidebar-label'}`}>{name}</span>
                    {!mobile && isActive && <ChevronRight aria-hidden="true" className="sidebar-label size-3.5 shrink-0 text-secondary" />}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
