import React, { useState, useEffect, useMemo, useRef } from 'react';
import { RefreshCw, Banknote, AlertCircle, Sparkles } from 'lucide-react';
import { Treatment, CartItem, Customer, Discount, CashShift, OfflineTransaction } from '../types';
import { safeAddToQueue, saveActiveShift, loadActiveShift, clearActiveShift, getStorageAdapter, openSecureDB, updateQueuedTransactionCustomer } from '../utils/storageEngine';
import { persistCashShiftOpening, persistCashShiftClosing } from '../utils/cashShiftSync';
import { compressImage } from '../lib/imageCompressor';
import { getFlag } from '../utils/featureFlags';

// Import newly refactored subcomponents
import ProductCatalog from './pos/ProductCatalog';
import CartPanel from './pos/CartPanel';
import CustomerSelector from './pos/CustomerSelector';
import ReceiptModal from './pos/ReceiptModal';

type PaymentMethod = 'Cash' | 'QRIS' | 'Bank Transfer';
type OfflineVerificationMode = 'sender' | 'photo';

interface POSTerminalViewProps {
  treatments: Treatment[];
  onAddTransaction: (amount: number, updatedCustomersList: Customer[], appointmentId?: string) => void;
  customers: Customer[];
  isOnline: boolean;
  onRefreshQueues: () => void;
  preFilledCart?: {
    customerId: string;
    treatmentId: string;
    appointmentId: string;
  } | null;
  onClearPreFilledCart?: () => void;
  discounts: Discount[];
  currentUser?: {
    id: string;
    email: string;
    nama_lengkap: string;
  };
  isAuthReady: boolean;
  offlineQueue?: any[];
  isMobile?: boolean;
}

const MEANINGLESS_INPUTS = ['', '.', '-', 'test', 'xxx', 'asdf', '0', '00', 'n/a'];
function sanitizeCustomerInput(val: string): string | null {
  const trimmed = val.trim().toLowerCase();
  if (MEANINGLESS_INPUTS.includes(trimmed)) return null;
  if (trimmed.length < 2) return null;
  return val.trim();
}

