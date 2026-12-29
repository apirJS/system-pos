import type { QueuedMutation } from '../utils/storageAdapter';
import { errorMessage } from '../lib/errorMessage';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { RefreshCw, Banknote, AlertCircle } from 'lucide-react';
import { Treatment, CartItem, Customer, Discount, CashShift, OfflineTransaction, Barber, type PaymentMethod, type RetailProduct, type SinglePaymentMethod } from '../types';
import { calculateTotals, completeSale, expectedShiftCash, MAX_MONEY_AMOUNT, parseSplitPayment, paymentLabels, rupiah, singlePaymentMethods, validateShiftCashInput, type ReceiptData } from '../lib/posSales';
import { CUSTOMER_NAME_MAX_LENGTH, normalizeLocalPhone } from '../lib/customerValidation';
import { NAME_MAX_LENGTH } from '../lib/inputValidation';
import { safeAddToQueue, saveActiveShift, loadActiveShift, clearActiveShift, getStorageAdapter, openSecureDB, getAuthenticatedSessionToken, getSessionCredentials } from '../utils/storageEngine';
import { persistCashShiftOpening, persistCashShiftClosing } from '../utils/cashShiftSync';
import { compressImage } from '../lib/imageCompressor';
import { getFlag } from '../utils/featureFlags';
import { cartItemDetails, matchesProduct } from '../lib/retailProducts';

// Import newly refactored subcomponents
import ProductCatalog from './pos/ProductCatalog';
import CartPanel from './pos/CartPanel';
import CustomerSelector from './pos/CustomerSelector';
import ReceiptModal from './pos/ReceiptModal';
import CloseShiftModal from './pos/CloseShiftModal';
import CashExpenseModal from './pos/CashExpenseModal';

type CartDraft = {
  cart: CartItem[];
  selectedCustomerId: string;
  activeAppointmentId?: string;
  walkInId?: string;
  walkInName?: string;
  manualDiscount: string;
  tipInput: string;
  tipBarberId: string;
};

type OpenBill = CartDraft & { id: string; savedAt: string };

const emptySplit = { Cash: '', QRIS: '', 'Bank Transfer': '' };

type OfflineVerificationMode = 'sender' | 'photo';

interface POSTerminalViewProps {
  treatments: Treatment[];
  products: RetailProduct[];
  productsLoading: boolean;
  productsError: boolean;
  refreshProducts: () => Promise<void>;
  onAddTransaction: (amount: number, updatedCustomersList: Customer[], appointmentId?: string) => void;
  customers: Customer[];
  barbers: Barber[];
  isOnline: boolean;
  onRefreshQueues: () => void;
  preFilledCart?: {
    customerId: string;
    treatmentId: string;
    appointmentId?: string;
    barberId?: string;
    walkInId?: string;
    customerName?: string;
  } | null;
  onClearPreFilledCart?: () => void;
  discounts: Discount[];
  currentUser?: {
    id: string;
    email: string;
    nama_lengkap: string;
  };
  isAuthReady: boolean;
  offlineQueue?: Pick<QueuedMutation, 'type'>[];
  isMobile?: boolean;
}

const MEANINGLESS_INPUTS = ['', '.', '-', 'test', 'xxx', 'asdf', '0', '00', 'n/a'];
const CART_BACKUP_KEY = 'fsrms_pos_cart_v2';
const GUEST_CUSTOMER_ID = '00000000-0000-0000-0000-000000000000';
const MAX_SENDER_NAME_LENGTH = 100;

