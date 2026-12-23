import { useState } from 'react';
import { SHOP_NAME } from '../../brand';
import type { ReceiptData } from '../../lib/posSales';
import { printBluetoothReceipt, receiptText } from '../../lib/receiptPrinter';

export default function ReceiptModal({ receipt, isOnline, onClose }: { receipt: ReceiptData; isOnline: boolean; onClose: () => void }) {
  const [width, setWidth] = useState<58 | 80>(58);
  const [phone, setPhone] = useState(receipt.customer_phone || '');
  const [message, setMessage] = useState('');
  const [printing, setPrinting] = useState(false);
  const text = receiptText(receipt, width);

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
    let number = phone.replace(/[^0-9]/g, '');
    if (number.startsWith('0')) number = '62' + number.slice(1);
    if (!/^[1-9][0-9]{7,14}$/.test(number)) {
      setMessage('Masukkan nomor WhatsApp yang valid.');
      return;
    }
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
      <label className="block text-xs font-semibold text-primary">Nomor WhatsApp
        <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="w-full mt-1 min-h-12 rounded-lg bg-surface-input border border-border px-3" />
      </label>
      <button disabled={!isOnline} onClick={sendWhatsApp} className="btn-secondary w-full min-h-12 justify-center">Kirim Struk WA</button>
      {message && <p role="status" className="text-sm text-on-surface">{message}</p>}
      <button onClick={onClose} className="btn-secondary w-full min-h-12 justify-center">Tutup</button>
    </section>
  </div>;
}