export default function POSTerminalView({
  treatments,
  onAddTransaction,
  customers,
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
  const cleanCashierId = (currentUser?.id && currentUser.id !== 'undefined' && currentUser.id !== 'null' && currentUser.id.trim() !== '')
    ? currentUser.id
    : 'd0000000-0000-0000-0000-000000000001';

  const CHECKOUT_V2_ENABLED = getFlag('CHECKOUT_V2_ENABLED');
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [checkoutCustomerMode, setCheckoutCustomerMode] = useState<'fast' | 'customer'>('fast');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [customerPhoneInput, setCustomerPhoneInput] = useState('');

  // Checkout V2 Post-Checkout Capture Modal state
  const [isCustomerCaptureOpen, setIsCustomerCaptureOpen] = useState(false);
  const [captureName, setCaptureName] = useState('');
  const [captureWA, setCaptureWA] = useState('');
  const [captureError, setCaptureError] = useState('');
  const [capturedCustomerName, setCapturedCustomerName] = useState('Walk-in Guest');

  // --- Catalog & Cart ---
  const [searchTerm, setSearchTerm] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const backup = sessionStorage.getItem('fsrms_emergency_cart_backup');
      if (backup) {
        const parsed = JSON.parse(backup);
        if (parsed.cart && parsed.cart.length > 0) return parsed.cart;
      }
    } catch (e) { }
    return [];
  });

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => {
    try {
      const backup = sessionStorage.getItem('fsrms_emergency_cart_backup');
      if (backup) {
        const parsed = JSON.parse(backup);
        if (parsed.selectedCustomerId) {
          sessionStorage.removeItem('fsrms_emergency_cart_backup');
          return parsed.selectedCustomerId;
        }
      }
    } catch (e) { }
    return '00000000-0000-0000-0000-000000000000';
  });

  useEffect(() => {
    if (cart.length > 0) {
      sessionStorage.setItem('fsrms_emergency_cart_backup', JSON.stringify({
        cart,
        selectedCustomerId
      }));
    } else {
      sessionStorage.removeItem('fsrms_emergency_cart_backup');
    }
  }, [cart, selectedCustomerId]);

  const [activeAppointmentId, setActiveAppointmentId] = useState<string | undefined>(undefined);

  // Void Flow States
  const [lastTransactionId, setLastTransactionId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [isVoiding, setIsVoiding] = useState(false);
  const [showVoidInput, setShowVoidInput] = useState(false);

  // --- Shift / Cash Harian ---
  const [activeShift, setActiveShift] = useState<CashShift | null>(null);
  const [isShiftLoading, setIsShiftLoading] = useState(true);
  const [isShiftSaving, setIsShiftSaving] = useState(false);
  const [shiftError, setShiftError] = useState<string | null>(null);
  const shiftRevision = useRef(0);

  const [startingCashInput, setStartingCashInput] = useState('');
  const [operatorNameInput, setOperatorNameInput] = useState('');
  const [actualCashInput, setActualCashInput] = useState('');
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);

  // Restore activeShift from IndexedDB
  useEffect(() => {
    const restoreShiftFromIDB = async () => {
      try {
        const restored = await loadActiveShift();
        if (restored) {
          setActiveShift(restored as CashShift);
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
        db.getAll('OFFLINE_MUTATION_QUEUE'),
        db.getAll('QUARANTINED_MUTATIONS')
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

  const isOperatorNameValid = operatorNameInput.trim().length >= 3;
  const isOpenShiftReady = startingCashInput !== '' && Number.isFinite(Number(startingCashInput)) &&
    Number(startingCashInput) >= 0 && isOperatorNameValid && !!isAuthReady && !isShiftSaving;

  const handleOpenShift = async () => {
    if (!isOpenShiftReady) return;
    const startingCash = Number(startingCashInput);
    const payload = {
      id: crypto.randomUUID(),
      cashier_id: cleanCashierId,
      operator_name: operatorNameInput.trim(),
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
    if (!activeShift?.id || actualCashInput === '' || !isAuthReady || isShiftSaving) return;
    const actualCash = Number(actualCashInput);
    if (!Number.isFinite(actualCash) || actualCash < 0) return;
    const expectedCash = Number(activeShift.expected_cash);
    const payload = {
      id: activeShift.id,
      end_time: new Date().toISOString(),
      actual_cash: actualCash,
      expected_cash: Number.isFinite(expectedCash) ? expectedCash : 0,
      status: 'Closed',
    };

    setIsShiftSaving(true);
    shiftRevision.current++;
    setShiftError(null);
    try {
      let saved = false;
      if (isOnline) {
        try {
          const db = await getStorageAdapter();
          const pending = await db.getAll('OFFLINE_MUTATION_QUEUE');
          // Complete pending openings and transactions before closing a shift.
          if (!pending.some(item => ['CREATE_CASH_SHIFT', 'CREATE_TRANSACTION', 'UPDATE_TRANSACTION'].includes(item.type))) {
            const { supabase } = await import('../lib/supabaseClient');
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
        setCart([{ treatment, quantity: 1 }]);
        setSelectedCustomerId(preFilledCart.customerId);
        setActiveAppointmentId(preFilledCart.appointmentId);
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
    id: '00000000-0000-0000-0000-000000000000',
    name: 'Walk-in Customer/Guest',
    phone: '000000000000',
    totalVisits: 0,
    joinDate: '',
    tier: 'Silver'
  };

  const activeCustomer = useMemo(() => {
    if (CHECKOUT_V2_ENABLED) {
      if (checkoutCustomerMode === 'fast') {
        return {
          id: '00000000-0000-0000-0000-000000000000',
          name: 'Tamu/Guest',
          phone: '',
          totalVisits: 0,
          joinDate: '',
          tier: 'Silver' as const
        };
      } else {
        const sanitizedPhone = sanitizeCustomerInput(customerPhoneInput);
        const matched = sanitizedPhone ? customers.find((c) => c.phone === sanitizedPhone) : null;
        if (matched) return matched;

        const sanitizedName = sanitizeCustomerInput(customerNameInput);
        return {
          id: '00000000-0000-0000-0000-000000000000',
          name: sanitizedName || 'Tamu/Guest',
          phone: sanitizedPhone || '',
          totalVisits: 0,
          joinDate: '',
          tier: 'Silver' as const
        };
      }
    }
    return customers.find((c) => c.id === selectedCustomerId) || customers[0] || fallbackCustomer;
  }, [CHECKOUT_V2_ENABLED, checkoutCustomerMode, customerPhoneInput, customerNameInput, customers, selectedCustomerId, fallbackCustomer]);

  const requiresOfflineVerification = paymentMethod !== 'Cash' && (!isOnline || isCompressing || compressedImageMeta !== null);

  const isOfflineVerificationSatisfied = useMemo(() => {
    if (!requiresOfflineVerification) return true;
    if (offlineVerificationMode === 'sender') return senderName.trim().length > 0;
    if (offlineVerificationMode === 'photo') return compressedImageMeta !== null;
    return false;
  }, [requiresOfflineVerification, offlineVerificationMode, senderName, compressedImageMeta]);

  const hasPendingClose = useMemo(() => {
    return Array.isArray(offlineQueue) && offlineQueue.some(item => item.type === 'CLOSE_CASH_SHIFT');
  }, [offlineQueue]);

  const isCheckoutDisabled = cart.length === 0 || !isOfflineVerificationSatisfied || hasPendingClose || isCompressing || isCheckingOut;

  // Cart operations
  const addToCart = (treatment: Treatment) => {
    if (!treatment.availableOffline) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.treatment.id === treatment.id);
      if (existing) {
        return prev.map((item) =>
          item.treatment.id === treatment.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { treatment, quantity: 1 }];
    });
  };

  const removeFromCart = (treatmentId: string) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.treatment.id === treatmentId);
      if (existing && existing.quantity > 1) {
        return prev.map((item) =>
          item.treatment.id === treatmentId ? { ...item, quantity: item.quantity - 1 } : item
        );
      }
      return prev.filter((item) => item.treatment.id !== treatmentId);
    });
  };

  // Totals calculations
  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.treatment.harga_jual * item.quantity, 0),
    [cart]
  );

  const activeDiscount = useMemo(() => {
    if (!activeCustomer.discount_id) return null;
    return discounts.find(d => d.id === activeCustomer.discount_id) || null;
  }, [activeCustomer, discounts]);

  const discountAmount = useMemo(() => {
    if (!activeDiscount) return 0;
    const rawDiscount = activeDiscount.tipe === 'percentage'
      ? (subtotal * activeDiscount.nilai) / 100
      : activeDiscount.nilai;
    return Math.round(rawDiscount);
  }, [subtotal, activeDiscount]);

  const grandTotal = useMemo(() => {
    const rawGrandTotal = subtotal - discountAmount;
    return Math.max(0, Math.round(rawGrandTotal));
  }, [subtotal, discountAmount]);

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
    if (isCheckoutDisabled) return false;
    setIsCheckingOut(true);
    setCheckoutError('');
    try {
      await saveCheckout();
      return true;
    } catch (error) {
      console.error('Checkout could not be saved:', error);
      setCheckoutError('Transaksi belum tersimpan. Coba lagi.');
      return false;
    } finally {
      setIsCheckingOut(false);
    }
  };

  const saveCheckout = async () => {
    const txId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const sessionId = crypto.randomUUID();

    const cartItems = cart.map((item) => ({
      service_id: item.treatment.id,
      nama_layanan: item.treatment.nama_layanan,
      harga_jual: item.treatment.harga_jual,
      quantity: item.quantity,
    }));

    const finalCustomerId = CHECKOUT_V2_ENABLED ? null : selectedCustomerId;
    const finalCustomerName = CHECKOUT_V2_ENABLED ? null : activeCustomer.name;
    const finalCustomerPhone = CHECKOUT_V2_ENABLED ? null : null;

    const tx: OfflineTransaction = {
      id: txId,
      session_id: sessionId,
      customer_id: finalCustomerId,
      customer_name: finalCustomerName,
      customer_phone: finalCustomerPhone,
      processed_by: cleanCashierId,
      shift_id: activeShift?.id,
      shift_opening: activeShift ?? undefined,
      operator_name: activeShift?.operator_name || undefined,
      appointment_id: activeAppointmentId,
      discount_id: activeCustomer.discount_id || undefined,
      discount_amount: discountAmount,
      payment_method: paymentMethod,
      offline_sender: requiresOfflineVerification && offlineVerificationMode === 'sender' ? senderName.trim() : undefined,
      offline_media: paymentMethod !== 'Cash' && offlineVerificationMode === 'photo' ? compressedImageMeta?.base64 : undefined,
      status: 'Done',
      total_amount: grandTotal,
      created_at: nowIso,
      cart: cartItems,
      items: cartItems.map(item => ({
        service_id: item.service_id,
        price_at_sale: item.harga_jual,
        quantity: item.quantity
      }))
    };

    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify({ ...tx, offline_media: undefined }));
    }

    let updatedCusts = [...customers];

    if (isOnline && !tx.offline_media) {
      try {
        const { supabase } = await import('../lib/supabaseClient');
        const { error: txErr } = await supabase.from('transactions').insert({
          id: tx.id,
          session_id: tx.session_id,
          customer_id: tx.customer_id,
          customer_name: tx.customer_name,
          customer_phone: tx.customer_phone,
          processed_by: tx.processed_by,
          shift_id: tx.shift_id || null,
          appointment_id: tx.appointment_id || null,
          discount_id: tx.discount_id || null,
          discount_amount: tx.discount_amount,
          payment_method: tx.payment_method,
          offline_sender: tx.offline_sender || null,
          offline_media: null,
          status: 'Draft',
          total_amount: tx.total_amount,
          created_at: tx.created_at
        });

        if (txErr) throw txErr;

        const itemsToInsert = tx.items.map(item => ({
          transaction_id: tx.id,
          service_id: item.service_id,
          price_at_sale: item.price_at_sale,
          quantity: item.quantity
        }));

        const { error: itemsErr } = await supabase.from('transaction_items').insert(itemsToInsert);
        if (itemsErr) throw itemsErr;

        const { error: statusErr } = await supabase
          .from('transactions')
          .update({ status: 'Done' })
          .eq('id', tx.id);
        if (statusErr) throw statusErr;

        if (tx.appointment_id) {
          const payload = { status: 'Done' };
          await supabase.from('appointments').update(payload).eq('id', tx.appointment_id);
        }

        if (finalCustomerId) {
          updatedCusts = updatedCusts.map((c) => {
            if (c.id === finalCustomerId) {
              const visits = c.totalVisits + 1;
              const currentOmset = (c.totalOmset || 0) + grandTotal;
              let nextTier: 'Silver' | 'Gold' | 'Platinum' = 'Silver';
              if (currentOmset >= 5000000 && visits >= 25) nextTier = 'Platinum';
              else if (currentOmset >= 2000000 && visits >= 10) nextTier = 'Gold';
              else nextTier = 'Silver';
              return { ...c, totalVisits: visits, totalOmset: currentOmset, tier: nextTier };
            }
            return c;
          });
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('global-sync-complete'));
        }

      } catch (err) {
        console.error('Online checkout failed, queuing offline:', err);
        await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
        onRefreshQueues();
      }
    } else {
      await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
      onRefreshQueues();
    }

    onAddTransaction(grandTotal, updatedCusts, activeAppointmentId);
    setLastTransactionId(tx.id);
    if (CHECKOUT_V2_ENABLED) {
      setCapturedCustomerName('Walk-in Guest');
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
    const sanitizedName = sanitizeCustomerInput(captureName);
    const sanitizedWA = sanitizeCustomerInput(captureWA);
    const nameVal = sanitizedName || '';
    const waVal = sanitizedWA ? sanitizedWA.trim().replace(/\D/g, '') : '';

    if (!nameVal && !waVal) {
      handleSkipCapture();
      return;
    }

    if (sanitizedWA && !/^08\d{8,12}$/.test(waVal)) {
      setCaptureError('Format WhatsApp tidak valid (Gunakan format 08xxxxxxxxxx, 10-14 digit).');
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
        finalCustName = nameVal || 'WhatsApp Customer';
        const isPartial = !waVal;

        const newCustomer: Customer = {
          id: finalCustId,
          name: finalCustName,
          phone: finalCustPhone || '',
          totalVisits: 1,
          totalOmset: grandTotal,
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
        await updateQueuedTransactionCustomer(lastTransactionId, finalCustId, finalCustName, finalCustPhone);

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

        if (isOnline) {
          const { supabase } = await import('../lib/supabaseClient');
          await supabase
            .from('transactions')
            .update({
              customer_id: finalCustId,
              customer_name: finalCustName,
              customer_phone: finalCustPhone
            })
            .eq('id', lastTransactionId);
        }
      }

      setCapturedCustomerName(finalCustName);
      setIsCustomerCaptureOpen(false);
      setIsCheckoutSuccessOpen(true);

      if (isOnline) {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } catch (err: any) {
      setCaptureError(err.message || 'Terjadi kesalahan saat menyimpan data pelanggan.');
    }
  };

  const handleCloseReceipt = () => {
    setIsCheckoutSuccessOpen(false);
    setCart([]);
    setSenderName('');
    setCompressedImageMeta(null);
    setProofError('');
    setActiveAppointmentId(undefined);
    setLastTransactionId(null);
    setVoidReason('');
    setShowVoidInput(false);
  };

  const handleVoidTransaction = async () => {
    if (!lastTransactionId || !voidReason.trim()) return;
    setIsVoiding(true);
    try {
      if (isOnline) {
        const { supabase } = await import('../lib/supabaseClient');
        const { error } = await supabase.from('transactions').update({
          status: 'Voided',
          voided_by: currentUser?.id || 'd0000000-0000-0000-0000-000000000001',
          voided_at: new Date().toISOString(),
          void_reason: voidReason
        }).eq('id', lastTransactionId);

        if (error) throw error;
        alert('Transaksi berhasil di-void.');
      } else {
        alert('Anda sedang offline. Void hanya dapat dilakukan secara online.');
      }
    } catch (err) {
      console.error('Failed to void transaction:', err);
      alert('Gagal melakukan void transaksi.');
    } finally {
      setIsVoiding(false);
      handleCloseReceipt();
    }
  };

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
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-strong">
              Nama Lengkap Kasir/Operator <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              id="operator-name-input"
              value={operatorNameInput}
              onChange={(e) => setOperatorNameInput(e.target.value)}
              placeholder="Masukkan nama operator..."
              className={`w-full bg-surface-hover border rounded-xl py-3.5 px-4 text-xs font-semibold text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/12 transition-all ${
                operatorNameInput.length > 0 && !isOperatorNameValid
                  ? 'border-danger'
                  : 'border-border'
              }`}
            />
            {operatorNameInput.length > 0 && !isOperatorNameValid && (
              <p className="text-[10px] text-danger font-semibold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> Nama minimal 3 karakter.
              </p>
            )}
          </div>

          {/* Saldo Awal Kas Input */}
          <div className="space-y-2 text-left">
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-strong">Saldo Awal Kas Laci</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-secondary">Rp</span>
              <input
                type="number"
                id="starting-cash-input"
                min="0"
                value={startingCashInput}
                onChange={(e) => setStartingCashInput(e.target.value)}
                placeholder="0"
                className="w-full bg-surface-hover border border-border rounded-xl py-3.5 pl-10 pr-4 text-xs font-mono text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/12 transition-all"
              />
            </div>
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

          {!isOpenShiftReady && (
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
      
      {/* Print stylesheet */}
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          body * {
            visibility: hidden !important;
            background: none !important;
            box-shadow: none !important;
          }
          #thermal-receipt-area,
          #thermal-receipt-area * {
            visibility: visible !important;
          }
          #thermal-receipt-area {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 58mm !important;
            max-height: none !important;
            overflow: visible !important;
            padding: 2mm !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
            background: var(--color-receipt-paper) !important;
            font-family: Georgia, serif !important;
          }
          #thermal-receipt-area * {
            color: var(--color-receipt-ink) !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          #thermal-receipt-area .font-mono,
          #thermal-receipt-area .font-mono * {
            font-family: 'Courier New', Courier, monospace !important;
          }
          @page {
            size: 58mm auto;
            margin: 0;
          }
        }
      `}} />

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
        <ProductCatalog
          filteredTreatments={filteredTreatments}
          cart={cart}
          addToCart={addToCart}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onOpenCloseShift={() => setIsCloseShiftModalOpen(true)}
        />
      </div>

      {/* RIGHT COLUMN: Cart Panel (Statis di desktop, Bottom Sheet di mobile) */}
      {!isMobile ? (
        <div className="w-[320px] xl:w-[360px] 2xl:w-[420px] max-w-full shrink-0 self-start sticky top-0 max-h-[calc(100dvh-8rem)] overflow-y-auto">
          <CartPanel
            cart={cart}
            removeFromCart={removeFromCart}
            subtotal={subtotal}
            discountAmount={discountAmount}
            activeDiscount={activeDiscount}
            grandTotal={grandTotal}
            activeCustomer={activeCustomer}
            selectedCustomerId={selectedCustomerId}
            setSelectedCustomerId={setSelectedCustomerId}
            customers={customers}
            CHECKOUT_V2_ENABLED={CHECKOUT_V2_ENABLED}
            isCheckoutDisabled={isCheckoutDisabled}
            checkoutError={checkoutError}
            hasPendingClose={hasPendingClose}
            requiresOfflineVerification={requiresOfflineVerification}
            offlineVerificationMode={offlineVerificationMode}
            setOfflineVerificationMode={setOfflineVerificationMode}
            senderName={senderName}
            setSenderName={setSenderName}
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
                  <span className="text-[10px] text-muted-light">Total: {cart.length} item layanan</span>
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
                  subtotal={subtotal}
                  discountAmount={discountAmount}
                  activeDiscount={activeDiscount}
                  grandTotal={grandTotal}
                  activeCustomer={activeCustomer}
                  selectedCustomerId={selectedCustomerId}
                  setSelectedCustomerId={setSelectedCustomerId}
                  customers={customers}
                  CHECKOUT_V2_ENABLED={CHECKOUT_V2_ENABLED}
                  isCheckoutDisabled={isCheckoutDisabled}
                  checkoutError={checkoutError}
                  hasPendingClose={hasPendingClose}
                  requiresOfflineVerification={requiresOfflineVerification}
                  offlineVerificationMode={offlineVerificationMode}
                  setOfflineVerificationMode={setOfflineVerificationMode}
                  senderName={senderName}
                  setSenderName={setSenderName}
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
          <span>Tinjau Keranjang ({cart.length})</span>
          <span className="font-mono bg-surface/20 px-2 py-0.5 rounded-md">Rp {(grandTotal / 1000).toFixed(0)}K</span>
        </button>
      )}

      {/* Receipt success & thermal printer preview Modal */}
      <ReceiptModal
        isOpen={isCheckoutSuccessOpen}
        onClose={handleCloseReceipt}
        activeShift={activeShift}
        capturedCustomerName={capturedCustomerName}
        activeCustomer={activeCustomer}
        CHECKOUT_V2_ENABLED={CHECKOUT_V2_ENABLED}
        paymentMethod={paymentMethod}
        isOnline={isOnline}
        offlineVerificationMode={offlineVerificationMode}
        senderName={senderName}
        cart={cart}
        subtotal={subtotal}
        discountAmount={discountAmount}
        activeDiscount={activeDiscount}
        grandTotal={grandTotal}
        showVoidInput={showVoidInput}
        setShowVoidInput={setShowVoidInput}
        voidReason={voidReason}
        setVoidReason={setVoidReason}
        handleVoidTransaction={handleVoidTransaction}
        isVoiding={isVoiding}
      />

      {/* Customer Post-Checkout Capture link (V2) */}
      <CustomerSelector
        isOpen={isCustomerCaptureOpen}
        onClose={handleSkipCapture}
        captureName={captureName}
        setCaptureName={setCaptureName}
        captureWA={captureWA}
        setCaptureWA={setCaptureWA}
        captureError={captureError}
        handleSkipCapture={handleSkipCapture}
        handleSaveCapture={handleSaveCapture}
      />

      {/* Close Shift Confirmation overlay */}
      {isCloseShiftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-inverse-surface/40 backdrop-blur-md" onClick={() => setIsCloseShiftModalOpen(false)} />
          <div className="relative bg-surface text-on-surface max-w-sm w-full max-h-[90dvh] overflow-y-auto rounded-3xl p-4 sm:p-6 shadow-premium-lg border border-border-subtle anim-zoom-in">
            <h3 className="text-base font-bold text-on-surface mb-2 flex items-center gap-2">
              <Banknote className="w-5 h-5 text-primary-muted" />
              Tutup Shift Harian
            </h3>
            <p className="text-xs text-muted font-semibold mb-5">
              Masukkan jumlah uang tunai fisik riil di dalam laci kasir saat ini untuk mengakhiri sesi.
            </p>

            <div className="space-y-2 text-left mb-6">
              <label className="text-[10px] font-bold uppercase tracking-wider text-on-surface">Saldo Fisik Kas Riil</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface/75">Rp</span>
                <input
                  type="number"
                  min="0"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(e.target.value)}
                  placeholder="0"
                  className="w-full bg-surface-container border border-border-subtle rounded-xl py-3.5 pl-10 pr-4 text-xs font-mono text-on-surface focus:outline-none focus:border-secondary transition-all"
                />
              </div>
            </div>

            {shiftError && <p role="alert" className="mb-3 text-xs font-semibold text-danger">{shiftError}</p>}
            <div className="flex gap-3 font-sans">
              <button
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="flex-1 bg-surface border border-border-subtle text-on-surface font-bold uppercase tracking-wider text-[10px] py-2.5 rounded-xl hover:bg-surface-container/50 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleCloseShift}
                disabled={actualCashInput === '' || !Number.isFinite(Number(actualCashInput)) || Number(actualCashInput) < 0 || isShiftSaving}
                className="flex-1 bg-danger text-on-solid font-bold uppercase tracking-wider text-[10px] py-2.5 rounded-xl hover:bg-danger-strong shadow-premium-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                Tutup Shift
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
