import { useState, useEffect, useMemo } from 'react';
import { 
  CloudOff, 
  Bell, 
  User, 
  Info, 
  Lock,
  Sliders,
  AlertCircle,
  CheckCircle,
  Users,
  ShoppingBag,
  Calendar,
  Menu,
  LogOut,
  Download,
  Smartphone
} from 'lucide-react';

import Sidebar from './components/Sidebar';
import NavigationGroups from './components/NavigationGroups';
import POSTerminalView from './components/POSTerminalView';
import SalesHistoryView from './components/SalesHistoryView';
import WalkInView from './components/WalkInView';
import OwnerVoidPin from './components/OwnerVoidPin';
import LoginView from './components/LoginView';
import TerminalLock, { TerminalPinSettings } from './components/TerminalLock';
import { TERMINAL_LOCK_KEY, terminalAccounts, type TerminalAccount } from './lib/terminalPin';
import UpdateNotificationBanner from './components/UpdateNotificationBanner';

import { lazy, Suspense } from 'react';
import { DashboardSkeleton, CustomerDBSkeleton } from './components/Skeletons';

const DashboardView = lazy(() => import('./components/DashboardView'));
const CustomerDBView = lazy(() => import('./components/CustomerDBView'));
const ServiceCatalogView = lazy(() => import('./components/ServiceCatalogView'));
const RetailProductsView = lazy(() => import('./components/RetailProductsView'));
const AppointmentsView = lazy(() => import('./components/AppointmentsView'));
const UserManagementView = lazy(() => import('./components/UserManagementView'));
const QueueInspector = lazy(() => import('./components/QueueInspector'));

import { useAuth } from './hooks/useAuth';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDashboardData } from './hooks/useDashboardData';
import {
  selectRevenue,
  selectTransactionCount,
  selectYesterdayRevenue,
  selectYesterdayTransactionCount,
  selectGuestRatio,
  selectSyncStatus,
  selectTopServices,
  selectAverageTicketSize,
  selectPaymentMethodSplits,
  selectMembershipTierCounts,
  selectShiftSummary,
  selectBookingStatistics,
  selectHourlyRevenue,
  selectSystemDiagnostics,
  selectHybridRevenueSeries
} from './utils/dashboardSelectors';

import { Treatment, Customer, Appointment, Discount, SystemUser, Barber, type RetailProduct } from './types';
import { addCalendarDays, jakartaDate, jakartaDayBounds, jakartaTime } from './lib/jakartaCalendar';
import { BARBER_CACHE_STORE, safeAddToQueue, bootstrapPublicCredentials, getStorageAdapter, loadActiveShift, openSecureDB } from './utils/storageEngine';
import { runCustomerIdRecovery, hasInvalidCustomerIds } from './utils/recoveryMigration';
import { runIntegrityCheck } from './utils/integrityChecker';
import { errorMessage } from './lib/errorMessage';
import { runAllAnomalyChecks, startOfflineTracking } from './utils/anomalyDetector';

type ServiceRow = Pick<Treatment, 'id' | 'nama_layanan' | 'kategori' | 'description' | 'is_active' | 'isPending'> & {
  harga_jual: number | string;
  duration_minutes: number | null;
  available_offline: boolean;
};

type CustomerRow = {
  id: string;
  nama_lengkap: string;
  nomor_telepon: string | null;
  total_kunjungan: number;
  total_omset: number;
  created_at: string;
  membership_tier: Customer['tier'];
  email: string | null;
  customer_type?: Customer['customer_type'];
  catatan_khusus: string | null;
};

type AppointmentRow = Pick<Appointment, 'id' | 'customer_id' | 'barber_id' | 'appointment_ts' | 'status'> & {
  services: Pick<ServiceRow, 'id' | 'nama_layanan' | 'duration_minutes'> | Pick<ServiceRow, 'id' | 'nama_layanan' | 'duration_minutes'>[] | null;
  customers: Pick<CustomerRow, 'nama_lengkap'> | Pick<CustomerRow, 'nama_lengkap'>[] | null;
  barbers: Pick<Barber, 'nama'> | Pick<Barber, 'nama'>[] | null;
};

type AlertDetail = { reason?: string; message?: string };

