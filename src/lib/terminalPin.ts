export const TERMINAL_LOCK_KEY = 'auradesk-terminal-locked';
const ACCOUNTS_KEY = 'auradesk-terminal-pin-accounts';

export type TerminalAccount = { id: string; name: string; deviceKey: string };
export type TerminalAuthResult = { success: boolean; error?: string };

export function terminalAccounts(): TerminalAccount[] {
  try {
    const records = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]');
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

export function rememberTerminalAccount(account: TerminalAccount) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([
    ...terminalAccounts().filter(previous => previous.id !== account.id), account,
  ]));
}

export async function terminalPinRequest(body: object) {
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL || ''}/functions/v1/authenticate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Kredensial belum bisa diperiksa.');
  return result;
}
