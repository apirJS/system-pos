import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import CheckoutAdjustments from '../components/pos/CheckoutAdjustments';
import OpenBillsList from '../components/pos/OpenBillsList';
import PosCartLayout from '../components/pos/PosCartLayout';
import ShiftOpeningForm from '../components/pos/ShiftOpeningForm';
import SplitPaymentInputs from '../components/pos/SplitPaymentInputs';
import type { CartDraft } from '../hooks/pos/cartDraft';
import { useCashShift } from '../hooks/pos/useCashShift';
import { useOpenBills } from '../hooks/pos/useOpenBills';
import { usePaymentProof } from '../hooks/pos/usePaymentProof';
import { usePostCheckoutCustomer } from '../hooks/pos/usePostCheckoutCustomer';
import { errorMessage } from '../lib/errorMessage';
import { createPosTransaction, savePosSale } from '../lib/posCheckout';
import { calculateTotals, MAX_MONEY_AMOUNT, parseSplitPayment, rupiah, validateShiftCashInput, type ReceiptData } from '../lib/posSales';
import { cartItemDetails, matchesProduct } from '../lib/retailProducts';
import { Barber, CartItem, Customer, Discount, Treatment, type PaymentMethod, type RetailProduct, type SinglePaymentMethod } from '../types';
import { getFlag } from '../utils/featureFlags';
import type { QueuedMutation } from '../utils/storageAdapter';

// Import newly refactored subcomponents
import CartPanel from '../components/pos/CartPanel';
import CashExpenseModal from '../components/pos/CashExpenseModal';
import CloseShiftModal from '../components/pos/CloseShiftModal';
import CustomerSelector from '../components/pos/CustomerSelector';
import ProductCatalog from '../components/pos/ProductCatalog';
import ReceiptModal from '../components/pos/ReceiptModal';

const emptySplit = { Cash: '', QRIS: '', 'Bank Transfer': '' };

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

const CART_BACKUP_KEY = 'fsrms_pos_cart_v2';
const GUEST_CUSTOMER_ID = '00000000-0000-0000-0000-000000000000';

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

  // --- Catalog & Cart ---
  const [searchTerm, setSearchTerm] = useState('');

  const cartBackupKey = `${CART_BACKUP_KEY}:${cashierId ?? 'guest'}`;
  const [cartBackup] = useState<CartDraft | null>(() => {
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
  const currentDraft: CartDraft = { cart, selectedCustomerId, activeAppointmentId, walkInId, walkInName, manualDiscount, tipInput, tipBarberId };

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
  const shift = useCashShift({ cashierId, hasCashierId, currentUser, isAuthReady, isOnline, onRefreshQueues });
  const { activeShift, isShiftLoading, expenseOpen, setExpenseOpen, expenseSaved, setExpenseSaved,
    isCloseShiftModalOpen, setIsCloseShiftModalOpen, actualCashInput, setActualCashInput, actualCashError,
    shiftError, isCloseShiftReady, handleCloseShift } = shift;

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
  const {
    fileInputRef, handleFileChange, triggerFileSelect, offlineVerificationMode, setOfflineVerificationMode,
    senderName, setSenderName, sender, senderError, compressedImageMeta, isCompressing, proofError,
    requiresOfflineVerification, isOfflineVerificationSatisfied, resetPaymentProof,
  } = usePaymentProof({ paymentMethod, isOnline });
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
  const { openBills, billBusy, billError, holdOrder, resumeOrder } = useOpenBills({
    cashierId, currentDraft, cartBackupKey, treatments, products, checkoutBusy: isCheckingOut || isCompressing || !!receipt,
    onHold: () => {
      resetCart();
      setIsMobileCartOpen(false);
    },
    onResume: (draft) => {
      setCart(draft.cart);
      setSelectedCustomerId(draft.selectedCustomerId);
      setActiveAppointmentId(draft.activeAppointmentId);
      setWalkInId(draft.walkInId);
      setWalkInName(draft.walkInName);
      setManualDiscount(draft.manualDiscount);
      setTipInput(draft.tipInput);
      setTipBarberId(draft.tipBarberId);
      if (isMobile) setIsMobileCartOpen(true);
    },
  });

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
    const finalCustomerId = CHECKOUT_V2_ENABLED ? null : selectedCustomerId;
    const finalCustomerName = CHECKOUT_V2_ENABLED ? null : activeCustomer.name;

    const tx = createPosTransaction(cart, barbers, {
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
    });

    const savedReceipt = await savePosSale(tx, { isOnline, hasRetailItems, onRefreshQueues, cartBackupKey });

    setReceipt(savedReceipt);
    if (!savedReceipt.pending) window.dispatchEvent(new CustomEvent('global-sync-complete'));
    onAddTransaction(grandTotal - tipAmount, customers, activeAppointmentId);
    setLastTransactionId(tx.id);
    if (CHECKOUT_V2_ENABLED) {
      openCapture();
    } else {
      setIsCheckoutSuccessOpen(true);
    }
  };

  const {
    openCapture, isCustomerCaptureOpen, captureName, setCaptureName, captureWA, setCaptureWA, captureError,
    captureNameError, capturePhoneError, handleSkipCapture, handleSaveCapture,
  } = usePostCheckoutCustomer({
    customers, grandTotal, tipAmount, isOnline, lastTransactionId, setReceipt,
    onComplete: () => setIsCheckoutSuccessOpen(true),
  });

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
    resetPaymentProof();
    setCheckoutError('');
  };

  const handleCloseReceipt = () => {
    setIsCheckoutSuccessOpen(false);
    setLastTransactionId(null);
    setReceipt(null);
    resetCart();
  };

  const checkoutAdjustments = cart.length > 0 && (
    <CheckoutAdjustments manualError={manualError} tipError={tipError} manualDiscount={manualDiscount}
      setManualDiscount={setManualDiscount} tipBarbers={tipBarbers} tipInput={tipInput} setTipInput={setTipInput}
      tipAmount={tipAmount} tipBarberId={tipBarberId} setTipBarberId={setTipBarberId} />
  );
  const splitInputs = paymentMethod === 'Split' && (
    <SplitPaymentInputs split={split} setSplit={setSplit} splitError={splitError} />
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

  if (!activeShift) return <ShiftOpeningForm shift={shift} />;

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
        <OpenBillsList openBills={openBills} billError={billError} customers={customers}
          hasCart={cart.length > 0} billBusy={billBusy} resumeOrder={resumeOrder} />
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
      <PosCartLayout isMobile={isMobile} isMobileCartOpen={isMobileCartOpen} setIsMobileCartOpen={setIsMobileCartOpen}
        itemCount={cart.reduce((sum, item) => sum + item.quantity, 0)}>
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
          handleCheckout={isMobile ? async () => {
            if (await handleCheckout()) setIsMobileCartOpen(false);
          } : handleCheckout}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          isOnline={isOnline}
        />
      </PosCartLayout>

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