// Strict Transformer: Mencegah undefined/null dari tabel services DB ke UI
const mapServiceToTreatment = (service: ServiceRow): Treatment => ({
  id: service?.id || '',
  nama_layanan: service?.nama_layanan || 'Unknown Service',
  kategori: service?.kategori || 'Uncategorized',
  harga_jual: Number(service?.harga_jual) || 0,
  duration: Number(service?.duration_minutes) || 60,
  description: service?.description || '',
  availableOffline: Boolean(service?.available_offline ?? true),
  is_active: Boolean(service?.is_active ?? true),
});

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
  const { isInstallable, installed, showIOSPrompt, installApp } = usePWAInstall();
  const queryClient = useQueryClient();
  const [currentTab, setCurrentTab] = useState('pos');
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? !window.matchMedia("(min-width: 80rem), (min-width: 56rem) and (orientation: landscape)").matches : false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
  const userRole = currentUser.role as 'Owner/Manager' | 'Kasir/Front Desk' | 'Terapis';
  const [isAuthReady, setIsAuthReady] = useState(false);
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
  const { offlineQueue, quarantinedCount: hookQuarantinedCount, activeShift, shiftExpectedCash, systemSnapshot, clockDrift, integrityReport, onlineSalesData, refetch: refetchDashboard } = useDashboardData(isLoggedIn && isOnline, userRole);
  const pendingSyncCount = offlineQueue.length;
  const quarantinedCount = hookQuarantinedCount;
  const syncStatus = selectSyncStatus(isOnline, pendingSyncCount, quarantinedCount);

  const [posDraft, setPosDraft] = useState<{
    customerId: string;
    treatmentId: string;
    appointmentId?: string;
    barberId?: string;
    walkInId?: string;
    customerName?: string;
  } | null>(null);

  // Decoupled states using IndexedDB caches
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [services, setServices] = useState<ServiceRow[]>([]);

  const treatments: Treatment[] = useMemo(() => services.map(mapServiceToTreatment), [services]);

  const runIntegrityAndAnomalyChecks = async () => {
    if (!isLoggedIn) return;
    try {
      const { supabase } = await import('./lib/supabaseClient');

      if (userRole !== 'Owner/Manager') await runIntegrityCheck(null, { silent: true });
      await runAllAnomalyChecks(supabase, null);
    } catch (err) {
      console.error('[App] Error running integrity/anomaly checks:', err);
    }
  };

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

  useEffect(() => {
    let monitorId: ReturnType<typeof startOfflineTracking> | null = null;

    if (!isOnline) {
      monitorId = startOfflineTracking();
    }

    return () => {
      if (monitorId) clearInterval(monitorId);
    };
  }, [isOnline]);

  const fetchServices = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('services')
          .select('*')
          .eq('is_active', true);

        if (error) throw error;
        if (data) {
          // Clear and save to IndexedDB cache
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_SERVICE_CACHE');

          await store.clear();
          for (const svc of data) {
            await store.put(svc);
          }

          await tx.done;
          
          setServices(data);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch services from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_SERVICE_CACHE');

      if (allCached && allCached.length > 0) {
        setServices(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline services from IndexedDB:", err);
    }
  };

  const fetchCustomers = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('customers')
          .select('*').overrideTypes<CustomerRow[], { merge: false }>();

        if (error) throw error;
        if (data) {
          const mappedFromSupabase: Customer[] = data.map((c) => ({
            id: c.id,
            name: c.nama_lengkap,
            phone: c.nomor_telepon ?? '',
            totalVisits: Number(c.total_kunjungan) || 0,
            totalOmset: Number(c.total_omset) || 0,
            joinDate: c.created_at ? new Date(c.created_at).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }) : 'Unknown',
            tier: c.membership_tier || 'Silver',
            email: c.email || undefined,
            customer_type: c.customer_type,
            notes: c.catatan_khusus || undefined
          }));

          // FIX: Merge strategy — read existing local cache first, keep local-only customers
          // (those pending sync and not yet in Supabase), then overwrite with fresh Supabase data.
          const localTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readonly');
          const existingLocal: Customer[] = await localTx.objectStore('LOCAL_CUSTOMER_CACHE').getAll();
          
          const supabaseIds = new Set(mappedFromSupabase.map(c => c.id));
          const pendingLocalOnly = existingLocal.filter(c => !supabaseIds.has(c.id));
          const merged = [...mappedFromSupabase, ...pendingLocalOnly];

          // Write merged result back to cache
          const writeTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');
          const store = writeTx.objectStore('LOCAL_CUSTOMER_CACHE');

          await store.clear();
          for (const cust of merged) {
            await store.put(cust);
          }

          await writeTx.done;

          setCustomers(merged);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch customers from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_CUSTOMER_CACHE');

      if (allCached && allCached.length > 0) {
        setCustomers(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline customers from IndexedDB:", err);
    }
  };

  const fetchAppointments = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('appointments')
          .select(`
            *,
            customers ( nama_lengkap ),
            barbers ( nama ),
            services:service_id ( id, nama_layanan, harga_jual, duration_minutes )
          `).overrideTypes<AppointmentRow[], { merge: false }>();

        if (error) throw error;
        if (data) {
          const mappedApps: Appointment[] = data.map((a) => {
            const startTs = new Date(a.appointment_ts);
            
            // Safely retrieve the service object (could be an array or object, or undefined)
            const serviceData = Array.isArray(a.services) ? a.services[0] : a.services;
            const duration = serviceData?.duration_minutes || 60;
            const endTs = new Date(startTs.getTime() + duration * 60 * 1000);

            // Safely retrieve barber and customer objects
            const barberData = Array.isArray(a.barbers) ? a.barbers[0] : a.barbers;
            const customerData = Array.isArray(a.customers) ? a.customers[0] : a.customers;

            return {
              id: a.id,
              customer_id: a.customer_id,
              barber_id: a.barber_id,
              barberName: barberData?.nama || 'Unknown',
              service_id: serviceData?.id || '00000000-0000-0000-0000-000000000000',
              patientName: customerData?.nama_lengkap || 'Walk-In Guest',
              appointment_ts: a.appointment_ts,
              startTime: jakartaTime(startTs),
              endTime: jakartaTime(endTs),
              label: serviceData?.nama_layanan || 'Layanan Barbershop',
              status: a.status || 'Scheduled'
            };
          });

          // Save to IndexedDB
          const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
          const store = tx.objectStore('LOCAL_APPOINTMENT_CACHE');

          await store.clear();
          for (const app of mappedApps) {
            await store.put(app);
          }

          await tx.done;

          setAppointments(mappedApps);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch appointments from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll('LOCAL_APPOINTMENT_CACHE');

      if (allCached && allCached.length > 0) {
        setAppointments(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline appointments from IndexedDB:", err);
    }
  };

  const fetchBarbers = async () => {
    try {
      const db = await openSecureDB();

      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('barbers')
          .select('*');

        if (error) throw error;
        if (data) {
          // Save to IndexedDB
          const tx = db.transaction(BARBER_CACHE_STORE, 'readwrite');
          const store = tx.objectStore(BARBER_CACHE_STORE);

          await store.clear();
          for (const t of data) {
            await store.put(t);
          }

          await tx.done;

          setBarbers(data);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch barbers from Supabase, loading from IndexedDB:", err);
    }

    try {
      const db = await openSecureDB();
      const allCached = await db.getAll(BARBER_CACHE_STORE);

      if (allCached && allCached.length > 0) {
        setBarbers(allCached);
      }
    } catch (err) {
      console.error("Failed to load offline barbers from IndexedDB:", err);
    }
  };

  // Derived state from useDashboardData and selectors
  const today = jakartaDate();
  const [startOfDay, endOfDay] = jakartaDayBounds(today);
  const [startOfYesterday] = jakartaDayBounds(addCalendarDays(today, -1));
  const unpostedQueue = useMemo(() => {
    const postedIds = new Set(onlineSalesData.recentTransactionIds);

    return offlineQueue.filter(item => item.type !== 'CREATE_TRANSACTION' || !postedIds.has(item.id));
  }, [offlineQueue, onlineSalesData.recentTransactionIds]);

  const totalSalesToday = useMemo(() => selectRevenue(onlineSalesData.sum, unpostedQueue, startOfDay), [onlineSalesData.sum, unpostedQueue, startOfDay]);
  const successTransactionsCount = useMemo(() => selectTransactionCount(onlineSalesData.count, unpostedQueue, startOfDay), [onlineSalesData.count, unpostedQueue, startOfDay]);

  const yesterdaySales = useMemo(() => selectYesterdayRevenue(onlineSalesData.yesterdaySum || 0, unpostedQueue, startOfYesterday, startOfDay), [onlineSalesData.yesterdaySum, unpostedQueue, startOfYesterday, startOfDay]);
  const yesterdayTransactionsCount = useMemo(() => selectYesterdayTransactionCount(onlineSalesData.yesterdayCount || 0, unpostedQueue, startOfYesterday, startOfDay), [onlineSalesData.yesterdayCount, unpostedQueue, startOfYesterday, startOfDay]);

  const guestRatio = useMemo(() => selectGuestRatio(onlineSalesData.rawTxs, offlineQueue), [onlineSalesData.rawTxs, offlineQueue]);
  const topServices = useMemo(() => selectTopServices(onlineSalesData.serviceCounts, offlineQueue, treatments), [onlineSalesData.serviceCounts, offlineQueue, treatments]);

  const averageTicketSize = useMemo(() => selectAverageTicketSize(totalSalesToday, successTransactionsCount), [totalSalesToday, successTransactionsCount]);
  const paymentMethodSplits = useMemo(() => selectPaymentMethodSplits(onlineSalesData.rawTxs, offlineQueue), [onlineSalesData.rawTxs, offlineQueue]);
  const membershipTierCounts = useMemo(() => selectMembershipTierCounts(customers), [customers]);
  const shiftSummary = useMemo(() => {
    const summary = selectShiftSummary(activeShift, onlineSalesData.rawTxs);

    return shiftExpectedCash === null ? summary : { ...summary, expectedCash: shiftExpectedCash };
  }, [activeShift, onlineSalesData.rawTxs, shiftExpectedCash]);
  const bookingStats = useMemo(() => selectBookingStatistics(appointments, today), [appointments, today]);
  const systemDiagnostics = useMemo(() => selectSystemDiagnostics(userRole, systemSnapshot, clockDrift, integrityReport), [userRole, systemSnapshot, clockDrift, integrityReport]);
  const safeModeViewModel = useMemo(() => ({
    isSafeModeActive: integrityReport?.overallStatus === 'CRITICAL',
    degradedBannerMessage: integrityReport?.overallStatus === 'CRITICAL' ? 'WARNING: Critical database integrity issues detected. Shift sync disabled.' : ''
  }), [integrityReport]);

  const hybridRevenue = useMemo(() => selectHybridRevenueSeries(onlineSalesData.serverRevenue, offlineQueue), [onlineSalesData.serverRevenue, offlineQueue]);

  const activityData = useMemo(
    () => selectHourlyRevenue(onlineSalesData.hourlySales, unpostedQueue, [startOfDay, endOfDay]),
    [onlineSalesData.hourlySales, unpostedQueue, startOfDay, endOfDay],
  );

  const loadQueueCounts = async () => {
    refetchDashboard();
  };

  // Atomic Invalidation & CustomEvent Listener
  useEffect(() => {
    const handleQueueUpdated = () => {
      loadQueueCounts();
      if (isLoggedIn && isOnline) void triggerManualSync();
    };

    const handleSyncComplete = () => {
      loadQueueCounts();
      if (isOnline) {
        queryClient.invalidateQueries({ queryKey: ['dashboard-sales'] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        void refreshProducts();
        fetchServices();
        fetchCustomers(); // FIX: Refresh customers after sync so newly-synced records appear in the UI
        runIntegrityAndAnomalyChecks();
      }
    };

    const handleCustomerCreated = () => {
      fetchCustomers();
    };

    const handleWorkerSync = (event: MessageEvent) => {
      if (event.data?.type !== 'MUTATION_SYNC_RESULT') return;
      if (event.data.result?.sessionRequired) {
        handleServerSessionRequired();

        return;
      }

      handleSyncComplete();
      window.dispatchEvent(new CustomEvent('pwa-sync-complete'));
    };

    const handleServerSessionRequired = () => {
      if (isLoggedIn) void suspendServerSession().catch(err => console.warn('Failed to update local session:', err));
    };

    navigator.serviceWorker?.addEventListener('message', handleWorkerSync);
    window.addEventListener('pos-queue-updated', handleQueueUpdated);
    window.addEventListener('global-sync-complete', handleSyncComplete);
    window.addEventListener('customer-created', handleCustomerCreated);
    window.addEventListener('pos-server-session-required', handleServerSessionRequired);

    return () => {
      navigator.serviceWorker?.removeEventListener('message', handleWorkerSync);
      window.removeEventListener('pos-queue-updated', handleQueueUpdated);
      window.removeEventListener('global-sync-complete', handleSyncComplete);
      window.removeEventListener('customer-created', handleCustomerCreated);
      window.removeEventListener('pos-server-session-required', handleServerSessionRequired);
    };
  }, [isLoggedIn, isOnline, queryClient]);

  useEffect(() => {
    loadQueueCounts();
    runIntegrityAndAnomalyChecks();
  }, [isLoggedIn, isOnline, userRole]);

  useEffect(() => {
    // Customer ID Recovery Migration
    // Repairs any customer whose id was generated with Math.random (short string)
    // instead of crypto.randomUUID(). Runs once on startup; skipped on clean systems.
    const runIdRecovery = async () => {
      try {
        const needsRepair = await hasInvalidCustomerIds();

        if (needsRepair) {
          console.warn('[App] Invalid customer IDs detected. Running recovery migration...');
          const stats = await runCustomerIdRecovery();

          console.log('[App] Recovery migration complete:', stats);
          // Refresh customer list so repaired customers appear immediately
          await fetchCustomers();
        }
      } catch (err) {
        console.error('[App] Recovery migration failed:', err);
      }
    };

    runIdRecovery();
  }, []);

  // Bootstrap: Simpan supabaseUrl & supabaseAnonKey ke IndexedDB saat mount.
  // WAJIB dilakukan dari main thread sebelum SW membutuhkan credentials.
  // import.meta.env tidak tersedia di Service Worker context, sehingga nilai ini
  // harus di-relay melalui IndexedDB oleh main thread.
  useEffect(() => {
    const bootstrapSWCredentials = async () => {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseAnonKey) {
        console.error('Bootstrap: VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY tidak terbaca. Service Worker tidak akan bisa sync!');

        return;
      }

      try {
        await bootstrapPublicCredentials(supabaseUrl, supabaseAnonKey);
        setIsAuthReady(true);
      } catch (err) {
        console.error('Bootstrap: Gagal menyimpan public credentials ke IndexedDB.', err);
      }
    };

    bootstrapSWCredentials();
  }, []);

  const fetchDiscounts = async () => {
    try {
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { data, error } = await supabase
          .from('discounts')
          .select('*')
          .eq('is_active', true);

        if (error) throw error;
        if (data && data.length > 0) {
          localStorage.setItem('fsrms_discounts', JSON.stringify(data));
          setDiscounts(data);

          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch discounts from Supabase, loading from LocalStorage:", err);
    }

    try {
      const stored = localStorage.getItem('fsrms_discounts');

      if (stored) {
        setDiscounts(JSON.parse(stored));
      }
    } catch (err) {
      console.error("Failed to load offline discounts:", err);
    }
  };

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
        import('./components/DashboardView');
        import('./components/CustomerDBView');
        import('./components/AppointmentsView');
      };
      
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(() => prefetchRoutes());
      } else {
        setTimeout(prefetchRoutes, 3000); // 3s fallback
      }
    }
  }, [isLoggedIn]);

  const triggerManualSync = async () => {
    try {
      const worker = navigator.serviceWorker?.controller;

      if (worker) {
        worker.postMessage({ type: 'BACKGROUND_SYNC_TRIGGER' });

        return;
      }

      const { flushMutationQueue } = await import('./utils/syncEngine');

      await flushMutationQueue();
    } catch (err) {
      console.error("Critical failure executing FIFO sync:", err);
    }
  };

  // State modification callbacks
  const handleAddTreatment = async (treatment: Treatment) => {
    if (userRole !== 'Owner/Manager') throw new Error('Hanya Owner/Manager yang dapat mengubah katalog layanan.');

    const payload = {
      id: treatment.id,
      nama_layanan: treatment.nama_layanan,
      kategori: treatment.kategori,
      harga_jual: treatment.harga_jual,
      duration_minutes: treatment.duration ?? 60,
      description: treatment.description || null,
      available_offline: Boolean(treatment.availableOffline ?? true),
      is_active: Boolean(treatment.is_active ?? true)
    };

    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        const { data: newSvc, error } = await supabase
          .from('services')
          .insert([payload])
          .select();

        if (error) {
          console.error("Supabase Insert Failed:", error.message);
          throw new Error(error.message);
        }

        if (newSvc && newSvc[0]) {
          const db = await openSecureDB();
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

          await tx.objectStore('LOCAL_SERVICE_CACHE').put(newSvc[0]);
          await tx.done;

          setServices(prev => [...prev, newSvc[0]]);
          setNotifications(prev => [`Layanan baru "${treatment.nama_layanan}" disinkronkan ke Supabase.`, ...prev]);
          setNotificationsCount(n => n + 1);

          return;
        }
      } catch (err) {
        console.error("Failed to insert service on Supabase:", err);
        throw err;
      }
    } else {
      // 2. Jalur Offline Murni (Hanya dipicu jika jaringan benar-benar timeout/putus)
      console.log("Aplikasi offline, memasukkan ke antrean IndexedDB...");
      try {
        await safeAddToQueue({ type: 'CREATE_SERVICE', payload });

        const db = await openSecureDB();
        const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

        await tx.objectStore('LOCAL_SERVICE_CACHE').put(payload);
        await tx.done;

        // Masukkan data lokal temporer dengan flag pending ke UI
        setServices(prev => [...prev, { ...payload, isPending: true }]);
        
        setNotifications(prev => [`Layanan baru "${treatment.nama_layanan}" disimpan secara lokal (offline queue).`, ...prev]);
        setNotificationsCount(n => n + 1);
      } catch (err) {
        console.error("Failed to save offline service:", err);
        throw err;
      }
    }
  };

  const handleEditTreatment = async (treatment: Treatment) => {
    if (userRole !== 'Owner/Manager' || !isOnline) throw new Error('Edit layanan memerlukan akun Owner dan koneksi internet.');
    const { supabase } = await import('./lib/supabaseClient');
    const { data, error } = await supabase.from('services').update({
      nama_layanan: treatment.nama_layanan,
      kategori: treatment.kategori,
      harga_jual: treatment.harga_jual,
      duration_minutes: treatment.duration,
      description: treatment.description || null,
    }).eq('id', treatment.id).eq('is_active', true).select().single();

    if (error) throw error;

    setServices(previous => previous.map(service => service.id === data.id ? data : service));
    try {
      const db = await openSecureDB();

      await db.put('LOCAL_SERVICE_CACHE', data);
    } catch (cacheError) {
      console.warn('Layanan tersimpan, tetapi cache lokal belum diperbarui.', cacheError);
    }
  };

  const handleDeleteTreatment = async (id: string) => {
    if (userRole !== 'Owner/Manager') return;

    if (isOnline) {
      try {
        const { supabase } = await import('./lib/supabaseClient');
        const { error } = await supabase.from('services').update({ is_active: false }).eq('id', id);

        if (error) {
          console.error("Failed to delete service on Supabase:", error);
        } else {
          const db = await openSecureDB();
          const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

          await tx.objectStore('LOCAL_SERVICE_CACHE').delete(id);
          await tx.done;

          setServices(prev => prev.filter(s => s.id !== id));
          setNotifications(prev => [`Layanan berhasil dinonaktifkan di Supabase.`, ...prev]);
          setNotificationsCount(n => n + 1);

          return;
        }
      } catch (err) {
        console.error("Failed to delete service:", err);
      }
    }

    // Offline fallback / direct local update
    try {
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_SERVICE_CACHE', 'readwrite');

      await tx.objectStore('LOCAL_SERVICE_CACHE').delete(id);
      await tx.done;

      setServices(prev => prev.filter(s => s.id !== id));
      setNotifications(prev => [`Layanan dinonaktifkan secara lokal.`, ...prev]);
      setNotificationsCount(n => n + 1);
    } catch (err) {
      console.error("Failed to delete local service:", err);
    }
  };

  const handleAddCustomer = async (customer: Customer) => {
    setCustomers(prev => [...prev, customer]);
    setNotifications(prev => [`Pelanggan baru "${customer.name}" terdaftar secara lokal.`, ...prev]);
    setNotificationsCount(n => n + 1);

    console.log('[SYNC-TRACE][1] handleAddCustomer fired.', {
      id: customer.id,
      name: customer.name,
      isOnline,
      hasSW: 'serviceWorker' in navigator,
      SWController: !!(navigator.serviceWorker?.controller)
    });

    try {
      // FIX: Persist customer to LOCAL_CUSTOMER_CACHE immediately so it survives page reload.
      // Without this, fetchCustomers() replaces the whole cache from Supabase on next load,
      // and since the customer hasn't synced yet it disappears from the UI.
      const db = await openSecureDB();
      const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');

      await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(customer);
      await cacheTx.done;
      console.log('[SYNC-TRACE][2] Wrote customer to LOCAL_CUSTOMER_CACHE.');

      console.log('[SYNC-TRACE][3] Calling safeAddToQueue...');
      await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: customer });
      console.log('[SYNC-TRACE][4] safeAddToQueue returned (mutation encrypted and written to OFFLINE_MUTATION_QUEUE).');

      await loadQueueCounts();
      console.log('[SYNC-TRACE][5] isOnline =', isOnline, '— will triggerManualSync:', isOnline);
      if (isOnline) {
        triggerManualSync();
      } else {
        console.warn('[SYNC-TRACE][5] OFFLINE — triggerManualSync SKIPPED. Mutation will wait for online/heartbeat event.');
      }
    } catch (err) {
      console.error("Failed to queue customer creation:", err);
    }
  };

  const handleEditCustomer = async (customer: Customer) => {
    setCustomers(prev =>
      prev.map(c => (c.id === customer.id ? customer : c))
    );
    setNotifications(prev => [`Perubahan data pelanggan "${customer.name}" disimpan secara lokal.`, ...prev]);
    setNotificationsCount(n => n + 1);

    console.log('[SYNC-TRACE] handleEditCustomer fired.', {
      id: customer.id,
      name: customer.name,
      isOnline
    });

    try {
      const db = await openSecureDB();
      const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');

      await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(customer);
      await cacheTx.done;
      console.log('[SYNC-TRACE] Wrote updated customer to LOCAL_CUSTOMER_CACHE.');

      await safeAddToQueue({ type: 'UPDATE_CUSTOMER', payload: customer });
      await loadQueueCounts();

      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to queue customer update:", err);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    // Check if there are any appointments in local cache for this customer
    const hasLocalAppointments = appointments.some(app => app.customer_id === id);

    if (hasLocalAppointments) {
      alert("Gagal menghapus pelanggan: Pelanggan ini memiliki reservasi/janji temu aktif.");

      return;
    }

    try {
      const db = await openSecureDB();

      // 1. Remove any pending CREATE_CUSTOMER or UPDATE_CUSTOMER mutations from OFFLINE_MUTATION_QUEUE
      // since the customer is being deleted, we cancel any unsynced creation/update.
      const queueTx = db.transaction('OFFLINE_MUTATION_QUEUE', 'readwrite');
      const queueStore = queueTx.objectStore('OFFLINE_MUTATION_QUEUE');
      const pendingMutation = await queueStore.get(id);

      if (pendingMutation && (pendingMutation.type === 'CREATE_CUSTOMER' || pendingMutation.type === 'UPDATE_CUSTOMER')) {
        await queueStore.delete(id);
        console.log(`Cancelled pending customer mutation in queue for ID: ${id}`);
      }

      await queueTx.done;

      // 2. Delete customer from local cache
      const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');

      await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').delete(id);
      await cacheTx.done;

      // Update state
      setCustomers(prev => prev.filter(c => c.id !== id));
      setNotifications(prev => [`Pelanggan berhasil dihapus.`, ...prev]);
      setNotificationsCount(n => n + 1);

      // 3. Process remote deletion or queue it
      if (isOnline) {
        const { supabase } = await import('./lib/supabaseClient');
        const { error } = await supabase.from('customers').delete().eq('id', id);

        if (error) {
          console.error("Failed to delete customer on Supabase:", error);
          if (error.code === '23503') {
            alert("Gagal menghapus pelanggan: Pelanggan ini memiliki riwayat transaksi atau reservasi.");
          } else {
            alert(`Gagal menghapus pelanggan: ${error.message || 'Terjadi kesalahan sistem.'}`);
          }

          // Restore customer to local cache and state since server rejected the delete
          await fetchCustomers();

          return;
        }
      } else {
        // If offline, we queue the DELETE_CUSTOMER mutation
        await safeAddToQueue({ type: 'DELETE_CUSTOMER', payload: { id } });
      }

      await loadQueueCounts();
    } catch (err) {
      console.error("Failed to delete customer:", err);
    }
  };

  const updateAppointmentStatus = async (app: Appointment, newStatus: 'Scheduled' | 'In Progress' | 'Done' | 'Cancelled') => {
    const updatedApp = { ...app, status: newStatus };
    const dbPayload = {
      id: app.id,
      status: newStatus
    };

    try {
      // 1. Update local IndexedDB cache LOCAL_APPOINTMENT_CACHE
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');
      const store = tx.objectStore('LOCAL_APPOINTMENT_CACHE');
      const cached = await store.get(app.id);

      if (cached) {
        cached.status = newStatus;
        await store.put(cached);
      } else {
        await store.put(updatedApp);
      }

      await tx.done;

      // 2. Update React memory state
      setAppointments(prev => prev.map(a => a.id === app.id ? updatedApp : a));

      // 3. Queue the UPDATE_APPOINTMENT status mutation
      await safeAddToQueue({ type: 'UPDATE_APPOINTMENT', payload: dbPayload });
      await loadQueueCounts();

      // 4. If online, trigger sync
      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error(`Failed to update appointment status to ${newStatus}:`, err);
    }
  };

  const handleAddAppointment = async (app: Appointment) => {
    if (!app.appointment_ts) return;

    const dbPayload = {
      id: app.id,
      customer_id: app.customer_id || '00000000-0000-0000-0000-000000000000',
      barber_id: app.barber_id,
      service_id: app.service_id,
      appointment_ts: app.appointment_ts,
      status: app.status || 'Scheduled'
    };

    try {
      // 1. Save to local IndexedDB cache LOCAL_APPOINTMENT_CACHE
      const db = await openSecureDB();
      const tx = db.transaction('LOCAL_APPOINTMENT_CACHE', 'readwrite');

      await tx.objectStore('LOCAL_APPOINTMENT_CACHE').put(app);
      await tx.done;

      // 2. Add to React memory state
      setAppointments(prev => [...prev, app]);

      // 3. Queue the CREATE_APPOINTMENT mutation
      await safeAddToQueue({ type: 'CREATE_APPOINTMENT', payload: dbPayload });
      await loadQueueCounts();

      // 4. Notify system
      setNotifications(prev => [`Jadwal booking baru untuk "${app.patientName}" berhasil disimpan secara lokal (offline queue).`, ...prev]);
      setNotificationsCount(n => n + 1);

      // 5. If online, trigger sync
      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to process appointment creation:", err);
    }
  };

  const handleRescheduleAppointment = async (original: Appointment, updated: Appointment) => {
    if (!isOnline) throw new Error('Sambungkan internet untuk mengubah jadwal.');
    if ((userRole !== 'Owner/Manager' && userRole !== 'Kasir/Front Desk') ||
        original.status !== 'Scheduled' || !original.appointment_ts || !updated.appointment_ts) {
      throw new Error('Janji temu ini tidak dapat diubah.');
    }

    const { supabase } = await import('./lib/supabaseClient');
    const { data, error } = await supabase.from('appointments')
      .update({ appointment_ts: updated.appointment_ts, barber_id: updated.barber_id })
      .eq('id', original.id)
      .eq('status', 'Scheduled')
      .eq('appointment_ts', original.appointment_ts)
      .eq('barber_id', original.barber_id)
      .select('id')
      .maybeSingle();

    if (error?.code === 'P0001') throw new Error(error.message);
    if (error) throw new Error('Jadwal gagal diubah. Periksa koneksi lalu coba lagi.');
    if (!data) throw new Error('Jadwal telah berubah atau belum tersinkron. Muat ulang jadwal dan coba lagi.');

    setAppointments(current => current.map(app => app.id === updated.id ? updated : app));
    try {
      const db = await openSecureDB();

      await db.put('LOCAL_APPOINTMENT_CACHE', updated);
    } catch (error) {
      console.warn('Jadwal sudah diubah di server. Cache jadwal gagal diperbarui.', error);
    }
  };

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

  const handleAddBarber = async (barber: Barber) => {
    const payload = {
      id: barber.id,
      nama: barber.nama,
      commission_rate: barber.commission_rate ?? 0,
      is_active: Boolean(barber.is_active ?? true),
      created_at: barber.created_at || new Date().toISOString()
    };

    try {
      const db = await openSecureDB();
      const tx = db.transaction(BARBER_CACHE_STORE, 'readwrite');

      await tx.objectStore(BARBER_CACHE_STORE).put(payload);
      await tx.done;

      setBarbers(prev => [...prev, payload]);

      await safeAddToQueue({ type: 'CREATE_BARBER', payload });
      await loadQueueCounts();

      setNotifications(prev => [`Barber baru "${barber.nama}" didaftarkan secara lokal.`, ...prev]);
      setNotificationsCount(n => n + 1);

      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to process barber creation:", err);
    }
  };

  const handleUpdateBarber = async (id: string, updates: Partial<Barber>) => {
    try {
      const db = await openSecureDB();
      const tx = db.transaction(BARBER_CACHE_STORE, 'readwrite');
      const store = tx.objectStore(BARBER_CACHE_STORE);
      const cached = await store.get(id);

      if (!cached) {
        throw new Error(`Barber with ID ${id} not found in cache.`);
      }

      const updated = { ...cached, ...updates };

      await store.put(updated);
      await tx.done;

      setBarbers(prev => prev.map(t => t.id === id ? updated : t));

      await safeAddToQueue({ type: 'UPDATE_BARBER', payload: { id, ...updates } });
      await loadQueueCounts();

      setNotifications(prev => [`Data barber "${updated.nama}" diperbarui secara lokal.`, ...prev]);
      setNotificationsCount(n => n + 1);

      if (isOnline) {
        triggerManualSync();
      }
    } catch (err) {
      console.error("Failed to update barber:", err);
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
      className="bg-background text-on-background font-sans antialiased flex h-dvh w-full min-w-0 leading-relaxed">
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
                  const { resumeSyncEngine } = await import('./utils/controlPlane');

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
              onClick={() => setCurrentTab('settings')}
              className="bg-surface text-danger-strong px-3 py-1 rounded text-[10px] font-bold shadow-premium-sm hover:bg-danger-container uppercase tracking-widest cursor-pointer"
            >
              Buka Pengaturan IT
            </button>
          </div>
        )}

        {/* Unified Elegant TopNavBar Header */}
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
              <button type="button" onClick={() => setReauthOpen(true)} className="btn-secondary min-h-12 col-start-1 row-start-2">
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
                onClick={() => setNotificationsCount(0)}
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

        {/* Dynamic Inner Tab Viewport Router block */}
        <div className="flex-1 min-w-0 min-h-0 p-3 sm:p-5 xl:p-8 overflow-y-auto max-w-7xl mx-auto w-full pb-8">
          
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
            <div className="space-y-6 max-w-3xl anim-fade-in" id="settings-tab">
              <div className="border-b border-outline-variant pb-4">
                <h2 className="text-xl font-bold text-on-surface font-display flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-primary" />
                  System Settings
                </h2>
                <p className="text-xs font-medium text-outline mt-1">Configure offline preferences, view local IndexedDB queues, and inspect Supabase trigger configurations.</p>
              </div>

              {/* Network, Role and General System state card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                
                <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-4">
                  <h3 className="text-sm font-semibold text-on-surface">Status Sinkronisasi Lokal</h3>
                  
                  <div className="flex flex-wrap gap-2 justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">
                    <span className="text-xs font-semibold">Status Jaringan:</span>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${isOnline ? 'bg-success-soft text-success-strong' : 'bg-danger-soft text-danger-strong'}`}>
                      {isOnline ? 'Terhubung ke Supabase' : isNetworkOnline ? 'Sesi lokal' : 'Jaringan offline'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">
                    <span className="text-xs font-semibold">Antrean Mutasi Terenkripsi:</span>
                    <span className="text-xs font-bold text-on-surface">{pendingSyncCount} Record</span>
                  </div>

                  <div className="flex flex-wrap gap-2 justify-between items-center p-3 bg-surface-container rounded-lg border border-outline-variant/50">

                  </div>

                  {isNetworkOnline && !hasServerSession && (
                    <button 
                      onClick={() => setReauthOpen(true)}
                      className="w-full bg-primary-container text-on-primary-container py-2.5 rounded-lg text-xs font-bold hover:opacity-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      Masuk kembali untuk sinkronisasi
                    </button>
                  )}
                </div>

                <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">Kategori Keanggotaan (Loyalty Tiers)</h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed mt-2 font-normal">
                      Otomatisasi dijalankan di server Supabase via database trigger dari tabel <code>transactions</code> ketika berstatus **'Done'**:
                    </p>
                    <ul className="text-sm mt-3 space-y-2 list-disc list-inside font-normal text-on-surface-variant">
                      <li><strong className="font-semibold text-on-surface">Silver:</strong> Default tanpa minimal kriteria</li>
                      <li><strong className="font-semibold text-gold-foreground">Gold:</strong> Belanja &gt; Rp 2.000.000 ATAU &gt; 10 kunjungan</li>
                      <li><strong className="font-semibold text-neutral-foreground">Platinum:</strong> Belanja &gt; Rp 5.000.000 ATAU &gt; 25 kunjungan</li>
                    </ul>
                  </div>

                  <div className="bg-inverse-surface text-on-inverse-surface text-xs font-mono wrap-anywhere p-2 rounded-lg leading-relaxed mt-2 max-h-24 overflow-y-auto">
                    -- Supabase Trigger code in triggers.sql<br />
                    CREATE TRIGGER trg_on_transaction_finished<br />
                    AFTER INSERT OR UPDATE ON transactions...
                  </div>
                </div>

              </div>

              {/* Kartu Integrasi PWA */}
              <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-surface-dim flex items-center justify-center border border-border">
                    <Download className="w-4 h-4 text-secondary" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">Aplikasi Native Desktop &amp; Mobile (PWA)</h3>
                    <p className="text-[11px] font-medium text-outline mt-0.5">Jalankan AuraDesk langsung dari layar utama untuk kemudahan akses offline.</p>
                  </div>
                </div>

                {installed ? (
                  <div className="bg-success-container border border-success-border rounded-xl p-4 flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-success mt-0.5 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-success-strong">Aplikasi Terpasang (Standalone Mode)</h4>
                      <p className="text-xs font-normal text-success-strong mt-1 leading-relaxed">
                        AuraDesk saat ini berjalan sebagai aplikasi native terinstal. Anda mendapatkan performa optimal dan perlindungan sinkronisasi data offline terbaik.
                      </p>
                    </div>
                  </div>
                ) : isInstallable ? (
                  <div className="border border-outline-variant bg-surface-hover rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-primary">Aplikasi Siap Diunduh</h4>
                      <p className="text-xs font-normal text-on-surface-variant leading-relaxed max-w-lg">
                        Unduh AuraDesk untuk mendapatkan shortcut di desktop komputer atau handphone Anda. Nikmati transisi layar lebih cepat dan keandalan data 100% offline.
                      </p>
                    </div>
                    <button 
                      onClick={installApp}
                      className="bg-secondary text-on-solid hover:bg-primary font-bold text-xs px-5 py-3 rounded-xl transition-all shadow-premium-brand hover:shadow-premium-brand flex items-center gap-2 cursor-pointer shrink-0 self-stretch sm:self-auto justify-center"
                    >
                      <Download className="w-4 h-4" />
                      Pasang Aplikasi
                    </button>
                  </div>
                ) : showIOSPrompt ? (
                  <div className="border border-outline-variant bg-surface-hover rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-secondary" />
                      <h4 className="text-xs font-bold text-primary">Petunjuk Instalasi untuk iOS Safari (iPhone / iPad)</h4>
                    </div>
                    <p className="text-xs font-normal text-on-surface-variant leading-relaxed">
                      Browser iOS Safari tidak mendukung unduhan otomatis sekali klik. Silakan ikuti langkah manual berikut untuk memasang AuraDesk:
                    </p>
                    <ol className="text-xs font-normal text-on-surface-variant space-y-2 pl-4 list-decimal leading-relaxed">
                      <li>
                        Ketuk tombol <strong>Bagikan (Share)</strong> <span className="bg-neutral-surface px-1.5 py-0.5 rounded border border-neutral-border text-[10px] font-mono">📥</span> atau <span className="bg-neutral-surface px-1.5 py-0.5 rounded border border-neutral-border text-[10px] font-mono">⎋</span> di bar bawah Safari Anda.
                      </li>
                      <li>
                        Gulir menu bagikan ke bawah, pilih opsi <strong>"Tambahkan ke Layar Utama" (Add to Home Screen)</strong> <span className="bg-neutral-surface px-1.5 py-0.5 rounded border border-neutral-border text-[10px] font-mono">＋</span>.
                      </li>
                      <li>
                        Ketuk tombol <strong>"Tambah" (Add)</strong> di sudut kanan atas layar untuk mengonfirmasi.
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="bg-background border border-neutral-border rounded-xl p-4 flex items-start gap-3">
                    <Info className="w-5 h-5 text-muted mt-0.5 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-neutral-strong">Instalasi melalui Browser</h4>
                      <p className="text-xs font-normal text-muted mt-1 leading-relaxed">
                        Jika tersedia, pilih opsi Pasang Aplikasi atau Tambahkan ke Layar Utama di bilah alamat atau menu browser untuk memasang AuraDesk. Tersedianya opsi ini bergantung pada dukungan browser Anda.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <TerminalPinSettings key={currentUser.id} configured={terminalAccounts().some(account => account.id === currentUser.id)}
                isOnline={isOnline} onSave={async (password, pin) => {
                  const result = await configureTerminalPin(password, pin);

                  if (result.success) setPinRevision(value => value + 1);

                  return result;
                }} />
              {userRole === 'Owner/Manager' && <OwnerVoidPin isOnline={isOnline} ownerId={currentUser.id} />}
              {/* Detailed IndexedDB Queue Inspector Dashboard */}
              <Suspense fallback={
                <div className="bg-surface border border-outline-variant rounded-xl p-8 text-center space-y-4 shadow-premium-md">
                  <div className="w-8 h-8 border-4 border-primary-muted border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-on-surface-variant font-semibold">Memuat Telemetri &amp; Antrean...</p>
                </div>
              }>
                <QueueInspector userRole={userRole} />
              </Suspense>

              {/* Developer walkthrough hints */}
              <div className="bg-surface border border-outline-variant rounded-xl p-6 shadow-premium-sm space-y-3">
                <div className="flex items-center gap-1.5 text-primary">
                  <Info className="w-4 h-4 text-primary-muted" />
                  <span className="font-semibold text-xs uppercase tracking-wide">Developer &amp; QA Walkthrough Guide:</span>
                </div>
                <div className="text-sm font-normal text-on-surface-variant leading-relaxed space-y-1">
                  <p>1. **Uji Kasus Offline:** Matikan jaringan dengan memilih tombol **OFFLINE** di kanan atas.</p>
                  <p>2. **Proses POS Transaksi:** Pilih menu Terminal POS, isi keranjang, select Pembayaran **Opsi B (Bukti Transfer)**.</p>
                  <p>3. **Uji Komperesor Berkas:** Unggah foto acak pada input berkas. Utilitas visual akan menampilkan kompresi instan dari foto asli (misal 5MB) berukuran super kecil (112KB), di bawah batas standar **&lt; 150KB**!</p>
                  <p>4. **Selesaikan Transaksi:** Selesaikan dan cetak struk. Transaksi akan langsung masuk ke tabel IndexedDB.</p>
                  <p>5. **Kembali Online:** Klik tombol **ONLINE**. Tonton sinkronisasi FIFO instan, total omset bertambah, dan loyalty tier pemilik dihitung ulang secara otomatis berkat database triggers!</p>
                </div>
              </div>

            </div>
          )}
        </div>
      </main>

      {isMobile && (
        <div className="fixed bottom-0 left-0 right-0 h-16 bg-sidebar-bg border-t border-outline-variant flex justify-around items-center z-40 shadow-premium-lg px-2">
          <button 
            onClick={() => { setCurrentTab('pos'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${currentTab === 'pos' && !isMobileMenuOpen ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Terminal POS</span>
          </button>
          <button 
            onClick={() => { setCurrentTab('appointments'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${currentTab === 'appointments' && !isMobileMenuOpen ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <Calendar className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Janji Temu</span>
          </button>
          <button 
            onClick={() => { setCurrentTab('customers'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${currentTab === 'customers' && !isMobileMenuOpen ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Pelanggan</span>
          </button>
          <button 
            onClick={() => setIsMobileMenuOpen(true)}
            aria-expanded={isMobileMenuOpen}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${(isMobileMenuOpen || !['pos', 'appointments', 'customers'].includes(currentTab)) ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Lainnya</span>
          </button>
        </div>
      )}

      {/* Drawer Menu Lainnya */}
      {isMobile && isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-inverse-surface/40 backdrop-blur-xs">
          <div className="absolute inset-0" onClick={() => setIsMobileMenuOpen(false)} />
          <div className="relative bg-surface rounded-t-3xl p-4 sm:p-6 shadow-overlay max-h-[85dvh] overflow-y-auto space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-border">
              <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">AuraDesk Menu</h3>
              <button onClick={() => setIsMobileMenuOpen(false)} className="text-muted-light hover:text-muted font-bold p-1">✕</button>
            </div>
            <NavigationGroups mobile currentTab={currentTab} userRole={userRole}
              onTabChange={tab => { setCurrentTab(tab); setIsMobileMenuOpen(false); }} />

            <div className="border-t border-border pt-4 flex flex-col gap-3.5">
              <div className="flex items-center gap-3 bg-surface-hover p-3 rounded-2xl border border-border">
                <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-on-solid"><User className="w-4 h-4" /></div>
                <div>
                  <span className="text-xs font-bold text-primary block leading-tight">{currentUser.nama_lengkap}</span>
                  <span className="text-[9px] font-bold text-muted-light block uppercase mt-0.5">{userRole}</span>
                </div>
              </div>
              <button 
                onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
                className="w-full py-3 bg-danger-container text-danger hover:bg-danger-soft font-bold rounded-2xl text-xs flex justify-center items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Keluar Sistem
              </button>
            </div>
          </div>
        </div>
      )}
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
