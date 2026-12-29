import { useState } from 'react';
import { Lock, UserRound } from 'lucide-react';
import { isOwnerPin } from '../lib/inputValidation';
import { terminalAccounts, type TerminalAccount, type TerminalAuthResult } from '../lib/terminalPin';

const credentialClass = 'block min-h-12 w-full rounded-lg border border-border bg-surface-input px-3';

export function TerminalPinSettings({ configured, isOnline, onSave }: {
  configured: boolean;
  isOnline: boolean;
  onSave: (password: string, pin: string) => Promise<TerminalAuthResult>;
}) {
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  return (
    <form className="card-premium space-y-3 p-4" onSubmit={async event => {
      event.preventDefault();
      if (!isOnline || !password || !isOwnerPin(pin) || busy) return;
      setBusy(true);
      setNotice('');
      try {
        const result = await onSave(password, pin);

        setNotice(result.success ? 'PIN layar tersimpan pada browser ini.' : result.error || 'PIN belum tersimpan.');
      } finally {
        setPassword('');
        setPin('');
        setBusy(false);
      }
    }}>
      <h2 className="font-bold text-primary">PIN Layar Kasir</h2>
      <p className="text-sm text-muted">Atur PIN per akun pada browser ini. Kata sandi akun diperlukan untuk memasang atau mengganti PIN.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-sm">
          Kata sandi akun
          <input type="password" autoComplete="current-password" required value={password}
            onChange={event => setPassword(event.target.value)} className={credentialClass} />
        </label>
        <label className="block min-w-0 text-sm">
          PIN layar (6 angka)
          <input type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{6}" maxLength={6}
            value={pin} onChange={event => setPin(event.target.value)} className={credentialClass} />
        </label>
      </div>
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      {!isOnline && <p className="text-sm text-muted">Sambungkan internet untuk mengatur PIN.</p>}
      <button type="submit" className="btn-primary min-h-12 disabled:opacity-50"
        disabled={!password || !isOwnerPin(pin) || busy || !isOnline}>{configured ? 'Ganti PIN Layar' : 'Simpan PIN Layar'}</button>
    </form>
  );
}

export default function TerminalLock({ currentId, currentName, isOnline, onPin, onPassword }: {
  currentId: string;
  currentName: string;
  isOnline: boolean;
  onPin: (account: TerminalAccount, pin: string) => Promise<TerminalAuthResult>;
  onPassword: (password: string) => Promise<TerminalAuthResult>;
}) {
  const accounts = terminalAccounts();
  const [id, setId] = useState(currentId);
  const [usePassword, setUsePassword] = useState(!accounts.some(account => account.id === currentId));
  const [credential, setCredential] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = accounts.find(account => account.id === id);
  const allowed = usePassword ? !!credential : isOnline && !!selected && isOwnerPin(credential);
  const passwordMode = (next: boolean) => {
    setUsePassword(next);
    setCredential('');
    setNotice('');
  };

  return (
    <main className="fixed inset-0 z-100 grid place-items-center overflow-y-auto bg-background p-4">
      <form role="dialog" aria-modal="true" aria-labelledby="locked-title"
        className="card-premium w-full max-w-sm space-y-4 p-5" onSubmit={async event => {
          event.preventDefault();
          if (!allowed || busy) return;
          setBusy(true);
          setNotice('');
          try {
            const result = usePassword ? await onPassword(credential) : await onPin(selected, credential);

            if (!result.success) setNotice(result.error || 'Layar belum dapat dibuka.');
          } finally {
            setCredential('');
            setBusy(false);
          }
        }}>
        <h1 id="locked-title" className="flex items-center gap-2 text-xl font-bold text-primary"><Lock className="size-5" /> Layar Terkunci</h1>
        {!usePassword && <label className="block text-sm">
          Akun kasir
          <select value={id} onChange={event => { setId(event.target.value); setCredential(''); setNotice(''); }} className={credentialClass}>
            {!accounts.some(account => account.id === currentId) && <option value={currentId} disabled>{currentName}</option>}
            {accounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
          </select>
        </label>}
        {usePassword && <p className="flex items-center gap-2 text-sm text-muted"><UserRound className="size-4" />{currentName}</p>}
        <label className="block text-sm">
          {usePassword ? 'Kata sandi akun' : 'PIN layar'}
          <input autoFocus required type="password" inputMode={usePassword ? undefined : 'numeric'}
            autoComplete={usePassword ? 'current-password' : 'off'} maxLength={usePassword ? undefined : 6}
            pattern={usePassword ? undefined : '[0-9]{6}'} value={credential}
            onChange={event => setCredential(event.target.value)} className={credentialClass} />
        </label>
        {!isOnline && !usePassword && <p className="text-sm text-muted">Sambungkan internet untuk memakai PIN.</p>}
        {notice && <p role="alert" className="text-sm text-danger">{notice}</p>}
        <button type="submit" disabled={!allowed || busy} className="btn-primary min-h-12 w-full disabled:opacity-50">
          {usePassword || id === currentId ? 'Buka Layar' : 'Ganti Kasir'}
        </button>
        {accounts.length > 0 && <button type="button" className="btn-secondary min-h-12 w-full" disabled={busy}
          onClick={() => passwordMode(!usePassword)}>{usePassword ? 'Gunakan PIN' : 'Gunakan Kata Sandi Akun Ini'}</button>}
      </form>
    </main>
  );
}
