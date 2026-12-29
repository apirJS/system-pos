import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Lock } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import AppAlerts from './components/layout/AppAlerts';
import AppHeader from './components/layout/AppHeader';
import MobileNavigation from './components/layout/MobileNavigation';
import Sidebar from './components/Sidebar';
import { CustomerDBSkeleton, DashboardSkeleton } from './components/Skeletons';
import TerminalLock from './components/TerminalLock';
import UpdateNotificationBanner from './components/UpdateNotificationBanner';
import { triggerManualSync, useAppSync } from './hooks/useAppSync';
import { useAuth } from './hooks/useAuth';
import { useDashboardData } from './hooks/useDashboardData';
import { useDashboardSummary } from './hooks/useDashboardSummary';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useServiceCatalog } from './hooks/useServiceCatalog';
import { useShopAppointments } from './hooks/useShopAppointments';
import { useShopBarbers } from './hooks/useShopBarbers';
import { useShopCustomers } from './hooks/useShopCustomers';
import { TERMINAL_LOCK_KEY, type TerminalAccount } from './lib/terminalPin';
import type { Appointment, Customer, RetailProduct, SystemUser, WorkspaceRole } from './types';
import { selectSyncStatus } from './utils/dashboardSelectors';
import { getStorageAdapter, loadActiveShift } from './utils/storageEngine';
import LoginView from './views/LoginView';
import POSTerminalView from './views/POSTerminalView';
import SalesHistoryView from './views/SalesHistoryView';
import SettingsView from './views/SettingsView';
import WalkInView from './views/WalkInView';

const DashboardView = lazy(() => import('./views/DashboardView'));
const CustomerDBView = lazy(() => import('./views/CustomerDBView'));
const ServiceCatalogView = lazy(() => import('./views/ServiceCatalogView'));
const RetailProductsView = lazy(() => import('./views/RetailProductsView'));
const AppointmentsView = lazy(() => import('./views/AppointmentsView'));
const UserManagementView = lazy(() => import('./views/UserManagementView'));

type AlertDetail = { reason?: string; message?: string };

