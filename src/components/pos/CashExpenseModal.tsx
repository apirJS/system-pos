import { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { expectedShiftCash, validateShiftCashInput } from '../../lib/posSales';
import type { CashShift } from '../../types';

export default function CashExpenseModal({ shift, isOnline, onClose, onSaved }: {
  shift: CashShift;
  isOnline: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [input, setInput] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { amount, error: amountError } = validateShiftCashInput(input, 'Kas keluar');

  const save = async () => {
    if (!isOnline || !amount || !reason.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await supabase.rpc('record_cash_expense', {
        expense_id: id, shift: shift.id, amount, reason: reason.trim(),
      });

      if (failure) throw new Error(failure.message);
      await expectedShiftCash(supabase, shift, true).catch(error => console.warn('Gagal menyegarkan kas lokal:', error));
      window.dispatchEvent(new Event('global-sync-complete'));
      window.dispatchEvent(new Event('shift-updated'));
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Kas keluar belum tersimpan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-inverse-surface/40 p-3">
      <form role="dialog" aria-modal="true" aria-labelledby="cash-expense-title"
        onSubmit={event => { event.preventDefault(); void save(); }}
        className="card-premium w-full max-w-sm space-y-3 p-4">
        <h2 id="cash-expense-title" className="font-bold text-primary">Catat Kas Keluar</h2>
        <label className="block text-sm">
          Nominal (Rp)
          <input required autoFocus value={input} onChange={event => setInput(event.target.value)}
            inputMode="decimal" placeholder="Contoh 25000" maxLength={14}
            className="block w-full min-h-12 rounded-lg border border-border bg-surface-input px-3" />
        </label>
        <label className="block text-sm">
          Alasan kas keluar
          <input required value={reason} onChange={event => setReason(event.target.value)} maxLength={200}
            placeholder="Contoh beli perlengkapan"
            className="block w-full min-h-12 rounded-lg border border-border bg-surface-input px-3" />
        </label>
        {(error || amountError || !isOnline) && <p role="alert" className="text-sm text-danger">
          {error || amountError || 'Sambungkan internet untuk mencatat kas keluar.'}
        </p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary min-h-12" disabled={busy} onClick={onClose}>Batal</button>
          <button type="submit" className="btn-primary min-h-12 disabled:opacity-50"
            disabled={busy || !isOnline || !amount || !reason.trim()}>Simpan Kas Keluar</button>
        </div>
      </form>
    </div>
  );
}
