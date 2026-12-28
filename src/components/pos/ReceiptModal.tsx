import { useEffect, useId, useState } from 'react';
import { SHOP_NAME } from '../../brand';
import type { ReceiptData } from '../../lib/posSales';
import { printBluetoothReceipt, receiptText } from '../../lib/receiptPrinter';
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
  const proofPath = receipt.offline_media && !isInlineReceipt(receipt.offline_media) ? receipt.offline_media : null;
  const text = receiptText(receipt, width);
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
      await printBluetoothReceipt(text);
      setMessage('Data struk dikirim ke printer.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal mengirim struk.');
    } finally { setPrinting(false); }
  };
  const sendWhatsApp = () => {
    if (!isOnline || !isPhoneValid) return;
    window.open('https://wa.me/' + number + '?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
  };

  return <div className="fixed inset-0 z-50 grid place-items-center p-3 bg-inverse-surface/40">
    <style>{`@media print { body * {visibility:hidden} #thermal-receipt-area, #thermal-receipt-area * {visibility:visible} #thermal-receipt-area {position:absolute;left:0;top:0;width:${width}mm;max-width:none;margin:0;border:0;box-shadow:none} @page {size:${width}mm auto;margin:0} }`}</style>
    <section role="dialog" aria-modal="true" aria-label="Nota transaksi" className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-surface p-4 space-y-4 shadow-overlay">
      <header className="flex justify-between items-center gap-2"><h2 className="font-bold text-primary">{SHOP_NAME} · Struk</h2><button className="min-h-12 min-w-12 rounded-lg border border-border" onClick={onClose} aria-label="Tutup struk">×</button></header>
      <p className="text-xs text-muted">{receipt.status === 'Voided' ? 'Transaksi dibatalkan' : receipt.pending ? 'Tersimpan lokal, menunggu sinkronisasi' : 'Transaksi selesai'}</p>
      <pre id="thermal-receipt-area" className="mx-auto max-w-full whitespace-pre-wrap wrap-anywhere p-3 border border-border bg-receipt-paper text-receipt-ink text-xs font-mono" style={{width: width + 'mm'}}>{text}</pre>
      <div className="grid grid-cols-2 gap-2">
        {[58,80].map(size => <button key={size} onClick={() => setWidth(size as 58 | 80)} className={`min-h-12 rounded-lg border border-border ${width === size ? 'bg-primary text-on-solid' : 'bg-surface-input'}`}>{size} mm</button>)}
      </div>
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
  </div>;
}