export default function App() {
  // Connectivity Detection: Gunakan navigator.onLine + browser events.
  // Ping HTTP ke /rest/v1/ dihapus karena menyebabkan 'Fetch failed' akibat
  // CORS/HEAD blocking. navigator.onLine adalah Web API standar tanpa
  // network request tambahan dan tidak memblokir catalog fetch.
  const checkActualConnectivity = (): boolean => navigator.onLine;

  const { isLoggedIn, isCheckingAuth, currentUser: authUser, handleLogin, handleLogout: authLogout, hasServerSession, suspendServerSession, configureTerminalPin, loginWithTerminalPin } = useAuth(checkActualConnectivity);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [terminalLocked, setTerminalLocked] = useState(() => localStorage.getItem(TERMINAL_LOCK_KEY) === 'true');
  const [, setPinRevision] = useState(0);

  useEffect(() => {
    const syncLock = (event: StorageEvent) => {
      if (event.key === TERMINAL_LOCK_KEY && event.newValue === 'true') setTerminalLocked(true);
      if (event.key === 'auradesk-terminal-switched') window.location.reload();
    };

    window.addEventListener('storage', syncLock);

    return () => window.removeEventListener('storage', syncLock);
  }, []);
  const pwaInstall = usePWAInstall();
  const queryClient = useQueryClient();
  const [currentTab, setCurrentTab] = useState('pos');
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? !window.matchMedia("(min-width: 80rem), (min-width: 56rem) and (orientation: landscape)").matches : false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(!window.matchMedia("(min-width: 80rem), (min-width: 56rem) and (orientation: landscape)").matches);
    };

    window.addEventListener('resize', handleResize);

    return () => window.removeEventListener('resize', handleResize);
  }, []);
  // Derived quarantinedCount from useDashboardData hook

  // =========================================================================
  // currentUser: derivasi dinamis dari Supabase Auth session (authUser)
  // Nama kasir pada struk thermal, header, dan sidebar kini ditarik otomatis
  // dari user_metadata yang terdaftar di Supabase Dashboard.
  // =========================================================================
  const currentUser: SystemUser = authUser ? {
    id: authUser.id,
    email: authUser.email || '',
    username: authUser.username || authUser.user_metadata?.username || '',
    nama_lengkap: authUser.user_metadata?.nama_lengkap
      || authUser.user_metadata?.full_name
      || authUser.email
      || 'Kasir',
    role: (authUser.user_metadata?.role as SystemUser['role']) || 'Kasir/Front Desk',
    is_active: true,
    created_at: authUser.created_at
  } : {
    id: '',
    email: '',
    username: '',
    nama_lengkap: '',
    role: 'Kasir/Front Desk',
    is_active: false
  };

  // userRole derivasi dari currentUser.role — tidak lagi hardcoded / dropdown manual
  const userRole = currentUser.role as WorkspaceRole;
  const [softAlert, setSoftAlert] = useState<AlertDetail | null>(null);
  const [hardFailure, setHardFailure] = useState<AlertDetail | null>(null);
  const [syncEngineState, setSyncEngineState] = useState<{ frozen: boolean; reason?: string } | null>(null);

  const [notificationsCount, setNotificationsCount] = useState(1);
  const [notifications, setNotifications] = useState<string[]>([
    'Selamat datang kembali di AuraDesk - Dashboard Siap Digunakan.'
  ]);

  // Network connection state reading from native browser API
  const [isNetworkOnline, setIsNetworkOnline] = useState(typeof window !== 'undefined' ? navigator.onLine : false);
  const isOnline = isNetworkOnline && hasServerSession;
  const productCatalog = useQuery({
    queryKey: ['retail-products', currentUser.id],
    enabled: isLoggedIn && isOnline && userRole !== 'Terapis' && ['pos', 'products'].includes(currentTab),
    queryFn: async () => {
      const { supabase } = await import('./lib/supabaseClient');
      const { data, error } = await supabase.from('products')
        .select('id,name,sku,category,sell_price,stock,updated_at').is('archived_at', null).order('name');

      if (error) throw error;

      return (data as RetailProduct[]).map(row => ({ ...row, sell_price: Number(row.sell_price) }));
    },
  });
  const refreshProducts = () => queryClient.invalidateQueries({ queryKey: ['retail-products'] });

  const [posDraft, setPosDraft] = useState<{
    customerId: string;
    treatmentId: string;
    appointmentId?: string;
    barberId?: string;
    walkInId?: string;
    customerName?: string;
  } | null>(null);

  const dashboard = useDashboardData(isLoggedIn && isOnline, userRole);
  const { offlineQueue, quarantinedCount, activeShift, refetch: refetchDashboard } = dashboard;
  const pendingSyncCount = offlineQueue.length;
  const syncStatus = selectSyncStatus(isOnline, pendingSyncCount, quarantinedCount);

  const notify = (message: string) => {
    setNotifications(previous => [message, ...previous]);
    setNotificationsCount(count => count + 1);
  };

  const shopDataActions = { isOnline, notify, loadQueueCounts, triggerManualSync };
  const { appointments, setAppointments, fetchAppointments, updateAppointmentStatus, handleAddAppointment, handleRescheduleAppointment } = useShopAppointments({ ...shopDataActions, userRole });
  const { customers, setCustomers, fetchCustomers, handleAddCustomer, handleEditCustomer, handleDeleteCustomer } = useShopCustomers({ ...shopDataActions, appointments });
  const { treatments, discounts, fetchServices, fetchDiscounts, handleAddTreatment, handleEditTreatment, handleDeleteTreatment } = useServiceCatalog({ isOnline, userRole, notify });
  const { barbers, fetchBarbers, handleAddBarber, handleUpdateBarber } = useShopBarbers(shopDataActions);

  useEffect(() => {
    const handleSoftAlert = (event: Event) => {
      if (event instanceof CustomEvent) setSoftAlert((event as CustomEvent<AlertDetail>).detail);
    };

    const handleHardFailure = (event: Event) => {
      if (event instanceof CustomEvent) setHardFailure((event as CustomEvent<AlertDetail>).detail);
    };

    const handleSyncEngineFrozen = (event: Event) => {
      if (event instanceof CustomEvent) setSyncEngineState({ frozen: true, reason: (event as CustomEvent<AlertDetail>).detail?.reason });
    };

    window.addEventListener('fsrms-soft-alert', handleSoftAlert);
    window.addEventListener('fsrms-hard-failure', handleHardFailure);
    window.addEventListener('sync-engine-frozen', handleSyncEngineFrozen);

    return () => {
      window.removeEventListener('fsrms-soft-alert', handleSoftAlert);
      window.removeEventListener('fsrms-hard-failure', handleHardFailure);
      window.removeEventListener('sync-engine-frozen', handleSyncEngineFrozen);
    };
  }, []);

  const {
    totalSalesToday, successTransactionsCount, yesterdaySales, yesterdayTransactionsCount, guestRatio, topServices,
    averageTicketSize, paymentMethodSplits, membershipTierCounts, shiftSummary, bookingStats, systemDiagnostics,
    safeModeViewModel, hybridRevenue, activityData,
  } = useDashboardSummary({ dashboard, treatments, customers, appointments, userRole });

  async function loadQueueCounts() {
    refetchDashboard();
  }

