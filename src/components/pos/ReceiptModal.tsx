import React from 'react';
import { CheckCircle, FileText, Phone, Instagram, MapPin, Sparkle, Heart, Wallet, RotateCcw } from 'lucide-react';
import { CartItem, Customer, Discount, CashShift } from '../../types';

interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeShift: CashShift | null;
  capturedCustomerName: string;
  activeCustomer: Customer;
  CHECKOUT_V2_ENABLED: boolean;
  paymentMethod: 'Cash' | 'QRIS' | 'Bank Transfer';
  isOnline: boolean;
  offlineVerificationMode: 'sender' | 'photo';
  senderName: string;
  cart: CartItem[];
  subtotal: number;
  discountAmount: number;
  activeDiscount: Discount | null;
  grandTotal: number;
  showVoidInput: boolean;
  setShowVoidInput: (show: boolean) => void;
  voidReason: string;
  setVoidReason: (reason: string) => void;
  handleVoidTransaction: () => void;
  isVoiding: boolean;
}

export default function ReceiptModal({
  isOpen,
  onClose,
  activeShift,
  capturedCustomerName,
  activeCustomer,
  CHECKOUT_V2_ENABLED,
  paymentMethod,
  isOnline,
  offlineVerificationMode,
  senderName,
  cart,
  subtotal,
  discountAmount,
  activeDiscount,
  grandTotal,
  showVoidInput,
  setShowVoidInput,
  voidReason,
  setVoidReason,
  handleVoidTransaction,
  isVoiding,
}: ReceiptModalProps) {
  if (!isOpen) return null;

  // State to capture actual cash received from customer
  const [customCashPaid, setCustomCashPaid] = React.useState<string>('');

  const currentCustomerName = CHECKOUT_V2_ENABLED ? capturedCustomerName : activeCustomer.name;
  const kasirName = (activeShift?.operator_name || 'Front Desk').toUpperCase();
  const formattedDate = new Date().toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formattedTime = new Date().toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
  
  // Calculate cash & change dynamically based on input, default to grandTotal if empty or non-cash
  const cashPaidVal = customCashPaid ? parseFloat(customCashPaid) : grandTotal;
  const cashPaid = paymentMethod === 'Cash' ? (isNaN(cashPaidVal) ? grandTotal : cashPaidVal) : grandTotal;
  const changeAmount = Math.max(0, cashPaid - grandTotal);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 font-sans">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-inverse-surface/40 backdrop-blur-md" onClick={onClose} />
      
      {/* Modal Container */}
      <div className="relative bg-surface text-on-surface max-w-sm w-full rounded-3xl p-3 sm:p-6 shadow-premium-lg border border-border-subtle max-h-[90dvh] overflow-y-auto anim-zoom-in">
        
        {/* Success Header */}
        <div className="flex flex-col items-center text-center no-print">
          <CheckCircle className="text-success-strong w-12 h-12 mb-3 animate-bounce" />
          <h3 className="text-base font-bold text-on-surface">Transaksi Sukses!</h3>
          <p className="text-[10px] text-muted font-semibold mt-1">
            {isOnline
              ? 'Struk dicetak & data disinkronkan langsung ke database cloud.'
              : 'Struk dicetak & data disimpan ke antrean lokal.'}
          </p>
        </div>

        {/* 58mm Thermal Simulation (Pure Black & White) */}
        <div className="mt-6 flex justify-center">
          <div
            id="thermal-receipt-area"
            className="w-full max-w-[240px] bg-receipt-paper border border-neutral-border rounded-lg shadow-receipt text-receipt-ink p-3 select-all relative overflow-hidden animate-fade-in"
            style={{ 
              fontFamily: 'Georgia, serif' 
            }}
          >
            {/* Header */}
            <div className="flex flex-col items-center mb-2">
              <h1 className="text-[12px] font-bold text-center uppercase tracking-[0.08em] text-receipt-ink font-serif leading-tight mt-1">
                FENINA SALON &amp; REFLEXOLOGY
              </h1>
              
              {/* Divider Line with Diamond Center */}
              <div className="w-full flex items-center justify-center my-1.5 opacity-80">
                <div className="h-[0.5px] bg-receipt-ink flex-1" />
                <div className="mx-1 text-[8px] text-receipt-ink">✦</div>
                <div className="h-[0.5px] bg-receipt-ink flex-1" />
              </div>

              {/* Contact Info */}
              <div className="w-full text-[7.5px] text-receipt-muted leading-relaxed text-center space-y-0.5">
                <div className="flex items-center justify-center gap-1">
                  <Phone className="w-2.5 h-2.5 shrink-0 text-receipt-muted" />
                  <span>+62 812 8114 7726</span>
                </div>
                <div className="flex items-center justify-center gap-1">
                  <Instagram className="w-2.5 h-2.5 shrink-0 text-receipt-muted" />
                  <span>@FENINASALONANDREFLEXY</span>
                </div>
                <div className="flex items-center justify-center gap-0.5 px-1 mt-0.5">
                  <MapPin className="w-2.5 h-2.5 shrink-0 text-receipt-muted mt-0.5 self-start" />
                  <span className="leading-tight text-receipt-muted">
                    Jalan Hollywood Boulevard Ruko, Jl. Rodeo Drive No.27 Blok B6, Mekarmukti, Cikarang Utara, Bekasi 17530
                  </span>
                </div>
              </div>

              <div className="w-full h-[0.5px] bg-receipt-ink my-2 opacity-60" />
              <p className="text-[9px] font-bold tracking-[0.2em] text-receipt-ink font-serif my-0.5">
                NOTA KASIR
              </p>
            </div>

            {/* Metadata Section (Formatted with font-mono & strict spacing) */}
            <div className="w-full border-t border-b border-receipt-ink py-1.5 my-2 space-y-0.5 text-[8.5px] font-mono text-receipt-ink">
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>No. Nota</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">10{activeShift?.id || 245}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Tanggal</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span>{formattedDate}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Jam</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span>{formattedTime}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Kasir</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">{kasirName}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Pelanggan</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold break-all" style={{ maxWidth: '138px' }}>{currentCustomerName}</span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Status</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">
                  {isOnline ? 'CLOUD SYNCED' : 'TERCATAT LOKAL'}
                </span>
              </div>
              <div className="flex w-full">
                <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Metode</span>
                <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                <span className="font-bold">{paymentMethod}</span>
              </div>
              {!isOnline && paymentMethod !== 'Cash' && (
                <div className="flex w-full">
                  <span className="inline-block" style={{ width: '72px', flexShrink: 0 }}>Verif.</span>
                  <span className="inline-block text-center" style={{ width: '10px', flexShrink: 0 }}>:</span>
                  <span className="font-medium">
                    {offlineVerificationMode === 'photo' ? 'JPEG OK' : senderName}
                  </span>
                </div>
              )}
            </div>

            {/* Layout Table using HTML Table for continuous dotted borders and perfect alignment */}
            <table className="w-full border-collapse font-mono text-[8px] text-receipt-ink mt-2">
              <thead>
                <tr className="border-t border-b border-receipt-ink font-bold">
                  <th className="text-left py-1 font-bold" style={{ width: '105px', paddingLeft: '1px' }}>LAYANAN</th>
                  <th className="border-l border-neutral-border-strong border-dotted text-center py-1 font-bold" style={{ width: '25px' }}>QTY</th>
                  <th className="border-l border-neutral-border-strong border-dotted text-center py-1 font-bold" style={{ width: '40px' }}>HARGA</th>
                  <th className="border-l border-neutral-border-strong border-dotted text-right py-1 pr-1 font-bold" style={{ width: '50px' }}>SUBTOTAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-border">
                {cart.map((item, idx) => (
                  <tr key={item.treatment.id} className={idx % 2 === 1 ? 'bg-background' : ''}>
                    {/* Layanan Name with Sparkle Icon */}
                    <td className="py-1 text-left align-top" style={{ width: '105px', paddingLeft: '1px' }}>
                      <div className="flex items-start gap-1 pr-0.5">
                        <Sparkle className="w-2 h-2 text-receipt-muted shrink-0 mt-0.5" />
                        <span className="leading-tight break-words font-medium">{item.treatment.nama_layanan}</span>
                      </div>
                    </td>
                    {/* Qty */}
                    <td className="border-l border-neutral-border-strong border-dotted text-center align-middle font-bold" style={{ width: '25px' }}>
                      {item.quantity}
                    </td>
                    {/* Harga */}
                    <td className="border-l border-neutral-border-strong border-dotted text-center align-middle text-receipt-muted" style={{ width: '40px' }}>
                      {(item.treatment.harga_jual / 1000).toFixed(0)}.000
                    </td>
                    {/* Subtotal */}
                    <td className="border-l border-neutral-border-strong border-dotted text-right pr-1 align-middle font-bold" style={{ width: '50px' }}>
                      {((item.treatment.harga_jual * item.quantity) / 1000).toFixed(0)}.000
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals Section */}
            <div className="border-t border-receipt-ink mt-1 pt-1.5 space-y-1 text-[8.5px] font-mono">
              <div className="flex justify-between items-center text-receipt-muted">
                <span>SUBTOTAL</span>
                <span className="font-medium text-receipt-ink">Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
              {discountAmount > 0 && activeDiscount && (
                <div className="flex justify-between items-center text-receipt-muted">
                  <span>DISKON ({activeDiscount.nama})</span>
                  <span className="font-bold text-receipt-ink">- Rp {discountAmount.toLocaleString('id-ID')}</span>
                </div>
              )}
              
              <div className="border-t border-receipt-ink border-double pt-1.5 mt-1 text-[10px] font-bold flex justify-between items-center text-receipt-ink font-serif">
                <span>TOTAL</span>
                <span>Rp {grandTotal.toLocaleString('id-ID')}</span>
              </div>
            </div>

            {/* Payment Info details (strict alignment & spacing) */}
            <div className="border-t border-receipt-ink border-dotted mt-2 pt-1.5 space-y-1 text-[8.5px] font-mono text-receipt-muted">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1">
                  <Wallet className="w-2.5 h-2.5 text-receipt-muted" />
                  <span>Tunai (Cash)</span>
                </div>
                <span className="font-medium text-receipt-ink">Rp {cashPaid.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1">
                  <RotateCcw className="w-2.5 h-2.5 text-receipt-muted" />
                  <span>Kembalian (Change)</span>
                </div>
                <span className="font-bold text-receipt-ink">Rp {changeAmount.toLocaleString('id-ID')}</span>
              </div>
            </div>

            {/* Footer Branding & Greetings */}
            <div className="border-t border-receipt-ink border-dotted mt-3 pt-2 text-center text-[7.5px] text-receipt-muted space-y-1.5">
              <div className="flex flex-col items-center">
                <p className="font-serif italic text-[10px] font-bold text-receipt-ink leading-none">Terima Kasih</p>
                <p className="text-[8px] font-semibold text-receipt-muted leading-tight">Atas Kunjungan Anda!</p>
                <Heart className="w-2 h-2 text-receipt-ink fill-receipt-ink mt-0.5" />
              </div>
              <div className="text-[7.5px] leading-tight space-y-0.5 pt-0.5 border-t border-neutral-border border-dotted font-serif">
                <p className="font-medium text-receipt-muted">Follow Instagram Kami: @feninasalonandreflexy</p>
                <p className="font-medium text-receipt-muted">Layanan Pelanggan: 0812-3456-7890</p>
              </div>
              
              {/* Closing flower ornament */}
              <div className="flex justify-center text-[10px] text-neutral-foreground font-serif pt-1">
                ✿
              </div>
            </div>

          </div>
        </div>

        {/* Buttons & Input */}
        <div className="mt-6 flex flex-col gap-2 no-print font-sans">
          {/* Uang Diterima Input for Cash payment */}
          {paymentMethod === 'Cash' && (
            <div className="bg-background border border-neutral-border rounded-2xl p-3 space-y-2 text-left">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted block">Jumlah Uang Diterima (Cash):</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-light">Rp</span>
                <input
                  type="number"
                  value={customCashPaid}
                  onChange={(e) => setCustomCashPaid(e.target.value)}
                  placeholder={grandTotal.toString()}
                  className="w-full text-xs py-2 pl-8 pr-3 rounded-xl border border-neutral-border bg-surface focus:outline-none focus:border-secondary text-neutral-foreground font-bold shadow-premium-sm"
                />
              </div>
              <div className="flex gap-1.5 pt-0.5">
                {[grandTotal, Math.ceil(grandTotal / 50000) * 50000, Math.ceil(grandTotal / 100000) * 100000].filter((val, i, self) => self.indexOf(val) === i).map((suggestedVal) => (
                  <button
                    key={suggestedVal}
                    onClick={() => setCustomCashPaid(suggestedVal.toString())}
                    className="px-2.5 py-1 text-[9px] font-bold bg-surface border border-neutral-border text-neutral-strong rounded-lg hover:border-secondary hover:text-secondary transition-colors"
                  >
                    Rp {suggestedVal.toLocaleString('id-ID')}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={() => window.print()}
            className="w-full bg-secondary text-on-solid font-bold uppercase tracking-wider text-xs py-3 rounded-xl hover:bg-primary shadow-premium-sm cursor-pointer flex justify-center items-center gap-2 transition-all duration-150"
          >
            <FileText className="w-4 h-4" />
            Cetak Struk Thermal
          </button>

          <button
            onClick={onClose}
            className="w-full bg-border text-primary font-bold uppercase tracking-wider text-xs py-3 rounded-xl hover:bg-accent/40 shadow-premium-sm cursor-pointer transition-all duration-150"
          >
            Tutup &amp; Mulai Transaksi Baru
          </button>

          {!showVoidInput ? (
            <button
              onClick={() => setShowVoidInput(true)}
              className="w-full bg-background text-danger font-bold uppercase tracking-wider text-[10px] py-3 rounded-xl hover:bg-danger-container transition-colors border border-border-subtle cursor-pointer"
            >
              Void Transaksi (Pembatalan)
            </button>
          ) : (
            <div className="bg-surface-container border border-border-subtle rounded-2xl p-3.5 space-y-3.5 mt-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-danger text-left">Alasan Void Transaksi:</p>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah input harga / Salah item..."
                className="w-full text-xs p-2.5 rounded-xl border border-border-subtle bg-surface focus:outline-none focus:border-secondary text-on-surface font-semibold"
              />
              <div className="flex gap-2 font-sans">
                <button
                  onClick={() => setShowVoidInput(false)}
                  className="flex-1 bg-surface border border-border-subtle text-on-surface font-bold uppercase tracking-wider text-[9px] py-2 rounded-xl cursor-pointer hover:bg-surface-container"
                >
                  Batal
                </button>
                <button
                  onClick={handleVoidTransaction}
                  disabled={isVoiding || !voidReason.trim()}
                  className="flex-1 bg-danger text-on-solid font-bold uppercase tracking-wider text-[9px] py-2 rounded-xl cursor-pointer hover:bg-danger-strong disabled:opacity-50"
                >
                  {isVoiding ? 'Memproses...' : 'Konfirmasi'}
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
