import { useState } from 'react';
import { isOwnerPin } from '../../lib/inputValidation';
import {
  rupiah,
  type ReceiptData
} from '../../lib/posSales';
import { supabase } from '../../lib/supabaseClient';

interface SaleCorrectionDialogProps {
  sale: ReceiptData;
  correction: 'void' | 'refund';
  isOnline: boolean;
  isToday: boolean;
  owner: boolean;
  refundShiftId: string | undefined;
  notice: string;
  setNotice: (notice: string) => void;
  onClose: () => void;
}

export default function SaleCorrectionDialog({ sale, correction, isOnline, isToday, owner, refundShiftId, notice, setNotice, onClose }: SaleCorrectionDialogProps) {
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');

  const [busy, setBusy] = useState(false);
  const voidReason = reason.trim();
  const isPinValid = isOwnerPin(pin);

  const canCorrect = isOnline && (correction === 'void' ? isToday : owner && !!refundShiftId)
    && !busy && !!voidReason && voidReason.length <= 200 && isPinValid;

  const confirmCorrection = async () => {
    if (!sale || !canCorrect) return;
    setBusy(true);
    setNotice('');
    try {
      const payload = { sale_id: sale.id, reason: voidReason, pin };
      const { data, error } = correction === 'refund'
        ? await supabase.rpc('refund_pos_sale', { ...payload, shift: refundShiftId })
        : await supabase.rpc('void_pos_sale', payload);

      if (error || data !== 'OK') throw new Error(error?.message || data);
      onClose();
      setNotice(correction === 'refund' ? 'Refund tercatat.' : 'Transaksi dibatalkan.');
      window.dispatchEvent(new CustomEvent('global-sync-complete'));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Koreksi gagal.');
    } finally {
      setPin('');
      setBusy(false);
    }
  };

  return (
    <div className='fixed inset-0 z-50 grid place-items-center bg-inverse-surface/40 p-3'>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void confirmCorrection();
        }}
        role='dialog' aria-modal='true' aria-labelledby='correction-title'
        className='max-h-[90dvh] overflow-y-auto w-full max-w-sm rounded-2xl bg-surface p-4 space-y-3'
      >
        <h2 id='correction-title' className='font-bold text-danger'>
          {correction === 'refund' ? 'Refund penuh' : 'Void'} {rupiah(sale.total_amount)}
        </h2>
        {correction === 'refund' && <p className='text-sm text-muted'>
          {refundShiftId ? 'Kembalikan dana sesuai metode pada nota, lalu catat di sini. Produk pada nota dikembalikan ke stok.'
            : 'Buka shift Owner di Terminal POS untuk mencatat refund.'}
        </p>}
        {notice && (
          <p role='alert' className='text-danger'>
            {notice}
          </p>
        )}
        <label className='block'>
          Alasan
          <input
            required
            maxLength={200}
            placeholder='Contoh: Salah pilih layanan'
            value={reason}
            aria-invalid={!!reason && !voidReason}
            aria-describedby={reason && !voidReason ? 'void-reason-error' : undefined}
            onChange={(e) => setReason(e.target.value)}
            className='w-full min-h-12 border border-border bg-surface-input rounded-lg px-3'
          />
        </label>
        {reason && !voidReason && <p id='void-reason-error' className='text-xs text-danger'>Masukkan alasan pembatalan transaksi.</p>}
        <label className='block'>
          PIN Owner
          <input
            required
            type='password'
            inputMode='numeric'
            pattern='[0-9]{6}'
            placeholder='Masukkan PIN 6 digit'
            value={pin}
            aria-invalid={!!pin && !isPinValid}
            aria-describedby={pin && !isPinValid ? 'void-pin-error' : undefined}
            onChange={(e) => setPin(e.target.value)}
            className='w-full min-h-12 border border-border bg-surface-input rounded-lg px-3'
          />
        </label>
        {pin && !isPinValid && <p id='void-pin-error' className='text-xs text-danger'>PIN Owner harus berisi 6 angka.</p>}
        <div className='flex gap-2'>
          <button
            type='button'
            className='btn-secondary min-h-12'
            onClick={onClose}
          >
            Batal
          </button>
          <button
            type='submit'
            disabled={!canCorrect}
            className='min-h-12 rounded-lg px-4 bg-danger text-on-solid disabled:opacity-50'
          >
            Konfirmasi {correction === 'refund' ? 'Refund' : 'Void'}
          </button>
        </div>
      </form>
    </div>
  );
}
