import { useId } from 'react';
import { Trash2, FileText, AlertCircle, CloudOff, Camera, CheckCircle, Info, ShoppingBag } from 'lucide-react';
import { CartItem, Customer, Discount, Barber, PaymentMethod } from '../../types';
import PaymentSelector from './PaymentSelector';
import { rupiah } from '../../lib/posSales';
import { cartItemDetails } from '../../lib/retailProducts';
import { usePagination } from '../../hooks/usePagination';
import Pagination from '../layout/Pagination';

interface CartPanelProps {
  cart: CartItem[];
  removeFromCart: (treatmentId: string) => void;
  barbers: Barber[];
  setLineBarber: (serviceId: string, barberId: string) => void;
  splitLine: (lineId: string) => void;
  cashInput: string;
  cashDue: number | null;
  checkoutAdjustments: React.ReactNode;
  splitInputs: React.ReactNode;
  openBillAction: React.ReactNode;
  setCashInput: (value: string) => void;
  cashReceived: number | null;
  cashInputError: string;
  subtotal: number;
  discountAmount: number;
  activeDiscount: Discount | null;
  tipAmount: number;
  grandTotal: number;
  activeCustomer: Customer;
  selectedCustomerId: string;
  setSelectedCustomerId: (id: string) => void;
  customers: Customer[];
  customerSelectionError: string;
  CHECKOUT_V2_ENABLED: boolean;
  isCheckoutDisabled: boolean;
  checkoutError: string;
  hasPendingClose: boolean;
  requiresOfflineVerification: boolean;
  offlineVerificationMode: 'sender' | 'photo';
  setOfflineVerificationMode: (mode: 'sender' | 'photo') => void;
  senderName: string;
  setSenderName: (name: string) => void;
  senderError: string;
  compressedImageMeta: { originalSizeKB: number; sizeKB: number; base64: string } | null;
  isCompressing: boolean;
  proofError: string;
  triggerFileSelect: () => void;
  handleCheckout: () => void;
  paymentMethod: PaymentMethod;
  setPaymentMethod: (method: PaymentMethod) => void;
  isOnline: boolean;
}

