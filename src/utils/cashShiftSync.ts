import type { SupabaseClient } from '@supabase/supabase-js';
import type { CashShift, OfflineTransaction } from '../types';

type ShiftWriteResult = { data: CashShift | null; error: { message: string; code?: string } | null; status: number };

type ShiftOpening = {
  id: string;
  cashier_id: string;
  operator_name?: string | null;
  starting_cash: number;
  expected_cash: number;
  start_time: string;
};

type ShiftClosing = {
  id: string;
  actual_cash: number;
  expected_cash: number;
  end_time: string;
};

export async function persistCashShiftOpening(client: SupabaseClient, shift: ShiftOpening): Promise<ShiftWriteResult> {
  const result: ShiftWriteResult = await client.from('cash_shifts').upsert({
    id: shift.id,
    cashier_id: shift.cashier_id,
    operator_name: shift.operator_name ?? null,
    starting_cash: shift.starting_cash,
    expected_cash: shift.expected_cash,
    status: 'Open',
    start_time: shift.start_time,
  }, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle();

  if (result.error || result.data) return result;

  // A retried opening must never reopen or overwrite an already closed shift.
  const existing: ShiftWriteResult = await client.from('cash_shifts').select('*').eq('id', shift.id).maybeSingle();

  if (existing.error) return existing;
  if (existing.data?.cashier_id === shift.cashier_id &&
      Number(existing.data.starting_cash) === Number(shift.starting_cash) &&
      Date.parse(existing.data.start_time) === Date.parse(shift.start_time)) return existing;

  return { data: null, error: { message: 'Shift opening was not confirmed or conflicts with an existing shift.' }, status: 409 };
}

export async function ensureTransactionCashShift(
  client: SupabaseClient,
  sale: Pick<OfflineTransaction, 'shift_id' | 'shift_opening' | 'processed_by'>,
  loadLocalShift: () => Promise<CashShift | null>,
) {
  if (!sale.shift_id) return { error: null, status: 200 };

  const existing = await client.from('cash_shifts').select('id').eq('id', sale.shift_id).maybeSingle();

  if (existing.error || existing.data) return existing;

  const matchesSale = (shift: CashShift | null | undefined): shift is CashShift & { start_time: string } =>
    !!shift && shift.id === sale.shift_id && shift.cashier_id === sale.processed_by && shift.status === 'Open' &&
    Number.isFinite(shift.starting_cash) && shift.starting_cash >= 0 &&
    !!shift.start_time && Number.isFinite(Date.parse(shift.start_time));

  // Older queued sales have no snapshot. Their active shift may still be in IndexedDB.
  const shift = matchesSale(sale.shift_opening) ? sale.shift_opening : await loadLocalShift();

  if (!matchesSale(shift)) {
    return {
      error: {
        code: '23503',
        message: 'Original cash shift is missing from cash_shifts and its opening details are unavailable locally.',
      },
      status: 409,
    };
  }

  return persistCashShiftOpening(client, { ...shift, expected_cash: shift.starting_cash });
}

export async function persistCashShiftClosing(client: SupabaseClient, shift: ShiftClosing): Promise<ShiftWriteResult> {
  const result: ShiftWriteResult = await client.from('cash_shifts').update({
    actual_cash: shift.actual_cash,
    expected_cash: shift.expected_cash,
    status: 'Closed',
    end_time: shift.end_time,
  }).eq('id', shift.id).eq('status', 'Open').select().maybeSingle();

  if (result.error || result.data) return result;

  const existing: ShiftWriteResult = await client.from('cash_shifts').select('*').eq('id', shift.id).maybeSingle();

  if (existing.error) return existing;
  if (!existing.data) {
    return { data: null, error: { message: 'Cash shift opening has not been synchronized.' }, status: 404 };
  }

  if (existing.data.status === 'Closed' &&
      Number(existing.data.actual_cash) === Number(shift.actual_cash) &&
      Date.parse(existing.data.end_time) === Date.parse(shift.end_time)) return existing;

  return { data: null, error: { message: 'Shift was already closed with different details.' }, status: 409 };
}
