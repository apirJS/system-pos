import { errorMessage } from './errorMessage';

export const TERMINAL_LOCK_KEY = 'auradesk-terminal-locked';
const ACCOUNTS_KEY = 'auradesk-terminal-pin-accounts';

export type TerminalAccount = { id: string; name: string; deviceKey: string };
export type TerminalAuthResult = { success: boolean; error?: string };

export function terminalAccounts(): TerminalAccount[] {
  try {
    const records: unknown = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]');

    return Array.isArray(records) ? records.filter((record: unknown): record is TerminalAccount =>
      !!record && typeof record === 'object' &&
      'id' in record && typeof record.id === 'string' &&
      'name' in record && typeof record.name === 'string' &&
      'deviceKey' in record && typeof record.deviceKey === 'string'
    ) : [];
  } catch {
    return [];
  }
}

export function rememberTerminalAccount(account: TerminalAccount) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([
    ...terminalAccounts().filter(previous => previous.id !== account.id), account,
  ]));
}

export async function terminalPinRequest(body:
  | { action: 'enroll_pin'; identifier: string; computedHash: string; pin: string; deviceKey?: string }
  | { action: 'pin_login'; deviceKey: string; pin: string }
): Promise<unknown> {
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL || ''}/functions/v1/authenticate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json();

  if (!response.ok) throw new Error(result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
    ? result.error : errorMessage(result, 'Kredensial belum bisa diperiksa.'));

  return result;
}