;
  const isAuthReady = useAppSync({
    isLoggedIn, isOnline, userRole, loadQueueCounts, suspendServerSession, fetchServices, fetchCustomers, refreshProducts,
  });

  // Connectivity Detection via navigator.onLine + browser events
  // Menggantikan ping HTTP yang menyebabkan Fetch failed / CORS error.
  useEffect(() => {
    const handleOnline = () => setIsNetworkOnline(true);
    const handleOffline = () => setIsNetworkOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    Promise.all([fetchCustomers(), fetchAppointments(), fetchBarbers(), fetchDiscounts(), fetchServices()])
      .catch((err) => console.error("Failed to load POS data", err));
  }, [isLoggedIn, authUser?.id, isOnline]);

  // Sync Engine Trigger
  useEffect(() => {
    if (isLoggedIn && isOnline) {
      triggerManualSync();
    }
  }, [isLoggedIn, isOnline]);

  // Intelligent Idle-Time Prefetching of secondary views
  useEffect(() => {
    if (isLoggedIn) {
      const prefetchRoutes = () => {
        import('./views/DashboardView');
        import('./views/CustomerDBView');
        import('./views/AppointmentsView');
      };

      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(() => prefetchRoutes());
      } else {
        setTimeout(prefetchRoutes, 3000); // 3s fallback
      }
    }
  }, [isLoggedIn]);

  // State modification callbacks
  const handleNewTransaction = async (grandTotal: number, updatedCustomersList?: Customer[], appointmentId?: string) => {
    // Fire event instantly for < 1ms dashboard update reactivity
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pos-queue-updated'));
    }

    if (isOnline) {
      if (updatedCustomersList) {
        setCustomers(updatedCustomersList);
      }

      setNotifications(prev => [`Transaksi senilai Rp ${grandTotal.toLocaleString('id-ID')} disinkronkan ke Supabase.`, ...prev]);
      setNotificationsCount(n => n + 1);
    } else {
      setNotifications(prev => [`Transaksi baru tersimpan offline di antrean lokal (AES-GCM terenkripsi).`, ...prev]);
      setNotificationsCount(n => n + 1);
    }

    // If checkout is linked to an appointment, mark appointment as Done
    if (appointmentId) {
      const app = appointments.find(a => a.id === appointmentId);

      if (app) {
        await updateAppointmentStatus(app, 'Done');
      } else {
        setAppointments(prev => prev.map(a => a.id === appointmentId ? { ...a, status: 'Done' } : a));
      }

      setNotifications(prev => [`Booking #${appointmentId.substring(0, 8)} lunas & diset 'Done'!`, ...prev]);
      setNotificationsCount(n => n + 1);
    }
  };

  const handleSettleAppointment = async (app: Appointment) => {
    // Move status to 'In Progress' via unified helper
    await updateAppointmentStatus(app, 'In Progress');

    // Centralize preFilledCart draft details (align Guest Customer ID)
    setPosDraft({
      customerId: app.customer_id || '00000000-0000-0000-0000-000000000000',
      treatmentId: app.service_id,
      appointmentId: app.id,
      barberId: app.barber_id
    });

    // Redirect to POS tab
    setCurrentTab('pos');

    // Notify kasir
    setNotifications(prev => [
      `Booking ${app.patientName} dipindahkan ke POS Terminal (Status: In Progress). Silakan selesaikan pembayaran.`,
      ...prev
    ]);
    setNotificationsCount(n => n + 1);
  };

  const handleCancelAppointment = async (appId: string) => {
    const app = appointments.find(a => a.id === appId);

    if (!app) return;
    await updateAppointmentStatus(app, 'Cancelled');
    setNotifications(prev => [`Reservasi booking berhasil dibatalkan.`, ...prev]);
    setNotificationsCount(n => n + 1);
  };

  const handleLogout = () => {
    authLogout();
  };

  const lockTerminal = () => {
    localStorage.setItem(TERMINAL_LOCK_KEY, 'true');
    setTerminalLocked(true);
  };

  const unlockTerminal = () => {
    localStorage.removeItem(TERMINAL_LOCK_KEY);
    setTerminalLocked(false);
    setReauthOpen(false);
  };

  const unlockWithPin = async (account: TerminalAccount, pin: string) => {
    const switching = account.id !== currentUser.id;

    if (switching) {
      try {
        const db = await getStorageAdapter();
        const [localShift, pending, quarantined] = await Promise.all([
          loadActiveShift(), db.count('OFFLINE_MUTATION_QUEUE'), db.count('QUARANTINED_MUTATIONS'),
        ]);

        if (localShift) return { success: false, error: 'Buka layar dengan akun saat ini dan tutup shift sebelum berganti kasir.' };
        if (pending || quarantined) return { success: false, error: 'Selesaikan antrean sinkronisasi sebelum berganti kasir.' };
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase.from('cash_shifts').select('id')
          .eq('cashier_id', currentUser.id).eq('status', 'Open').limit(1).maybeSingle();

        if (error) throw error;
        if (data) return { success: false, error: 'Tutup shift pada akun saat ini sebelum berganti kasir.' };
      } catch {
        return { success: false, error: 'Shift belum bisa diverifikasi. Buka akun saat ini dan pastikan sesi terhubung.' };
      }
    }

    const result = await loginWithTerminalPin(account, pin);

    if (result.success) {
      if (switching) {
        localStorage.removeItem(TERMINAL_LOCK_KEY);
        localStorage.setItem('auradesk-terminal-switched', crypto.randomUUID());
        window.location.reload();
      } else unlockTerminal();
    }

    return result;
  };

  const handleTabChange = (tab: string) => {
    setCurrentTab(tab);
  };

  if (isCheckingAuth) {
    return <div className="min-h-screen flex items-center justify-center bg-background text-primary font-bold">Verifikasi Sesi Login...</div>;
  }

  if (!isLoggedIn) {
    return (
      <LoginView
        onLogin={async (email, password) => {
          const result = await handleLogin(email, password);

          if (result.success) {
            unlockTerminal();
            setHardFailure(null);
            setSoftAlert(null);
            setCurrentTab('pos');
          }

          return result;
        }}
      />
    );
  }

  return (
    <>
      <div inert={terminalLocked} aria-hidden={terminalLocked || undefined}
        className="fixed inset-0 flex min-w-0 overflow-clip bg-background text-on-background font-sans antialiased leading-relaxed">
        {reauthOpen && (
          <div className="fixed inset-0 z-60 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Masuk kembali ke Supabase">
            <LoginView onCancel={() => setReauthOpen(false)} onLogin={async (email, password) => {
              if (!navigator.onLine) return { success: false, error: 'Sambungkan jaringan untuk masuk kembali.' };
              const result = await handleLogin(email, password);

              if (result.success) setReauthOpen(false);

              return result;
            }} />
          </div>
        )}

        {/* SideNavBar Menu */}
        <Sidebar
          currentTab={currentTab}
          onTabChange={handleTabChange}
          onLogout={handleLogout}
          userRole={userRole}
          currentUser={currentUser}
        />

        {/* Main Content Workspace viewport */}
        <main className={`flex-1 min-w-0 min-h-0 flex flex-col h-full ${isMobile ? 'pb-16' : 'pb-0'} wrap-anywhere bg-surface-container-low relative`}>

          <AppAlerts currentUser={currentUser} userRole={userRole} quarantinedCount={quarantinedCount}
            onOpenSettings={() => setCurrentTab('settings')} softAlert={softAlert} hardFailure={hardFailure}
            syncEngineState={syncEngineState} setSoftAlert={setSoftAlert} setHardFailure={setHardFailure} setSyncEngineState={setSyncEngineState} />

          <AppHeader isOnline={isOnline} isNetworkOnline={isNetworkOnline} pendingSyncCount={pendingSyncCount}
            currentUser={currentUser} userRole={userRole} lockTerminal={lockTerminal} notificationsCount={notificationsCount}
            onReauthenticate={() => setReauthOpen(true)} onDismissNotifications={() => setNotificationsCount(0)} />

          {/* Dynamic Inner Tab Viewport Router block */}
          <div key={currentTab} className="flex-1 min-w-0 min-h-0 p-3 sm:p-5 xl:p-8 overflow-y-auto overscroll-contain max-w-7xl mx-auto w-full pb-8">

            {/* Notifications Panel overlay when new messages arrive */}
            {notificationsCount > 0 && (
              <div className="mb-6 bg-surface border-l-4 border-primary rounded-r-xl p-4 shadow-premium-sm anim-fade-in space-y-1">
                <div className="flex flex-wrap justify-between items-center gap-2 pb-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                    <Bell className="w-3.5 h-3.5" />
                    Notifikasi Sistem Terkini
                  </span>
                  <button onClick={() => setNotificationsCount(0)} className="text-[10px] text-outline hover:underline font-bold">
                    Sembunyikan
                  </button>
                </div>
                {notifications.slice(0, 2).map((notif, index) => (
                  <p key={index} className="text-sm font-normal text-on-surface-variant">{notif}</p>
                ))}
              </div>
            )}

            {currentTab === 'dashboard' && (
              userRole !== 'Terapis' ? (
                <Suspense fallback={<DashboardSkeleton />}>
                  <DashboardView
                    userRole={userRole}
                    syncStatus={syncStatus}
                    queueCount={pendingSyncCount}
                    totalSalesToday={totalSalesToday}
                    successTransactionsCount={successTransactionsCount}
                    yesterdaySales={yesterdaySales}
                    yesterdayTransactionsCount={yesterdayTransactionsCount}
                    guestRatio={guestRatio}
                    topServices={topServices}
                    activityData={activityData}
                    averageTicketSize={averageTicketSize}
                    paymentMethodSplits={paymentMethodSplits}
                    membershipTierCounts={membershipTierCounts}
                    shiftSummary={shiftSummary}
                    bookingStats={bookingStats}
                    systemDiagnostics={systemDiagnostics}
                    safeModeViewModel={safeModeViewModel}
                    isOnline={isOnline}
                    hybridRevenue={hybridRevenue}
                  />
                </Suspense>
              ) : (
                <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
                  <Lock className="w-12 h-12 text-primary-muted mx-auto" />
                  <h3 className="text-base font-semibold text-on-surface">Akses Dashboard Dibatasi</h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                    Data keuangan dan laporan transaksi bulanan tersedia untuk pemilik dan kasir.
                  </p>
                  <p className="text-xs text-primary font-mono bg-secondary-container py-1.5 px-3 rounded-lg inline-block">
                    POLICY "get_current_user_role() = 'Owner/Manager'"
                  </p>
                </div>
              )
            )}

            {currentTab === 'pos' && (
              userRole !== 'Terapis' ? (
                <POSTerminalView
                  treatments={treatments.filter(t => t.is_active !== false)}
                  products={productCatalog.data ?? []}
                  productsLoading={productCatalog.isLoading}
                  productsError={productCatalog.isError}
                  refreshProducts={refreshProducts}
                  onAddTransaction={handleNewTransaction}
                  customers={customers}
                  barbers={barbers}
                  isOnline={isOnline}
                  onRefreshQueues={loadQueueCounts}
                  preFilledCart={posDraft}
                  onClearPreFilledCart={() => setPosDraft(null)}
                  discounts={discounts}
                  currentUser={currentUser}
                  isAuthReady={isAuthReady}
                  offlineQueue={offlineQueue}
                  isMobile={isMobile}
                />
              ) : (
                <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
                  <Lock className="w-12 h-12 text-primary-muted mx-auto" />
                  <h3 className="text-base font-semibold text-on-surface">Terminal Kasir (POS) Terkunci</h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                    Hanya staf dengan peran <strong className="font-semibold">Owner/Manager</strong> atau <strong className="font-semibold">Kasir/Front Desk</strong> yang diijinkan untuk mengoperasikan kasir dan memisahkan transaksi.
                  </p>
                  <div className="border border-outline-variant rounded-lg p-3 bg-surface-container text-left text-xs space-y-1">
                    <span className="font-semibold text-on-surface">Tips untuk Penguji (QA):</span>
                    <p className="font-normal text-on-surface-variant">Gunakan akun kasir atau pemilik untuk membuka terminal POS.</p>
                  </div>
                </div>
              )
            )}

            {currentTab === 'history' && userRole !== 'Terapis' && <SalesHistoryView isOnline={isOnline} owner={userRole === 'Owner/Manager'}
              refundShiftId={activeShift?.cashier_id === currentUser.id ? activeShift.id : undefined} />}
            {currentTab === 'walk-in' && userRole !== 'Terapis' && <WalkInView services={treatments} barbers={barbers} appointments={appointments} isOnline={isOnline} onCheckout={entry => {
              setPosDraft({ customerId: '00000000-0000-0000-0000-000000000000', treatmentId: entry.service_id, barberId: entry.barber_id || undefined, walkInId: entry.id, customerName: entry.customer_name });
              setCurrentTab('pos');
            }} />}
            {currentTab === 'customers' && (
              <Suspense fallback={<CustomerDBSkeleton />}>
                <CustomerDBView
                  customers={customers}
                  onAddCustomer={handleAddCustomer}
                  onEditCustomer={handleEditCustomer}
                  onDeleteCustomer={handleDeleteCustomer}
                  userRole={userRole}
                />
              </Suspense>
            )}

            {currentTab === 'catalog' && (
              <Suspense fallback={
                <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
                  <div className="w-8 h-8 border-4 border-primary-muted border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Layanan...</p>
                </div>
              }>
                <ServiceCatalogView
                  treatments={treatments}
                  onAddTreatment={handleAddTreatment}
                  onEditTreatment={handleEditTreatment}
                  isOnline={isOnline}
                  onDeleteTreatment={handleDeleteTreatment}
                  userRole={userRole}
                />
              </Suspense>
            )}

            {currentTab === 'products' && userRole !== 'Terapis' && (
              <Suspense fallback={<p role="status" className="text-sm text-muted">Memuat produk…</p>}>
                <RetailProductsView products={productCatalog.data ?? []} loading={productCatalog.isLoading}
                  loadError={productCatalog.isError} isOnline={isOnline} owner={userRole === 'Owner/Manager'}
                  refresh={refreshProducts} />
              </Suspense>
            )}

            {currentTab === 'appointments' && (
              <Suspense fallback={
                <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
                  <div className="w-8 h-8 border-4 border-primary-muted border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Jadwal Booking...</p>
                </div>
              }>
                <AppointmentsView
                  appointments={appointments}
                  customers={customers}
                  treatments={treatments}
                  barberList={barbers.filter(t => t.is_active)}
                  onAddAppointment={handleAddAppointment}
                  onRescheduleAppointment={handleRescheduleAppointment}
                  onSettleAppointment={handleSettleAppointment}
                  onCancelAppointment={handleCancelAppointment}
                  isOnline={isOnline}
                  userRole={userRole}
                />
              </Suspense>
            )}

            {currentTab === 'users' && (
              userRole === 'Owner/Manager' ? (
                <Suspense fallback={
                  <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
                    <div className="w-8 h-8 border-4 border-primary-muted border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-xs text-on-surface-variant font-semibold">Memuat Manajemen Staf...</p>
                  </div>
                }>
                  <UserManagementView
                    barbers={barbers}
                    onAddBarber={handleAddBarber}
                    onUpdateBarber={handleUpdateBarber}
                    isOnline={isOnline}
                  />
                </Suspense>
              ) : (
                <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto shadow-premium-md">
                  <Lock className="w-12 h-12 text-primary-muted mx-auto" />
                  <h3 className="text-base font-semibold text-on-surface">Akses Dibatasi</h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed font-normal">
                    Hanya pengguna dengan peran <strong className="font-semibold">Owner/Manager</strong> yang diizinkan untuk mengelola akun staff.
                  </p>
                </div>
              )
            )}

            {currentTab === 'settings' && (
              <SettingsView isOnline={isOnline} isNetworkOnline={isNetworkOnline} pendingSyncCount={pendingSyncCount}
                hasServerSession={hasServerSession} onReauthenticate={() => setReauthOpen(true)} pwaInstall={pwaInstall}
                currentUserId={currentUser.id} userRole={userRole} onSavePin={async (password, pin) => {
                  const result = await configureTerminalPin(password, pin);

                  if (result.success) setPinRevision(value => value + 1);

                  return result;
                }} />
            )}
          </div>
        </main>

        <MobileNavigation isMobile={isMobile} currentTab={currentTab} setCurrentTab={setCurrentTab}
          currentUser={currentUser} userRole={userRole} handleLogout={handleLogout} />
        <UpdateNotificationBanner />
      </div>
      {terminalLocked && <TerminalLock currentId={currentUser.id} currentName={currentUser.nama_lengkap}
        isOnline={isOnline} onPin={unlockWithPin} onPassword={async password => {
          let result = await handleLogin(currentUser.email, password);

          if (!result.success && !navigator.onLine && currentUser.username) result = await handleLogin(currentUser.username, password);
          if (result.success) unlockTerminal();

          return result;
        }} />}
    </>
  );
}
