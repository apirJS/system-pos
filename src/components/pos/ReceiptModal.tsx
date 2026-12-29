import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { SHOP_NAME } from '../../brand';
import type { ReceiptData } from '../../lib/posSales';
import { printBluetoothReceipt, receiptDetails, receiptText } from '../../lib/receiptPrinter';
import { supabase } from '../../lib/supabaseClient';
import { isInlineReceipt, RECEIPT_BUCKET } from '../../lib/transactionReceipt';

export default function ReceiptModal({ receipt, isOnline, onClose }: { receipt: ReceiptData; isOnline: boolean; onClose: () => void }) {
  const phoneId = useId();
  const [width, setWidth] = useState<58 | 80>(58);
  const [phone, setPhone] = useState(receipt.customer_phone || '');
  const [message, setMessage] = useState('');
  const [printing, setPrinting] = useState(false);
  const [proof, setProof] = useState<Blob | null>(null);
  const [proofUrl, setProofUrl] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');
  const media = receipt.offline_media;
  const proofPath = typeof media === 'string' && media && !isInlineReceipt(media) ? media : null;
  const details = receiptDetails(receipt);
  const phoneValue = phone.trim();
  const digits = phoneValue.replace(/[+\s().-]/g, '');
  const number = !phoneValue.startsWith('+') && /^0[1-9]/.test(digits) ? `62${digits.slice(1)}` : digits;
  const isPhoneValid = /^\+?[\d\s().-]+$/.test(phoneValue) && /^[1-9]\d{7,14}$/.test(number);
  const phoneError = !!phoneValue && !isPhoneValid;

  useEffect(() => {
    if (!proof) return;
    const url = URL.createObjectURL(proof);

    setProofUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [proof]);

  const loadProof = async () => {
    if (!proofPath || !isOnline || proofLoading) return;
    setProofError('');
    setProofLoading(true);
    try {
      const { data, error } = await supabase.storage.from(RECEIPT_BUCKET).download(proofPath);

      if (error || !data) throw error;
      setProof(data);
    } catch {
      setProofError('Foto bukti pembayaran gagal dibuka. Coba lagi.');
    } finally {
      setProofLoading(false);
    }
  };

  const bluetoothPrint = async () => {
    setPrinting(true);
    setMessage('');
    try {
      await printBluetoothReceipt(receiptText(receipt, width));
      setMessage('Data struk dikirim ke printer.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal mengirim struk.');
    } finally { setPrinting(false); }
  };

  const sendWhatsApp = () => {
    if (!isOnline || !isPhoneValid) return;
    const message = encodeURIComponent(receiptText(receipt));

    window.open(`https://wa.me/${number}?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  return createPortal(
    <div className="receipt-overlay fixed inset-0 z-50 grid place-items-center bg-inverse-surface/40 p-3">
      <section role="dialog" aria-modal="true" aria-label="Nota transaksi" className="receipt-dialog w-full min-w-0 max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-surface p-4 space-y-4 shadow-overlay">
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-primary">Struk transaksi</h2>
          <button type="button" className="min-h-12 min-w-12 rounded-lg border border-border" onClick={onClose} aria-label="Tutup struk">×</button>
        </header>
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold text-primary">Lebar kertas</legend>
          <div className="grid grid-cols-2 gap-2">
            {([58, 80] as const).map(size => (
              <button type="button" key={size} onClick={() => setWidth(size)} aria-pressed={width === size}
                className={`min-h-12 rounded-lg border border-border ${width === size ? 'bg-primary text-on-solid font-semibold' : 'bg-surface-input'}`}>
                {size} mm
              </button>
            ))}
          </div>
        </fieldset>
        <article id="thermal-receipt-area"
          className="mx-auto max-w-full border border-border bg-receipt-paper p-3 text-sm leading-snug text-receipt-ink"
          style={{ width: `${width}mm` }}>
          <header className="text-center">
            <h3 className="font-bold wrap-anywhere">{SHOP_NAME}</h3>
            <p className="text-xs">Struk pembayaran</p>
            {details.status && (
              <p className={`mt-2 text-xs font-semibold ${receipt.status === 'Voided' ? 'text-danger-strong' : 'text-receipt-muted'}`}>
                {details.status}
              </p>
            )}
          </header>
          <div className="mt-3 space-y-0.5 border-t border-dashed border-border pt-3 text-xs wrap-anywhere">
            <p>{details.date}</p>
            <p>Kasir: {details.cashier}</p>
            <p>Pelanggan: {details.customer}</p>
          </div>
          <ul className="my-3 space-y-2 border-y border-dashed border-border py-3">
            {details.items.map((item, index) => (
              <li key={index} className="break-inside-avoid">
                <p className="font-semibold wrap-anywhere">{item.name}</p>
                {item.barber && <p className="text-xs text-receipt-muted wrap-anywhere">Kapster: {item.barber}</p>}
                <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2 text-xs tabular-nums">
                  <span>{item.quantity} × <span className="whitespace-nowrap">{item.unitPrice}</span></span>
                  <span className="ml-auto font-semibold whitespace-nowrap">{item.total}</span>
                </div>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 text-xs tabular-nums">
            <ReceiptAmount label="Subtotal" value={details.subtotal} />
            <ReceiptAmount label="Diskon" value={details.discount} />
            {details.tip && <ReceiptAmount {...details.tip} />}
            <ReceiptAmount label="Total" value={details.total} emphasized />
          </dl>
          <dl className="mt-2 space-y-1 text-xs tabular-nums">
            <ReceiptAmount label="Pembayaran" value={details.payment} />
            {details.paymentParts.map(part => <ReceiptAmount key={part.label} {...part} />)}
            {details.cash && <>
              <ReceiptAmount label="Uang diterima" value={details.cash.received} />
              <ReceiptAmount label="Kembalian" value={details.cash.change} />
            </>}
          </dl>
          <footer className="mt-3 border-t border-dashed border-border pt-2 text-center text-xs">
            <p className="text-receipt-muted wrap-anywhere">No. {receipt.id}</p>
            <p className="mt-1 font-medium">Terima kasih!</p>
          </footer>
        </article>
        <button disabled={printing} onClick={bluetoothPrint} className="btn-primary w-full min-h-12 justify-center">{printing ? 'Mengirim…' : 'Cetak Bluetooth'}</button>
        <button onClick={() => window.print()} className="btn-secondary w-full min-h-12 justify-center">Cetak melalui browser</button>
        {proofPath && (
          <div className="space-y-2">
            {!proofUrl && (
              <button disabled={!isOnline || proofLoading} onClick={() => void loadProof()} className="btn-secondary w-full min-h-12 justify-center">
                {proofLoading ? 'Memuat bukti…' : 'Lihat foto bukti pembayaran'}
              </button>
            )}
            {!isOnline && !proofUrl && <p className="text-xs text-muted">Sambungkan internet untuk melihat foto bukti.</p>}
            {proofUrl && <img src={proofUrl} alt="Foto bukti pembayaran" className="mx-auto max-h-72 max-w-full rounded-lg object-contain" />}
            {proofError && <p role="alert" className="text-xs text-danger">{proofError}</p>}
          </div>
        )}
        <div>
          <label htmlFor={phoneId} className="block text-xs font-semibold text-primary">Nomor WhatsApp</label>
          <input id={phoneId} type="tel" placeholder="Contoh: 081234567890" value={phone} onChange={e => setPhone(e.target.value)} aria-invalid={phoneError}
            aria-describedby={phoneError ? `${phoneId}-error` : undefined} className="w-full mt-1 min-h-12 rounded-lg bg-surface-input border border-border px-3" />
          {phoneError && <p id={`${phoneId}-error`} className="mt-1 text-xs font-semibold text-danger">Masukkan nomor WhatsApp yang valid, misalnya 08 atau +62 di awal.</p>}
        </div>
        <button disabled={!isOnline || !isPhoneValid} onClick={sendWhatsApp} className="btn-secondary w-full min-h-12 justify-center disabled:opacity-50 disabled:cursor-not-allowed">Kirim Struk WA</button>
        {message && <p role="status" className="text-sm text-on-surface">{message}</p>}
        <button onClick={onClose} className="btn-secondary w-full min-h-12 justify-center">Tutup</button>
      </section>
    </div>,
    document.body,
  );
}

function ReceiptAmount({ label, value, emphasized = false }: { label: string; value: string; emphasized?: boolean }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-2 break-inside-avoid ${emphasized ? 'border-t border-dashed border-border pt-1.5 text-sm font-bold' : ''}`}>
      <dt>{label}</dt>
      <dd className="ml-auto whitespace-nowrap">{value}</dd>
    </div>
  );
}
