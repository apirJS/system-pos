import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function OwnerVoidPin({ isOnline, ownerId }: { isOnline: boolean; ownerId: string }) {
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  return <form className="card-premium p-4 space-y-3" onSubmit={async e => {
    e.preventDefault();
    if (pin !== confirmation) { setMessage('Konfirmasi PIN tidak cocok.'); return; }
    setLoading(true);
    try {
      const { error } = await supabase.rpc('set_owner_void_pin', { pin, approver_id: ownerId });
      setMessage(error?.message || 'PIN Owner berhasil disimpan.');
      if (!error) { setPin(''); setConfirmation(''); }
    } finally { setLoading(false); }
  }}>
    <h2 className="font-bold text-primary">PIN Owner untuk Void</h2>
    <label className="block text-sm">PIN enam digit<input type="password" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={pin} onChange={e => setPin(e.target.value)} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" /></label>
    <label className="block text-sm">Konfirmasi PIN<input type="password" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={confirmation} onChange={e => setConfirmation(e.target.value)} className="block w-full min-h-12 border border-border rounded-lg px-3 bg-surface-input" /></label>
    <button disabled={!isOnline || loading} className="btn-primary min-h-12">Simpan PIN</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