export default function CartPanel({
  cart,
  removeFromCart,
  barbers,
  setLineBarber,
  splitLine,
  cashInput,
  cashDue,
  checkoutAdjustments,
  splitInputs,
  openBillAction,
  setCashInput,
  cashReceived,
  cashInputError,
  subtotal,
  discountAmount,
  activeDiscount,
  tipAmount,
  grandTotal,
  activeCustomer,
  selectedCustomerId,
  setSelectedCustomerId,
  customers,
  customerSelectionError,
  CHECKOUT_V2_ENABLED,
  isCheckoutDisabled,
  checkoutError,
  hasPendingClose,
  requiresOfflineVerification,
  offlineVerificationMode,
  setOfflineVerificationMode,
  senderName,
  setSenderName,
  senderError,
  compressedImageMeta,
  isCompressing,
  proofError,
  triggerFileSelect,
  handleCheckout,
  paymentMethod,
  setPaymentMethod,
  isOnline,
}: CartPanelProps) {
  const fieldId = useId();
  const { rows, pagination } = usePagination(cart, { pageSize: 5 });

  // Get dynamic loyalty tier badge classes
  const getTierGradient = (tier: string) => {
    switch (tier) {
      case 'Platinum':
        return 'from-platinum-light to-placeholder text-neutral-foreground border border-neutral-border-strong';
      case 'Gold':
        return 'from-gold-container to-gold-highlight text-gold-foreground border border-gold-highlight';
      case 'Silver':
      default:
        return 'from-neutral-surface to-neutral-border-strong text-neutral-strong border border-neutral-border';
    }
  };

  return (
    <aside className="w-full min-w-0 flex flex-col bg-surface border border-border rounded-2xl shadow-premium-md font-sans">
      
      {/* Customer Header Selector */}
      <div className="p-4 border-b border-border bg-surface space-y-3">
        {CHECKOUT_V2_ENABLED ? (
          <div className="p-3 bg-surface-dim border border-border rounded-xl flex items-start gap-2.5">
            <Info className="w-4 h-4 text-secondary mt-0.5 shrink-0" />
            <span className="text-[10px] font-semibold text-primary leading-relaxed">
              Checkout Cepat Aktif — Data pelanggan dapat ditambahkan setelah transaksi selesai.
            </span>
          </div>
        ) : (
          <div className="flex justify-between items-center">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-primary truncate">{activeCustomer.name}</h3>
                <select
                  aria-label="Pelanggan"
                  aria-invalid={!!customerSelectionError}
                  aria-describedby={customerSelectionError ? `${fieldId}-customer-error` : undefined}
                  value={customerSelectionError ? '' : selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="max-w-full min-w-0 text-[10px] font-bold bg-surface-dim px-2 py-1 rounded-lg border border-border text-primary focus:outline-none focus:border-secondary cursor-pointer"
                >
                  {customerSelectionError && <option value="" disabled>Pilih pelanggan</option>}
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              {customerSelectionError && <p id={`${fieldId}-customer-error`} className="mt-1 text-xs font-semibold text-danger">{customerSelectionError}</p>}
              <span className={`mt-1.5 inline-block text-[9px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider bg-linear-to-r ${getTierGradient(activeCustomer.tier)}`}>
                💎 {activeCustomer.tier} MEMBER
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Cart Items List */}
      <div className="flex-1 min-w-0 p-3 sm:p-5 flex flex-col gap-4">
        {cart.length > 0 ? (
          rows.map(item => {
            const { id, name, price } = cartItemDetails(item);
            const lineId = item.lineId || id;

            return (
              <div key={lineId} className="flex flex-wrap justify-between gap-2 items-start border-b border-border/70 pb-3">
                <div className="flex-1 min-w-0 pr-2">
                  <h4 className="text-xs font-bold text-neutral-foreground wrap-anywhere leading-normal">{name}</h4>
                  <p className="text-[10px] text-muted-light mt-1 font-semibold">{item.quantity} x {rupiah(price)}</p>
                  {item.treatment && <>
                    <label className="block mt-2 text-xs text-muted">Kapster
                      <select aria-label={`Kapster untuk ${name}`} required value={item.barber_id || ''} onChange={e => setLineBarber(lineId, e.target.value)} className="block min-h-12 w-full rounded-lg border border-border bg-surface-input p-2 text-on-surface">
                        <option value="">Pilih kapster</option>
                        {barbers.map(t => <option key={t.id} value={t.id}>{t.nama}</option>)}
                      </select>
                    </label>
                    {item.quantity > 1 && <button type="button" onClick={() => splitLine(lineId)} className="min-h-12 text-xs text-primary underline">Pisahkan 1 layanan</button>}
                  </>}
                </div>
                <div className="text-right flex flex-col items-end shrink-0 ml-2">
                  <span className="text-xs font-bold text-primary font-mono whitespace-nowrap">{rupiah(price * item.quantity)}</span>
                  <button type="button" aria-label={`Kurangi ${name}`} onClick={() => removeFromCart(lineId)}
                    className="text-danger mt-2 opacity-70 hover:opacity-100 transition-opacity p-1.5 hover:bg-danger-container rounded-xl cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3.5">
            <div className="w-12 h-12 rounded-2xl bg-surface-dim flex items-center justify-center text-secondary animate-pulse">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="max-w-[200px]">
              <span className="font-bold text-primary block text-xs">Keranjang Kosong</span>
              <span className="text-[10px] text-muted-light font-medium block mt-1 leading-relaxed">
                Pilih layanan atau produk untuk menambah ke keranjang.
              </span>
            </div>
          </div>
        )}
        <Pagination label="keranjang" {...pagination} />
      </div>

      {/* Pricing Summary */}
      <div className="p-4 bg-surface-hover border-t border-border space-y-2 text-xs font-semibold">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="text-muted-light font-normal truncate">Subtotal</span>
          <span className="font-bold font-mono text-neutral-strong whitespace-nowrap text-right shrink-0">
            Rp {subtotal.toLocaleString('id-ID')}
          </span>
        </div>
        {checkoutAdjustments}
        {tipAmount > 0 && <p className="text-xs text-muted">Tip kapster {rupiah(tipAmount)}</p>}
        {discountAmount > 0 && (
          <div className="flex flex-wrap justify-between items-center text-success gap-2">
            <span className="font-normal truncate">
              Diskon {activeDiscount && `(${activeDiscount.nama})`}
            </span>
            <span className="font-bold font-mono whitespace-nowrap text-right shrink-0">
              - Rp {discountAmount.toLocaleString('id-ID')}
            </span>
          </div>
        )}
        <div className="pt-2.5 border-t border-border flex flex-wrap justify-between items-center gap-2">
          <span className="text-sm font-extrabold text-primary truncate">Grand Total</span>
          <span className="text-sm font-extrabold text-primary font-mono whitespace-nowrap text-right shrink-0">
            Rp {grandTotal.toLocaleString('id-ID')}
          </span>
        </div>
      </div>

      {/* Payment Selection */}
      <PaymentSelector
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
      />
      {splitInputs}
      {cashDue !== null && <div className="px-4 pb-3 text-xs font-semibold text-on-surface">
        <label htmlFor={`${fieldId}-cash`}>Uang diterima</label>
        <input
          id={`${fieldId}-cash`}
          type="text"
          inputMode="decimal"
          value={cashInput}
          placeholder={String(cashDue)}
          onChange={e => setCashInput(e.target.value)}
          aria-invalid={!!cashInputError}
          aria-describedby={cashInputError ? `${fieldId}-cash-error` : undefined}
          className="block min-h-12 w-full rounded-lg border border-border bg-surface-input px-3 mt-1"
        />
        {cashInputError ? <p id={`${fieldId}-cash-error`} className="mt-1 text-danger">{cashInputError}</p>
          : cashReceived !== null && <p className="mt-1">Kembalian {rupiah(cashReceived - cashDue)}</p>}
      </div>}

      {/* Offline Verification */}
      {requiresOfflineVerification && (
        <div className="border-t border-border-subtle bg-surface">
          <div className="flex items-center gap-2 px-4 py-2 bg-surface-container border-b border-border-subtle">
            <CloudOff className="w-3.5 h-3.5 text-danger shrink-0" />
            <p className="text-[10px] font-bold text-danger leading-tight">
              {isOnline ? 'Bukti pembayaran akan diunggah saat sinkronisasi.' : 'Mode Offline Aktif — Verifikasi pembayaran diperlukan.'}
            </p>
          </div>

          {/* Verification Option Toggles */}
          <div className="flex border-b border-border-subtle bg-surface-container">
            <button
              type="button"
              onClick={() => setOfflineVerificationMode('sender')}
              className={`flex-1 py-2 text-[9px] font-bold uppercase tracking-wider text-center border-b-2 transition-all cursor-pointer ${
                offlineVerificationMode === 'sender'
                  ? 'border-gold-accent text-on-surface bg-surface'
                  : 'border-transparent text-muted hover:bg-surface/40'
              }`}
            >
              Opsi A: Nama Pengirim
            </button>
            <button
              type="button"
              onClick={() => setOfflineVerificationMode('photo')}
              className={`flex-1 py-2 text-[9px] font-bold uppercase tracking-wider text-center border-b-2 transition-all cursor-pointer ${
                offlineVerificationMode === 'photo'
                  ? 'border-gold-accent text-on-surface bg-surface'
                  : 'border-transparent text-muted hover:bg-surface/40'
              }`}
            >
              Opsi B: Bukti Transfer
            </button>
          </div>

          <div className="p-4">
            {offlineVerificationMode === 'sender' ? (
              <div className="space-y-1.5">
                <label htmlFor={`${fieldId}-sender`} className="block text-[10px] font-bold uppercase tracking-wider text-on-surface">
                  Nama Pengirim Rekening
                </label>
                <input
                  type="text"
                  id={`${fieldId}-sender`}
                  required
                  aria-invalid={!!senderError}
                  aria-describedby={senderError ? `${fieldId}-sender-error` : undefined}
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className={`w-full bg-surface-container border rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-secondary transition-all text-on-surface ${
                    senderError ? 'border-danger/50' : 'border-border-subtle'
                  }`}
                  placeholder="Contoh: BCA Dian / Atas Nama Budi..."
                />
                {senderError && (
                  <p id={`${fieldId}-sender-error`} className="text-[10px] text-danger font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {senderError}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={triggerFileSelect}
                  disabled={isCompressing}
                  aria-describedby={!compressedImageMeta && !isCompressing ? `${fieldId}-proof-error` : undefined}
                  className="w-full border-2 border-dashed border-border-subtle rounded-xl p-4 text-center cursor-pointer hover:bg-surface-container/50 transition-all flex flex-col items-center justify-center gap-1.5 h-24 disabled:cursor-wait"
                >
                  {isCompressing ? (
                    <span className="animate-pulse text-[10px] font-bold text-on-surface">Mengompresi foto…</span>
                  ) : compressedImageMeta ? (
                    <span className="flex items-center gap-2 text-left w-full">
                      <span className="w-10 h-10 rounded border border-border-subtle bg-neutral-surface shrink-0 overflow-hidden">
                        <img src={compressedImageMeta.base64} alt="Compressed preview" className="object-cover w-full h-full" referrerPolicy="no-referrer" />
                      </span>
                      <span className="flex-1 min-w-0 text-[10px]">
                        <span className="font-bold text-on-surface truncate block">receipt_800x600.jpg</span>
                        <span className="flex gap-2 text-[9px] text-muted-light mt-0.5">
                          <span className="line-through">{(compressedImageMeta.originalSizeKB / 1024).toFixed(1)}MB</span>
                          <span className="text-success-strong font-bold">{compressedImageMeta.sizeKB}KB</span>
                        </span>
                      </span>
                      <span className="bg-surface-container text-success-strong border border-border-subtle px-2 py-0.5 rounded text-[8px] font-bold">
                        &lt;150KB
                      </span>
                    </span>
                  ) : (
                    <>
                      <Camera className="w-5 h-5 text-primary-muted" />
                      <span className="text-xs font-semibold text-on-surface">Ambil / Unggah Foto Struk</span>
                      <span className="text-[9px] text-muted-light">Max 800x600px, Auto-kompresi</span>
                    </>
                  )}
                </button>

                {!compressedImageMeta && !isCompressing && (
                  <p id={`${fieldId}-proof-error`} role={proofError ? 'alert' : undefined} className="text-[10px] text-danger font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {proofError || 'Foto bukti transfer wajib diunggah.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cash Offline Notice */}
      {openBillAction}
      {!isOnline && paymentMethod === 'Cash' && (
        <div className="border-t border-border-subtle px-4 py-2.5 bg-success-container/50 flex items-center gap-2">
          <CheckCircle className="w-3.5 h-3.5 text-success-strong shrink-0" />
          <p className="text-[10px] font-semibold text-success-strong">
            Tunai (Cash) offline tidak membutuhkan verifikasi. Transaksi disimpan ke antrean lokal.
          </p>
        </div>
      )}

      {/* Checkout Execution Button */}
      <div className="p-4 pt-3 bg-surface">
        {checkoutError && <p role="alert" className="mb-2 text-xs font-semibold text-danger">{checkoutError}</p>}
        {cart.some(item => item.treatment && !barbers.some(t => t.id === item.barber_id)) && <p className="mb-2 text-xs font-semibold text-danger">Pilih kapster untuk setiap layanan.</p>}
        <button
          onClick={handleCheckout}
          disabled={isCheckoutDisabled}
          id="checkout-btn"
          className={`w-full py-3.5 rounded-full font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            isCheckoutDisabled
              ? 'bg-neutral-surface text-placeholder border border-neutral-border cursor-not-allowed opacity-50 shadow-none'
              : 'bg-secondary text-on-solid hover:bg-primary shadow-premium-brand hover:shadow-premium-brand-hover hover:-translate-y-0.5 active:translate-y-0'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          Checkout &amp; Print Struk
        </button>
        {hasPendingClose ? (
          <p className="text-center text-[10px] text-danger font-bold uppercase tracking-wide mt-2 flex items-center justify-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-danger" />
            Shift closed pending offline flush.
          </p>
        ) : requiresOfflineVerification && isCheckoutDisabled && !checkoutError && cart.length > 0 ? (
          <p className="text-center text-[10px] text-danger font-bold uppercase tracking-wide mt-2">
            Isi verifikasi pembayaran offline.
          </p>
        ) : null}
      </div>

    </aside>
  );
}