export default function POSTerminalView({
  treatments,
  products,
  productsLoading,
  productsError,
  refreshProducts,
  onAddTransaction,
  customers,
  barbers,
  isOnline,
  onRefreshQueues,
  preFilledCart,
  onClearPreFilledCart,
  discounts,
  currentUser,
  isAuthReady,
  offlineQueue = [],
  isMobile = false,
}: POSTerminalViewProps) {
  const cashierId = currentUser?.id?.trim();
  const hasCashierId = !!cashierId && cashierId !== 'undefined' && cashierId !== 'null';

  const CHECKOUT_V2_ENABLED = getFlag('CHECKOUT_V2_ENABLED');
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);

  // Checkout V2 Post-Checkout Capture Modal state
  const [isCustomerCaptureOpen, setIsCustomerCaptureOpen] = useState(false);
  const [captureName, setCaptureName] = useState('');
  const [captureWA, setCaptureWA] = useState('');
  const [captureError, setCaptureError] = useState('');
  const captureNameValue = captureName.trim();
  const capturePhoneValue = normalizeLocalPhone(captureWA);
  const captureNameLength = [...captureNameValue].length;
  const captureNameError = captureNameValue && (captureNameLength < 2 ||
    captureNameLength > CUSTOMER_NAME_MAX_LENGTH || MEANINGLESS_INPUTS.includes(captureNameValue.toLowerCase()))
    ? `Masukkan nama pelanggan yang valid (2–${CUSTOMER_NAME_MAX_LENGTH} karakter).`
    : '';
  const capturePhoneError = captureWA.trim() && !capturePhoneValue
    ? 'Nomor WhatsApp harus diawali 08 dan berisi 10–14 digit.'
    : '';

  // --- Catalog & Cart ---
  const [searchTerm, setSearchTerm] = useState('');

  const cartBackupKey = `${CART_BACKUP_KEY}:${cashierId ?? 'guest'}`;
  const [cartBackup] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(cartBackupKey) || sessionStorage.getItem(CART_BACKUP_KEY) || 'null');
    } catch { return null; }
  });
  const [cart, setCart] = useState<CartItem[]>(cartBackup?.cart ?? []);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(cartBackup?.selectedCustomerId || GUEST_CUSTOMER_ID);
  const [activeAppointmentId, setActiveAppointmentId] = useState<string | undefined>(cartBackup?.activeAppointmentId);
  const [walkInId, setWalkInId] = useState<string | undefined>(cartBackup?.walkInId);
  const [walkInName, setWalkInName] = useState<string | undefined>(cartBackup?.walkInName);

  const [manualDiscount, setManualDiscount] = useState(cartBackup?.manualDiscount ?? '');
  const [tipInput, setTipInput] = useState(cartBackup?.tipInput ?? '');
  const [tipBarberId, setTipBarberId] = useState(cartBackup?.tipBarberId ?? '');
  const [split, setSplit] = useState<Record<SinglePaymentMethod, string>>(emptySplit);
  const [openBills, setOpenBills] = useState<OpenBill[]>([]);
  const [billError, setBillError] = useState('');
  const [billBusy, setBillBusy] = useState(false);
  const billPrefix = `open-bill:${cashierId}:`;
  const currentDraft: CartDraft = { cart, selectedCustomerId, activeAppointmentId, walkInId, walkInName, manualDiscount, tipInput, tipBarberId };

  useEffect(() => {
    if (!cashierId) return;
    let disposed = false;
    const read = async () => {
      const db = await getStorageAdapter();
      const records = await db.getAll<{ id: string }>('SYNC_ENGINE_STATE');

      if (!disposed) setOpenBills(records.filter((record): record is OpenBill => record.id?.startsWith?.(billPrefix) &&
        'savedAt' in record && typeof record.savedAt === 'string' && 'cart' in record && Array.isArray(record.cart))
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
    };

    void read().catch(() => { if (!disposed) setBillError('Pesanan terbuka gagal dimuat.'); });

    return () => { disposed = true; };
  }, [billPrefix, cashierId]);

  useEffect(() => {
    if (cashierId) sessionStorage.removeItem(CART_BACKUP_KEY);
    if (cart.length > 0) {
      sessionStorage.setItem(cartBackupKey, JSON.stringify(currentDraft));
    } else {
      sessionStorage.removeItem(cartBackupKey);
    }
  }, [cart, cartBackupKey, cashierId, selectedCustomerId, activeAppointmentId, walkInId, walkInName, manualDiscount, tipInput, tipBarberId]);

  const [lastTransactionId, setLastTransactionId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [cashInput, setCashInput] = useState('');

  // --- Shift / Cash Harian ---
  const [activeShift, setActiveShift] = useState<CashShift | null>(null);
  const [isShiftLoading, setIsShiftLoading] = useState(true);
  const [isShiftSaving, setIsShiftSaving] = useState(false);
  const [shiftError, setShiftError] = useState<string | null>(null);
  const shiftRevision = useRef(0);

  const [startingCashInput, setStartingCashInput] = useState('');
  const [operatorNameInput, setOperatorNameInput] = useState('');
  const [actualCashInput, setActualCashInput] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseSaved, setExpenseSaved] = useState(false);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);

  // Restore activeShift from IndexedDB
  useEffect(() => {
    const restoreShiftFromIDB = async () => {
      try {
        const restored = await loadActiveShift();

        if (restored) {
          setActiveShift(restored);
        }
      } catch (err) {
        console.error('[ActiveShift] Failed to restore shift:', err);
      } finally {
        setIsShiftLoading(false);
      }
    };

    restoreShiftFromIDB();
  }, []);

  // Auto-fill operator name
  useEffect(() => {
    const name = currentUser?.nama_lengkap;

    if (name) {
      setOperatorNameInput((prev) => prev === '' ? name : prev);
    }
  }, [currentUser]);

  // Reconcile the local shift with the operator's open shift on the server.
  const fetchCashShifts = async () => {
    if (!isOnline || !currentUser?.id || isShiftSaving || isShiftLoading) return;
    const revision = shiftRevision.current;

    try {
      const db = await getStorageAdapter();
      const [pending, quarantined] = await Promise.all([
        db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE'),
        db.getAll<Pick<QueuedMutation, 'type'>>('QUARANTINED_MUTATIONS')
      ]);

      // A locally closed shift may remain open on the server until synchronization.
      if ([...pending, ...quarantined].some(item => item.type === 'CLOSE_CASH_SHIFT')) return;

      const { supabase } = await import('../lib/supabaseClient');
      let query = supabase.from('cash_shifts').select('*');

      query = activeShift?.id
        ? query.eq('id', activeShift.id)
        : query.eq('cashier_id', currentUser.id).eq('status', 'Open').order('start_time', { ascending: false }).limit(1);
      const { data, error } = await query.maybeSingle();

      if (error) throw error;
      if (shiftRevision.current !== revision) return;

      if (data?.status === 'Closed') {
        await clearActiveShift();
        setActiveShift(null);
      } else if (data) {
        const shift = { ...data, operator_name: data.operator_name || currentUser.nama_lengkap } as CashShift;

        await saveActiveShift(shift);
        setActiveShift(shift);
      }
    } catch (err) {
      console.error('Failed to verify shift on server:', err);
    }
  };

  useEffect(() => {
    if (!isAuthReady) return;
    fetchCashShifts();
    window.addEventListener('global-sync-complete', fetchCashShifts);
    window.addEventListener('pwa-sync-complete', fetchCashShifts);

    return () => {
      window.removeEventListener('global-sync-complete', fetchCashShifts);
      window.removeEventListener('pwa-sync-complete', fetchCashShifts);
    };
  }, [isAuthReady, activeShift?.id, isOnline, isShiftLoading, isShiftSaving, currentUser?.id]);

  const operatorName = operatorNameInput.trim();
  const operatorNameLength = [...operatorName].length;
  const isOperatorNameValid = operatorNameLength >= 3 && operatorNameLength <= NAME_MAX_LENGTH;
  const operatorNameError = operatorNameInput.length > 0 && !isOperatorNameValid;
  const { amount: startingCash, error: startingCashError } = validateShiftCashInput(startingCashInput);
  const { amount: actualCash, error: actualCashError } = validateShiftCashInput(actualCashInput);
  const isOpenShiftReady = startingCash !== null && isOperatorNameValid && hasCashierId && isAuthReady && !isShiftSaving;
  const isCloseShiftReady = !!activeShift?.id && actualCash !== null && isAuthReady && !isShiftSaving;

  const handleOpenShift = async () => {
    if (!isOpenShiftReady || !cashierId) return;
    const payload = {
      id: crypto.randomUUID(),
      cashier_id: cashierId,
      operator_name: operatorName,
      starting_cash: startingCash,
      expected_cash: startingCash,
      status: 'Open' as const,
      start_time: new Date().toISOString(),
    };

    setIsShiftSaving(true);
    shiftRevision.current++;
    setShiftError(null);
    try {
      let saved = false;

      if (isOnline) {
        try {
          const { supabase } = await import('../lib/supabaseClient');
          const { error } = await persistCashShiftOpening(supabase, payload);

          if (error) throw error;
          saved = true;
        } catch (err) {
          console.warn('Shift opening will be retried by synchronization:', err);
        }
      }

      if (!saved) {
        await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload });
        onRefreshQueues();
      }

      await saveActiveShift(payload);
      setActiveShift(payload);
      window.dispatchEvent(new CustomEvent('shift-updated'));
    } catch (err) {
      console.error('Could not save cash shift opening:', err);
      setShiftError('Gagal menyimpan shift. Coba kembali.');
    } finally {
      setIsShiftSaving(false);
    }
  };

  const handleCloseShift = async () => {
    if (!activeShift || !isCloseShiftReady) return;
    setIsShiftSaving(true);
    shiftRevision.current++;
    setShiftError(null);
    try {
      const { supabase } = await import('../lib/supabaseClient');
      const expectedCash = await expectedShiftCash(supabase, activeShift, isOnline).catch(() => expectedShiftCash(supabase, activeShift, false));
      const payload = {
        id: activeShift.id,
        end_time: new Date().toISOString(),
        actual_cash: actualCash,
        expected_cash: expectedCash,
        status: 'Closed',
      };
      let saved = false;

      if (isOnline) {
        try {
          const db = await getStorageAdapter();
          const pending = await db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE');

          // Complete pending openings and transactions before closing a shift.
          if (!pending.some(item => ['CREATE_CASH_SHIFT', 'CREATE_TRANSACTION', 'UPDATE_TRANSACTION'].includes(item.type))) {
            const { error } = await persistCashShiftClosing(supabase, payload);

            if (error) throw error;
            saved = true;
          }
        } catch (err) {
          console.warn('Shift closing will be retried by synchronization:', err);
        }
      }

      if (!saved) {
        await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });
        onRefreshQueues();
      }

      await clearActiveShift();
      setActiveShift(null);
      setOperatorNameInput('');
      setActualCashInput('');
      setIsCloseShiftModalOpen(false);
      window.dispatchEvent(new CustomEvent('shift-updated'));
    } catch (err) {
      console.error('Could not save cash shift closing:', err);
      setShiftError('Gagal menutup shift. Coba kembali.');
    } finally {
      setIsShiftSaving(false);
    }
  };

  // Auto-fill draft transaction from appointment
  useEffect(() => {
    if (preFilledCart) {
      const treatment = treatments.find((t) => t.id === preFilledCart.treatmentId);

      if (treatment) {
        resetCart();
        setCart([{ treatment, quantity: 1, barber_id: preFilledCart.barberId, lineId: crypto.randomUUID() }]);
        setSelectedCustomerId(preFilledCart.customerId);
        setActiveAppointmentId(preFilledCart.appointmentId);
        setWalkInId(preFilledCart.walkInId);
        setWalkInName(preFilledCart.customerName);
      }

      if (onClearPreFilledCart) {
        onClearPreFilledCart();
      }
    }
  }, [preFilledCart, treatments]);

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [offlineVerificationMode, setOfflineVerificationMode] = useState<OfflineVerificationMode>('sender');
  const [senderName, setSenderName] = useState('');

  // Image upload compression
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [proofError, setProofError] = useState('');
  const [compressedImageMeta, setCompressedImageMeta] = useState<{
    originalSizeKB: number;
    sizeKB: number;
    base64: string;
  } | null>(null);

  const [isCheckoutSuccessOpen, setIsCheckoutSuccessOpen] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const fallbackCustomer: Customer = {
    id: GUEST_CUSTOMER_ID,
    name: 'Walk-in Customer/Guest',
    phone: '000000000000',
    totalVisits: 0,
    joinDate: '',
    tier: 'Silver'
  };

  const activeCustomer = useMemo(() => {
    if (CHECKOUT_V2_ENABLED) {
      return {
        id: GUEST_CUSTOMER_ID,
        name: 'Tamu/Guest',
        phone: '',
        totalVisits: 0,
        joinDate: '',
        tier: 'Silver' as const
      };
    }

    return customers.find((c) => c.id === selectedCustomerId) || fallbackCustomer;
  }, [CHECKOUT_V2_ENABLED, customers, selectedCustomerId, fallbackCustomer]);
  const customerSelectionError = !CHECKOUT_V2_ENABLED && selectedCustomerId !== GUEST_CUSTOMER_ID &&
    !customers.some(customer => customer.id === selectedCustomerId)
    ? 'Pilih pelanggan yang tersedia atau lanjutkan sebagai tamu.'
    : '';
  const checkoutCustomers = customers.some(customer => customer.id === GUEST_CUSTOMER_ID) ? customers : [fallbackCustomer, ...customers];

  const requiresOfflineVerification = paymentMethod !== 'Cash' && (!isOnline || isCompressing || compressedImageMeta !== null);
  const sender = senderName.trim();
  const senderError = sender ? ([...sender].length > MAX_SENDER_NAME_LENGTH ? `Nama pengirim maksimal ${MAX_SENDER_NAME_LENGTH} karakter.` : '')
    : 'Nama pengirim wajib diisi untuk verifikasi offline.';

  const isOfflineVerificationSatisfied = !requiresOfflineVerification ||
    (offlineVerificationMode === 'sender' ? !senderError : compressedImageMeta !== null);

  const hasPendingClose = useMemo(() => {
    return Array.isArray(offlineQueue) && offlineQueue.some(item => item.type === 'CLOSE_CASH_SHIFT');
  }, [offlineQueue]);

  const activeBarbers = barbers.filter(t => t.is_active);

  // Cart operations
  const addToCart = (treatment: Treatment) => {
    if (!treatment.availableOffline) return;
    setCart((prev) => {
      const existing = prev.find(item => item.treatment?.id === treatment.id);

      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item);
      }

      return [...prev, { treatment, quantity: 1, lineId: crypto.randomUUID(), barber_id: activeBarbers.length === 1 ? activeBarbers[0].id : undefined }];
    });
  };

  const addProduct = (product: RetailProduct) => {
    if (!isOnline || product.stock < 1) return;
    setCheckoutError('');
    setCart(previous => {
      const existing = previous.find(item => item.product?.id === product.id);

      if (!existing) return [...previous, { product, quantity: 1, lineId: crypto.randomUUID() }];
      if (existing.quantity >= product.stock || existing.product.sell_price !== product.sell_price) return previous;

      return previous.map(item => item === existing ? { ...item, quantity: item.quantity + 1 } : item);
    });
  };

  const removeFromCart = (lineId: string) => {
    setCheckoutError('');
    setCart((prev) => {
      const existing = prev.find(item => (item.lineId || cartItemDetails(item).id) === lineId);

      if (existing && existing.quantity > 1) {
        return prev.map((item) =>
          item === existing ? { ...item, quantity: item.quantity - 1 } : item
        );
      }

      return prev.filter((item) => item !== existing);
    });
  };

  // Totals calculations
  const setLineBarber = (lineId: string, barberId: string) => {
    setCart(previous => previous.map(item => item.treatment && (item.lineId || item.treatment.id) === lineId
      ? { treatment: item.treatment, quantity: item.quantity, lineId: item.lineId, barber_id: barberId } : item));
  };

  const splitLine = (lineId: string) => setCart(previous => previous.flatMap(item => item.treatment && (item.lineId || item.treatment.id) === lineId && item.quantity > 1
    ? [{ ...item, quantity: item.quantity - 1 }, { treatment: item.treatment, lineId: crypto.randomUUID(), quantity: 1 }] : [item]));

  const activeDiscount = useMemo(() => {
    if (!activeCustomer.discount_id) return null;

    return discounts.find(d => d.id === activeCustomer.discount_id && d.is_active) || null;
  }, [activeCustomer, discounts]);

  const hasRetailItems = cart.some(item => item.product);
  const retailCartError = hasRetailItems && !isOnline ? 'Sambungkan internet untuk memeriksa stok produk.'
    : cart.some(item => {
      if (!item.product) return false;
      const current = products.find(product => product.id === item.product.id);

      return !current || current.stock < item.quantity || current.sell_price !== item.product.sell_price;
    }) ? 'Stok atau harga produk berubah. Sesuaikan jumlah atau tambahkan ulang produk.' : '';
  const serviceCartError = cart.some(item => item.treatment &&
    !treatments.some(service => service.id === item.treatment.id && service.harga_jual === item.treatment.harga_jual))
    ? 'Layanan atau harga berubah. Tambahkan ulang layanan dari katalog.' : '';
  const totals = calculateTotals(cart.reduce((sum, item) => sum + cartItemDetails(item).price * item.quantity, 0), activeDiscount);
  const { subtotal } = totals;
  const manualCash = validateShiftCashInput(manualDiscount, 'Diskon manual');
  const manualAmount = manualCash.amount ?? 0;
  const manualError = manualCash.error || (!Number.isInteger(manualAmount) ? 'Masukkan diskon dalam rupiah bulat.'
    : manualAmount > totals.grandTotal ? 'Diskon manual melebihi sisa subtotal.' : '');
  const tip = validateShiftCashInput(tipInput, 'Tip kapster');
  const tipAmount = tip.amount ?? 0;
  const tipBarbers = activeBarbers.filter(barber => cart.some(line => line.treatment && line.barber_id === barber.id));
  const tipBarber = tipBarbers.find(barber => barber.id === tipBarberId) || (tipBarbers.length === 1 ? tipBarbers[0] : undefined);
  const tipError = tip.error || (tipAmount > 0 && !tipBarber ? 'Pilih kapster yang menerima tip.' : '');
  const discountAmount = totals.discountAmount + manualAmount;
  const grandTotal = Math.round((subtotal - discountAmount + tipAmount) * 100) / 100;
  const { parts, error: splitError } = parseSplitPayment(split, grandTotal);
  const cashDue = paymentMethod === 'Cash' ? grandTotal : paymentMethod === 'Split' ? parts.Cash ?? null : null;
  const totalsError = grandTotal >= 0 && grandTotal <= MAX_MONEY_AMOUNT && discountAmount >= 0 && discountAmount <= MAX_MONEY_AMOUNT
    ? '' : `Total dan diskon harus antara Rp 0 dan ${rupiah(MAX_MONEY_AMOUNT)}.`;
  const cash = validateShiftCashInput(cashInput, 'Uang diterima');
  const cashReceived = cashInput.trim() === '' ? cashDue : cash.amount;
  const cashInputError = cash.error || (cashReceived !== null && cashDue !== null && cashReceived < cashDue
    ? 'Uang yang diterima harus mencukupi total pembayaran.' : '');
  const isCheckoutDisabled = cart.length === 0 || !activeShift || !hasCashierId || !isAuthReady ||
    !!customerSelectionError || !!totalsError || !!retailCartError ||
    !!serviceCartError ||
    cart.some(item => item.treatment && !activeBarbers.some(t => t.id === item.barber_id)) ||
    !!manualError || !!tipError || (paymentMethod === 'Split' && !!splitError) ||
    (cashDue !== null && !!cashInputError) || billBusy ||
    !isOfflineVerificationSatisfied || hasPendingClose || isCompressing || isCheckingOut;

  const filteredTreatments = useMemo(
    () =>
      treatments.filter(
        (t) =>
          t.nama_layanan.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.kategori.toLowerCase().includes(searchTerm.toLowerCase())
      ),
    [treatments, searchTerm]
  );

  const triggerFileSelect = () => fileInputRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    e.target.value = '';
    if (!file || isCompressing) return;
    setCompressedImageMeta(null);
    setProofError('');
    if (!file.size || (file.type && !file.type.startsWith('image/'))) {
      setProofError('Pilih foto bukti pembayaran dalam format gambar yang dapat dibuka.');

      return;
    }

    setIsCompressing(true);
    try {
      const result = await compressImage(file);

      setCompressedImageMeta({
        originalSizeKB: result.originalSizeKB,
        sizeKB: result.sizeKB,
        base64: result.base64,
      });
    } catch (err) {
      console.error('Compression failed:', err);
      setProofError('Foto bukti pembayaran tidak dapat diproses. Pilih foto lain.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleCheckout = async () => {
    if (isCheckoutDisabled || !cashierId) return false;
    setIsCheckingOut(true);
    setCheckoutError('');
    try {
      await saveCheckout(cashierId);

      return true;
    } catch (error) {
      console.error('Checkout could not be saved:', error);
      if (error && typeof error === 'object' && 'code' in error && error.code === 'PT409') {
        if (hasRetailItems) void refreshProducts();
        setCheckoutError(`${errorMessage(error, 'Katalog berubah.')} Perbarui katalog dan periksa keranjang sebelum mencoba lagi.`);
      } else {
        setCheckoutError(error instanceof Error ? error.message : 'Transaksi belum tersimpan. Coba lagi.');
      }

      return false;
    } finally {
      setIsCheckingOut(false);
    }
  };

  const saveCheckout = async (cashierId: string) => {
    const txId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const sessionId = crypto.randomUUID();

    const cartItems = cart.map(item => {
      const details = cartItemDetails(item);
      const barber = barbers.find(row => row.id === item.barber_id);

      return {
        service_id: item.treatment?.id,
        product_id: item.product?.id,
        nama_layanan: details.name,
        harga_jual: details.price,
        quantity: item.quantity,
        barber_id: item.barber_id,
        barber_name: barber?.nama,
        commission_rate: Number(barber?.commission_rate ?? 0),
      };
    });

    const finalCustomerId = CHECKOUT_V2_ENABLED ? null : selectedCustomerId;
    const finalCustomerName = CHECKOUT_V2_ENABLED ? null : activeCustomer.name;

    const tx: OfflineTransaction = {
      id: txId,
      session_id: sessionId,
      customer_id: finalCustomerId,
      customer_name: walkInName || finalCustomerName,
      customer_phone: null,
      processed_by: cashierId,
      shift_id: activeShift?.id,
      shift_opening: activeShift ?? undefined,
      checkout_version: 1,
      cash_received: cashDue === null ? undefined : (cashReceived ?? undefined),
      walk_in_id: walkInId,
      operator_name: activeShift?.operator_name || undefined,
      appointment_id: activeAppointmentId,
      discount_id: activeDiscount?.id,
      manual_discount_amount: manualAmount,
      tip_amount: tipAmount,
      tip_barber_id: tipAmount > 0 ? tipBarber?.id : undefined,
      tip_barber_name: tipAmount > 0 ? tipBarber?.nama : undefined,
      payment_parts: paymentMethod === 'Split' ? parts : undefined,
      discount_amount: discountAmount,
      payment_method: paymentMethod,
      offline_sender: requiresOfflineVerification && offlineVerificationMode === 'sender' ? sender : undefined,
      offline_media: paymentMethod !== 'Cash' && offlineVerificationMode === 'photo' ? compressedImageMeta?.base64 : undefined,
      status: 'Done',
      total_amount: grandTotal,
      created_at: nowIso,
      cart: cartItems,
      items: cartItems.map(item => ({
        service_id: item.service_id,
        product_id: item.product_id,
        price_at_sale: item.harga_jual,
        quantity: item.quantity,
        barber_id: item.barber_id,
        commission_rate: item.commission_rate,
        service_name: item.service_id ? item.nama_layanan : undefined,
        product_name: item.product_id ? item.nama_layanan : undefined,
        barber_name: item.barber_name,
      }))
    };

    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify({ ...tx, offline_media: undefined }));
    }

    let pending = true;
    const canSend = isOnline && getAuthenticatedSessionToken(await getSessionCredentials());

    if (hasRetailItems && !canSend) throw new Error('Sambungkan internet dan masuk kembali untuk menjual produk.');
    if (canSend) {
      const { supabase } = await import('../lib/supabaseClient');
      let result;

      try {
        result = await completeSale(supabase, tx);
      } catch (err) {
        if (err && typeof err === 'object' && 'status' in err && err.status === 401) window.dispatchEvent(new CustomEvent('pos-server-session-required'));
        console.warn('Online checkout failed, queuing offline:', err);
      }

      if (result?.status === 401) window.dispatchEvent(new CustomEvent('pos-server-session-required'));
      if (result?.error && result.status >= 400 && result.status < 500 && ![401, 408, 429].includes(result.status)) {
        throw result.error;
      }

      pending = !result || Boolean(result.error);
    }

    if (pending) {
      await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
      onRefreshQueues();
    }

    sessionStorage.removeItem(cartBackupKey);
    const savedReceipt: ReceiptData = {
      id: tx.id, created_at: tx.created_at, total_amount: tx.total_amount, discount_amount: tx.discount_amount,
      payment_method: tx.payment_method, payment_parts: tx.payment_parts, manual_discount_amount: tx.manual_discount_amount,
      tip_amount: tx.tip_amount, tip_barber_id: tx.tip_barber_id, tip_barber_name: tx.tip_barber_name, cash_received: tx.cash_received, customer_name: tx.customer_name,
      customer_phone: tx.customer_phone, operator_name: tx.operator_name, status: 'Done', pending, items: tx.items,
    };

    try {
      const db = await openSecureDB();

      await db.put('LOCAL_TRANSACTION_CACHE', { ...savedReceipt, shift_id: tx.shift_id, walk_in_id: tx.walk_in_id });
      db.close();
    } catch (error) {
      console.warn('Checkout was saved but its local receipt cache is unavailable:', error);
    }

    setReceipt(savedReceipt);
    if (!pending) window.dispatchEvent(new CustomEvent('global-sync-complete'));
    onAddTransaction(grandTotal - tipAmount, customers, activeAppointmentId);
    setLastTransactionId(tx.id);
    if (CHECKOUT_V2_ENABLED) {
      setCaptureName('');
      setCaptureWA('');
      setCaptureError('');
      setIsCustomerCaptureOpen(true);
    } else {
      setIsCheckoutSuccessOpen(true);
    }
  };

  const handleSkipCapture = () => {
    setIsCustomerCaptureOpen(false);
    setIsCheckoutSuccessOpen(true);
  };

  const handleSaveCapture = async () => {
    setCaptureError('');
    if (captureNameError || capturePhoneError) return;
    const waVal = capturePhoneValue;

    if (!captureNameValue && !waVal) {
      handleSkipCapture();

      return;
    }

    try {
      let finalCustId: string | null = null;
      let finalCustName: string = '';
      let finalCustPhone: string | null = null;

      if (waVal) {
        const matched = customers.find((c) => c.phone.replace(/\D/g, '') === waVal);

        if (matched) {
          finalCustId = matched.id;
          finalCustName = matched.name;
          finalCustPhone = matched.phone;
        }
      }

      if (!finalCustId) {
        finalCustId = crypto.randomUUID();
        finalCustPhone = waVal || null;
        finalCustName = captureNameValue || 'WhatsApp Customer';
        const isPartial = !waVal;

        const newCustomer: Customer = {
          id: finalCustId,
          name: finalCustName,
          phone: finalCustPhone || '',
          totalVisits: 1,
          totalOmset: grandTotal - tipAmount,
          tier: 'Silver' as const,
          customer_type: isPartial ? 'PARTIAL' : 'STANDARD'
        };

        const db = await openSecureDB();
        const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');

        await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(newCustomer);
        await cacheTx.done;

        await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: newCustomer });
        window.dispatchEvent(new CustomEvent('customer-created'));
      }

      if (lastTransactionId) {
        await safeAddToQueue({ type: 'ATTACH_TRANSACTION_CUSTOMER', payload: {
          id: lastTransactionId, customer_id: finalCustId, customer_name: finalCustName, customer_phone: finalCustPhone,
        } });

        if (typeof sessionStorage !== 'undefined') {
          const debugTxStr = sessionStorage.getItem('fsrms_last_tx_debug');

          if (debugTxStr) {
            const debugTx = JSON.parse(debugTxStr);

            if (debugTx.id === lastTransactionId) {
              debugTx.customer_id = finalCustId;
              debugTx.customer_name = finalCustName;
              debugTx.customer_phone = finalCustPhone;
              sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify(debugTx));
            }
          }
        }
      }

      setReceipt(previous => previous ? { ...previous, customer_name: finalCustName, customer_phone: finalCustPhone } : previous);
      setIsCustomerCaptureOpen(false);
      setIsCheckoutSuccessOpen(true);

      if (isOnline) {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } catch (err) {
      setCaptureError(errorMessage(err, 'Terjadi kesalahan saat menyimpan data pelanggan.'));
    }
  };

  const resetCart = () => {
    setCart([]);
    setSelectedCustomerId(GUEST_CUSTOMER_ID);
    setActiveAppointmentId(undefined);
    setWalkInId(undefined);
    setWalkInName(undefined);
    setManualDiscount('');
    setTipInput('');
    setTipBarberId('');
    setCashInput('');
    setSplit(emptySplit);
    setPaymentMethod('Cash');
    setOfflineVerificationMode('sender');
    setSenderName('');
    setCompressedImageMeta(null);
    setProofError('');
    setCheckoutError('');
  };

  const handleCloseReceipt = () => {
    setIsCheckoutSuccessOpen(false);
    setLastTransactionId(null);
    setReceipt(null);
    resetCart();
  };

  const holdOrder = async () => {
    if (!cashierId || !cart.length || billBusy || isCheckingOut || isCompressing || receipt) return;
    setBillBusy(true);
    setBillError('');
    try {
      const bill: OpenBill = { ...currentDraft, id: billPrefix + crypto.randomUUID(), savedAt: new Date().toISOString() };
      const db = await getStorageAdapter();

      await db.put('SYNC_ENGINE_STATE', bill);
      setOpenBills(previous => [bill, ...previous]);
      resetCart();
      setIsMobileCartOpen(false);
    } catch {
      setBillError('Pesanan belum tersimpan. Keranjang masih tersedia.');
    } finally {
      setBillBusy(false);
    }
  };

  const resumeOrder = async (bill: OpenBill) => {
    if (cart.length || billBusy) return;
    setBillBusy(true);
    setBillError('');
    try {
      const db = await getStorageAdapter();
      const transaction = db.transaction('SYNC_ENGINE_STATE', 'readwrite');
      const store = transaction.objectStore('SYNC_ENGINE_STATE');

      if (!await store.get(bill.id)) throw new Error('Pesanan sudah dibuka di tab lain.');
      const refreshed = bill.cart.map((line): CartItem => {
        if (line.treatment) return { quantity: line.quantity, lineId: line.lineId, barber_id: line.barber_id,
          treatment: treatments.find(row => row.id === line.treatment.id) ?? line.treatment };

        return { quantity: line.quantity, lineId: line.lineId, product: products.find(row => row.id === line.product.id) ?? line.product };
      });

      sessionStorage.setItem(cartBackupKey, JSON.stringify({ ...bill, cart: refreshed }));
      await store.delete(bill.id);
      await transaction.done;
      setOpenBills(previous => previous.filter(row => row.id !== bill.id));
      setCart(refreshed);
      setSelectedCustomerId(bill.selectedCustomerId);
      setActiveAppointmentId(bill.activeAppointmentId);
      setWalkInId(bill.walkInId);
      setWalkInName(bill.walkInName);
      setManualDiscount(bill.manualDiscount);
      setTipInput(bill.tipInput);
      setTipBarberId(bill.tipBarberId);
      if (isMobile) setIsMobileCartOpen(true);
    } catch (error) {
      setBillError(error instanceof Error ? error.message : 'Pesanan belum bisa dibuka.');
    } finally {
      setBillBusy(false);
    }
  };

  const moneyField = (label: string, value: string, onChange: (next: string) => void) => (
    <label className="block min-w-0 text-xs" key={label}>
      {label}
      <input value={value} onChange={event => onChange(event.target.value)} inputMode="decimal"
        placeholder="0" maxLength={14} className="block w-full min-h-12 rounded-lg border border-border bg-surface-input px-3" />
    </label>
  );
  const checkoutAdjustments = cart.length > 0 && (
    <details open={manualError || tipError ? true : undefined} className="space-y-2">
      <summary className="cursor-pointer text-primary">Diskon manual dan tip</summary>
      {moneyField('Diskon manual (Rp)', manualDiscount, setManualDiscount)}
      {manualError && <p role="alert" className="text-danger">{manualError}</p>}
      {tipBarbers.length > 0 && moneyField('Tip kapster (Rp)', tipInput, setTipInput)}
      {tipAmount > 0 && tipBarbers.length > 1 && (
        <label className="block text-xs">
          Penerima tip
          <select value={tipBarberId} onChange={event => setTipBarberId(event.target.value)}
            className="block w-full min-h-12 rounded-lg border border-border bg-surface-input px-3">
            <option value="">Pilih kapster</option>
            {tipBarbers.map(barber => <option key={barber.id} value={barber.id}>{barber.nama}</option>)}
          </select>
        </label>
      )}
      {tipError && <p role="alert" className="text-danger">{tipError}</p>}
      {tipAmount > 0 && tipBarbers.length === 0 && <button type="button" className="btn-secondary" onClick={() => setTipInput('')}>Hapus tip</button>}
    </details>
  );
  const splitInputs = paymentMethod === 'Split' && (
    <div className="space-y-2 px-4 pb-3">
      {singlePaymentMethods.map(method => moneyField(paymentLabels[method], split[method], value => setSplit(previous => ({ ...previous, [method]: value }))))}
      {splitError && <p role="status" className="text-xs text-danger">{splitError}</p>}
    </div>
  );
  const openBillAction = cart.length > 0 && (
    <div className="px-4 py-2">
      <button type="button" onClick={holdOrder} disabled={billBusy || isCheckingOut || isCompressing || !!receipt}
        className="btn-secondary w-full disabled:opacity-50">Simpan Pesanan Terbuka</button>
    </div>
  );

  // Loading state
  if (isShiftLoading) {
    return (
      <div className="flex-1 flex items-center justify-center h-full bg-background">
        <div className="flex flex-col items-center gap-3 text-primary-muted">
          <RefreshCw className="w-7 h-7 animate-spin text-secondary" />
          <p className="text-xs font-bold text-primary">Memuat sesi shift...</p>
        </div>
      </div>
    );
  }

  // Shift Gatekeeper
  if (!activeShift) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-2 sm:p-6 min-h-full max-w-7xl mx-auto w-full font-sans bg-background">
        <div className="max-w-md w-full bg-surface p-4 sm:p-8 rounded-3xl shadow-premium-lg border border-border text-center space-y-6">
          <div className="w-16 h-16 bg-secondary rounded-2xl flex items-center justify-center mx-auto text-on-solid mb-2 shadow-premium-brand">
            <Banknote className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-primary">Buka Shift Kasir</h2>
            <p className="text-xs text-muted font-medium leading-relaxed mt-2">
              Deklarasikan identitas kasir bertugas dan saldo kas awal laci sebelum melayani transaksi penjualan.
            </p>
          </div>

          {/* Cashier Name Input */}
          <div className="space-y-2 text-left">
            <label htmlFor="operator-name-input" className="text-[10px] font-bold uppercase tracking-wider text-neutral-strong">
              Nama Lengkap Kasir/Operator <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              id="operator-name-input"
              required
              aria-invalid={operatorNameError}
              aria-describedby={operatorNameError ? 'operator-name-error' : undefined}
              value={operatorNameInput}
              onChange={(e) => setOperatorNameInput(e.target.value)}
              placeholder="Masukkan nama operator..."
              className={`w-full bg-surface-hover border rounded-xl py-3.5 px-4 text-xs font-semibold text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/12 transition-all ${
                operatorNameError
                  ? 'border-danger'
                  : 'border-border'
              }`}
            />
            {operatorNameError && (
              <p id="operator-name-error" className="text-[10px] text-danger font-semibold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> Nama operator harus berisi 3–{NAME_MAX_LENGTH} karakter.
              </p>
            )}
          </div>

          {/* Saldo Awal Kas Input */}
          <div className="space-y-2 text-left">
            <label htmlFor="starting-cash-input" className="text-[10px] font-bold uppercase tracking-wider text-neutral-strong">Saldo Awal Kas Laci</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-secondary">Rp</span>
              <input
                type="text"
                inputMode="decimal"
                id="starting-cash-input"
                required
                aria-invalid={!!startingCashError}
                aria-describedby={startingCashError ? 'starting-cash-error' : undefined}
                value={startingCashInput}
                onChange={(e) => setStartingCashInput(e.target.value)}
                placeholder="0"
                className="w-full bg-surface-hover border border-border rounded-xl py-3.5 pl-10 pr-4 text-xs font-mono text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/12 transition-all"
              />
            </div>
            {startingCashError && <p id="starting-cash-error" className="text-xs font-semibold text-danger">{startingCashError}</p>}
          </div>

          <button
            onClick={handleOpenShift}
            disabled={!isOpenShiftReady}
            id="open-shift-btn"
            className="w-full bg-secondary text-on-solid font-bold uppercase tracking-wider text-xs py-3.5 rounded-full hover:bg-primary shadow-premium-brand hover:shadow-premium-brand-hover hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-y-0 cursor-pointer"
          >
            Buka Shift &amp; Jualan
          </button>

          {shiftError && <p role="alert" className="text-xs font-semibold text-danger">{shiftError}</p>}

          {(!isOperatorNameValid || !startingCashInput.trim()) && (
            <p className="text-[9px] text-danger font-bold uppercase tracking-wider -mt-3">
              {!isOperatorNameValid ? 'Lengkapi nama operator kasir.' : 'Saldo laci wajib dideklarasikan.'}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex-1 min-w-0 flex ${isMobile ? 'flex-col' : 'flex-row'} gap-4 xl:gap-6 max-w-7xl mx-auto w-full bg-background font-sans relative`} id="pos-terminal-view">
      
      {/* Hidden File Upload Capturer */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* LEFT COLUMN: Product / Service Catalog */}
      <div className="flex-1 min-w-0">
        {(openBills.length > 0 || billError) && (
          <details className="card-premium mb-3 p-3" open={billError ? true : undefined}>
            <summary className="cursor-pointer font-semibold text-primary">Pesanan Terbuka ({openBills.length})</summary>
            {billError && <p role="alert" className="text-danger">{billError}</p>}
            {cart.length > 0 && <p className="text-xs text-muted">Selesaikan atau simpan keranjang saat ini untuk membuka pesanan lain.</p>}
            {openBills.map(bill => (
              <div key={bill.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm">
                <span>{bill.walkInName || customers.find(customer => customer.id === bill.selectedCustomerId)?.name || 'Tamu'}
                  {' · '}{bill.cart.reduce((sum, line) => sum + line.quantity, 0)} item
                  {' · '}{new Date(bill.savedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</span>
                <button type="button" className="btn-secondary disabled:opacity-50"
                  disabled={billBusy || cart.length > 0} onClick={() => resumeOrder(bill)}>Lanjutkan</button>
              </div>
            ))}
          </details>
        )}
        <ProductCatalog
          filteredTreatments={filteredTreatments}
          filteredProducts={products.filter(product => matchesProduct(product, searchTerm))}
          productsLoading={productsLoading}
          productsError={productsError}
          isOnline={isOnline}
          addProduct={addProduct}
          refreshProducts={refreshProducts}
          cart={cart}
          addToCart={addToCart}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onCashExpense={() => { setExpenseSaved(false); setExpenseOpen(true); }}
          onOpenCloseShift={() => setIsCloseShiftModalOpen(true)}
        />
      </div>

      {/* RIGHT COLUMN: Cart Panel (Statis di desktop, Bottom Sheet di mobile) */}
      {!isMobile ? (
        <div className="w-[320px] xl:w-[360px] 2xl:w-[420px] max-w-full shrink-0 self-start sticky top-0 max-h-[calc(100dvh-8rem)] overflow-y-auto">
          <CartPanel
            cart={cart}
            removeFromCart={removeFromCart}
            barbers={activeBarbers}
            setLineBarber={setLineBarber}
            splitLine={splitLine}
            cashInput={cashInput}
            cashDue={cashDue}
            checkoutAdjustments={checkoutAdjustments}
            splitInputs={splitInputs}
            openBillAction={openBillAction}
            tipAmount={tipAmount}
            setCashInput={setCashInput}
            cashReceived={cashReceived}
            cashInputError={cashInputError}
            subtotal={subtotal}
            discountAmount={discountAmount}
            activeDiscount={activeDiscount}
            grandTotal={grandTotal}
            activeCustomer={activeCustomer}
            selectedCustomerId={selectedCustomerId}
            setSelectedCustomerId={setSelectedCustomerId}
            customers={checkoutCustomers}
            customerSelectionError={customerSelectionError}
            CHECKOUT_V2_ENABLED={CHECKOUT_V2_ENABLED}
            isCheckoutDisabled={isCheckoutDisabled}
            checkoutError={retailCartError || serviceCartError || checkoutError || totalsError}
            hasPendingClose={hasPendingClose}
            requiresOfflineVerification={requiresOfflineVerification}
            offlineVerificationMode={offlineVerificationMode}
            setOfflineVerificationMode={setOfflineVerificationMode}
            senderName={senderName}
            setSenderName={setSenderName}
            senderError={senderError}
            compressedImageMeta={compressedImageMeta}
            isCompressing={isCompressing}
            proofError={proofError}
            triggerFileSelect={triggerFileSelect}
            handleCheckout={handleCheckout}
            paymentMethod={paymentMethod}
            setPaymentMethod={setPaymentMethod}
            isOnline={isOnline}
          />
        </div>
      ) : (
        isMobileCartOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end bg-inverse-surface/40 backdrop-blur-xs animate-fade-in">
            <div className="absolute inset-0" onClick={() => setIsMobileCartOpen(false)} />
            <div className="relative bg-surface rounded-t-3xl shadow-overlay flex flex-col max-h-[90dvh] z-50">
              <div className="px-6 py-4 border-b border-border flex justify-between items-center shrink-0 bg-surface-hover rounded-t-3xl">
                <div>
                  <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">Keranjang Belanja</h3>
                  <span className="text-[10px] text-muted-light">Total: {cart.reduce((sum, item) => sum + item.quantity, 0)} item</span>
                </div>
                <button 
                  onClick={() => setIsMobileCartOpen(false)} 
                  className="text-muted-light hover:text-on-surface font-bold p-1 bg-surface border border-border rounded-full w-8 h-8 flex items-center justify-center shadow-premium-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto p-2 sm:p-4">
                <CartPanel
                  cart={cart}
                  removeFromCart={removeFromCart}
                  barbers={activeBarbers}
                  setLineBarber={setLineBarber}
                  splitLine={splitLine}
                  cashInput={cashInput}
                  cashDue={cashDue}
                  checkoutAdjustments={checkoutAdjustments}
                  splitInputs={splitInputs}
                  openBillAction={openBillAction}
                  tipAmount={tipAmount}
                  setCashInput={setCashInput}
                  cashReceived={cashReceived}
                  cashInputError={cashInputError}
                  subtotal={subtotal}
                  discountAmount={discountAmount}
                  activeDiscount={activeDiscount}
                  grandTotal={grandTotal}
                  activeCustomer={activeCustomer}
                  selectedCustomerId={selectedCustomerId}
                  setSelectedCustomerId={setSelectedCustomerId}
                  customers={checkoutCustomers}
                  customerSelectionError={customerSelectionError}
                  CHECKOUT_V2_ENABLED={CHECKOUT_V2_ENABLED}
                  isCheckoutDisabled={isCheckoutDisabled}
                  checkoutError={retailCartError || serviceCartError || checkoutError || totalsError}
                  hasPendingClose={hasPendingClose}
                  requiresOfflineVerification={requiresOfflineVerification}
                  offlineVerificationMode={offlineVerificationMode}
                  setOfflineVerificationMode={setOfflineVerificationMode}
                  senderName={senderName}
                  setSenderName={setSenderName}
                  senderError={senderError}
                  compressedImageMeta={compressedImageMeta}
                  isCompressing={isCompressing}
                  proofError={proofError}
                  triggerFileSelect={triggerFileSelect}
                  handleCheckout={async () => {
                    if (await handleCheckout()) setIsMobileCartOpen(false);
                  }}
                  paymentMethod={paymentMethod}
                  setPaymentMethod={setPaymentMethod}
                  isOnline={isOnline}
                />
              </div>
            </div>
          </div>
        )
      )}

      {/* Floating Action Button (FAB) Keranjang di Mobile */}
      {isMobile && cart.length > 0 && !isMobileCartOpen && (
        <button 
          onClick={() => setIsMobileCartOpen(true)}
          className="fixed bottom-20 right-3 max-w-[calc(100%-1.5rem)] z-40 bg-linear-to-r from-secondary to-primary text-on-solid font-extrabold py-3.5 px-3 sm:px-6 rounded-full flex items-center gap-2 shadow-overlay hover:scale-105 active:scale-95 transition-all text-xs uppercase tracking-wider cursor-pointer"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-surface opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-surface"></span>
          </span>
          <span>Tinjau Keranjang ({cart.reduce((sum, item) => sum + item.quantity, 0)})</span>
          <span className="font-mono bg-surface/20 px-2 py-0.5 rounded-md">{rupiah(grandTotal)}</span>
        </button>
      )}

      {/* Receipt success & thermal printer preview Modal */}
      {isCheckoutSuccessOpen && receipt && (
        <ReceiptModal receipt={receipt} isOnline={isOnline} onClose={handleCloseReceipt} />
      )}

      {/* Customer Post-Checkout Capture link (V2) */}
      <CustomerSelector
        isOpen={isCustomerCaptureOpen}
        captureName={captureName}
        setCaptureName={setCaptureName}
        captureWA={captureWA}
        setCaptureWA={setCaptureWA}
        captureError={captureError}
        captureNameError={captureNameError}
        capturePhoneError={capturePhoneError}
        handleSkipCapture={handleSkipCapture}
        handleSaveCapture={handleSaveCapture}
      />

      {expenseSaved && <p role="status" className="fixed bottom-20 left-3 z-30 card-premium p-3 text-sm font-semibold text-success">Kas keluar tersimpan.</p>}
      {expenseOpen && <CashExpenseModal shift={activeShift} isOnline={isOnline} onClose={() => setExpenseOpen(false)}
        onSaved={() => { setExpenseOpen(false); setExpenseSaved(true); }} />}
      {isCloseShiftModalOpen && (
        <CloseShiftModal
          amount={actualCashInput}
          onAmountChange={setActualCashInput}
          amountError={actualCashError}
          submitError={shiftError}
          canConfirm={isCloseShiftReady}
          onConfirm={handleCloseShift}
          onCancel={() => setIsCloseShiftModalOpen(false)}
        />
      )}
    </div>
  );
}
