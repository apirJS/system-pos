import type { SupabaseClient } from '@supabase/supabase-js';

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

export async function persistCashShiftOpening(client: SupabaseClient, shift: ShiftOpening) {
  const result = await client.from('cash_shifts').upsert({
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
  const existing = await client.from('cash_shifts').select('*').eq('id', shift.id).maybeSingle();
  if (existing.error) return existing;
  if (existing.data?.cashier_id === shift.cashier_id &&
      Number(existing.data.starting_cash) === Number(shift.starting_cash) &&
      Date.parse(existing.data.start_time) === Date.parse(shift.start_time)) return existing;

  return { data: null, error: { message: 'Shift opening was not confirmed or conflicts with an existing shift.' }, status: 409 };
}

export async function persistCashShiftClosing(client: SupabaseClient, shift: ShiftClosing) {
  const result = await client.from('cash_shifts').update({
    actual_cash: shift.actual_cash,
    expected_cash: shift.expected_cash,
    status: 'Closed',
    end_time: shift.end_time,
  }).eq('id', shift.id).eq('status', 'Open').select().maybeSingle();

  if (result.error || result.data) return result;

  const existing = await client.from('cash_shifts').select('*').eq('id', shift.id).maybeSingle();
  if (existing.error) return existing;
  if (!existing.data) {
    return { data: null, error: { message: 'Cash shift opening has not been synchronized.' }, status: 404 };
  }

  if (existing.data.status === 'Closed' &&
      Number(existing.data.actual_cash) === Number(shift.actual_cash) &&
      Number(existing.data.expected_cash) === Number(shift.expected_cash) &&
      Date.parse(existing.data.end_time) === Date.parse(shift.end_time)) return existing;

  return { data: null, error: { message: 'Shift was already closed with different details.' }, status: 409 };
}
