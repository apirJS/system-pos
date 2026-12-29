import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isOwnerPin } from '../lib/inputValidation';

export default function OwnerVoidPin({ isOnline, ownerId }: { isOnline: boolean; ownerId: string }) {
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const pinValid = isOwnerPin(pin);
  const confirmationValid = isOwnerPin(confirmation) && confirmation === pin;
  const pinError = pin !== '' && !pinValid;
  const confirmationError = confirmation !== '' && !confirmationValid;
  const canSubmit = isOnline && !loading && pinValid && confirmationValid;

  return <form className="card-premium p-4 space-y-3" onSubmit={async e => {
    e.preventDefault();
    if (!canSubmit) return;
    setLoading(true);
    try {
      const { error } = await supabase.rpc('set_owner_void_pin', { pin, approver_id: ownerId });

      setMessage(error?.message || 'PIN Owner berhasil disimpan.');
      if (!error) { setPin(''); setConfirmation(''); }
    } finally { setLoading(false); }
  }}>
    <h2 className="font-bold text-primary">PIN Owner untuk Void dan Refund</h2>
    <label className="block text-sm">
      PIN enam digit
      <input type="password" inputMode="numeric" pattern="[0-9]{6}" required value={pin}
        placeholder="Buat PIN 6 digit"
        aria-invalid={pinError} aria-describedby={pinError ? 'owner-pin-error' : undefined}
        onChange={e => { setPin(e.target.value); setMessage(''); }}
        className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" />
    </label>
    {pinError && <p id="owner-pin-error" className="text-xs text-danger">PIN harus berisi tepat enam angka.</p>}
    <label className="block text-sm">
      Konfirmasi PIN
      <input type="password" inputMode="numeric" pattern="[0-9]{6}" required value={confirmation}
        placeholder="Ulangi PIN"
        aria-invalid={confirmationError} aria-describedby={confirmationError ? 'owner-pin-confirmation-error' : undefined}
        onChange={e => { setConfirmation(e.target.value); setMessage(''); }}
        className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" />
    </label>
    {confirmationError && <p id="owner-pin-confirmation-error" className="text-xs text-danger">Masukkan kembali PIN enam digit yang sama.</p>}
    <button disabled={!canSubmit} className="btn-primary min-h-12">Simpan PIN</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
