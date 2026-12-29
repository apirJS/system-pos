import type { Discount, OfflineTransaction, OfflineTransactionItem, PaymentMethod, PaymentParts, SinglePaymentMethod } from '../types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureTransactionCashShift } from '../utils/cashShiftSync';
import { getStorageAdapter, loadActiveShift } from '../utils/storageEngine';
import type { QueuedMutation } from '../utils/storageAdapter';
import { isInlineReceipt, uploadTransactionReceipt } from './transactionReceipt';

export const rupiah = (amount: number) => `Rp ${Number(amount).toLocaleString('id-ID')}`;

// POS amounts are stored as NUMERIC(12,2).
export const MAX_MONEY_AMOUNT = 9_999_999_999.99;

export function validateShiftCashInput(input: string, label = 'Saldo kas'): { amount: number | null; error: string | null } {
  const value = input.trim();

  if (!value) return { amount: null, error: null };
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) {
    return { amount: null, error: 'Gunakan angka positif atau nol, tanpa pemisah ribuan, dengan maksimal 2 angka desimal.' };
  }

  const amount = Number(value.replace(',', '.'));

  if (amount > MAX_MONEY_AMOUNT) {
    return { amount: null, error: `${label} maksimal ${rupiah(MAX_MONEY_AMOUNT)}.` };
  }

  return { amount, error: null };
}

export function calculateTotals(subtotal: number, discount: Discount | null) {
  const roundedSubtotal = Math.round(subtotal);
  const raw = discount ? (discount.tipe === 'percentage' ? roundedSubtotal * discount.nilai / 100 : discount.nilai) : 0;
  const discountAmount = Math.min(roundedSubtotal, Math.max(0, Math.round(raw)));

  return { subtotal: roundedSubtotal, discountAmount, grandTotal: roundedSubtotal - discountAmount };
}

export const paymentLabels: Record<PaymentMethod, string> = {
  Cash: 'Tunai', QRIS: 'QRIS', 'Bank Transfer': 'Transfer Bank', Split: 'Bayar campur',
};

export const singlePaymentMethods: SinglePaymentMethod[] = ['Cash', 'QRIS', 'Bank Transfer'];

type ShiftSale = PaymentSummary & { id: string; status: string; shift_id?: string };

type PaymentSummary = { payment_method?: PaymentMethod; payment_parts?: PaymentParts | null; total_amount?: number };

export function paymentShare(sale: PaymentSummary, method: SinglePaymentMethod) {
  return Number(sale.payment_method === 'Split'
    ? sale.payment_parts?.[method] ?? 0
    : sale.payment_method === method ? sale.total_amount ?? 0 : 0);
}

export function parseSplitPayment(inputs: Record<SinglePaymentMethod, string>, due: number) {
  const parts: PaymentParts = {};

  for (const method of singlePaymentMethods) {
    const { amount, error } = validateShiftCashInput(inputs[method], paymentLabels[method]);

    if (error) return { parts, error };
    if (amount) parts[method] = amount;
  }

  const values = Object.values(parts);

  if (values.length < 2) return { parts, error: 'Isi nominal untuk minimal dua metode pembayaran.' };
  const cents = values.reduce((sum, amount) => sum + Math.round(amount * 100), 0);

  return { parts, error: cents === Math.round(due * 100) ? '' : 'Jumlah bayar campur harus sama dengan total nota.' };
}

export async function completeSale(client: SupabaseClient, sale: OfflineTransaction, shiftConfirmed = false) {
  if (!shiftConfirmed) {
    const shift = await ensureTransactionCashShift(client, sale, loadActiveShift);

    if (shift.error) return shift;
  }

  const media = isInlineReceipt(sale.offline_media)
    ? await uploadTransactionReceipt(client, sale.id, sale.offline_media) : sale.offline_media;

  return client.rpc('complete_pos_sale', { sale: { ...sale, offline_media: media, cart: undefined, items: undefined, shift_opening: undefined }, lines: sale.items });
}

export type ReceiptData = {
  id: string; created_at: string; total_amount: number; discount_amount: number;
  payment_method: OfflineTransaction['payment_method']; cash_received?: number | null;
  payment_parts?: PaymentParts | null; manual_discount_amount?: number;
  tip_amount?: number; tip_barber_id?: string | null; tip_barber_name?: string | null;
  customer_name?: string | null; customer_phone?: string | null; operator_name?: string;
  offline_media?: string | null;
  refund?: { amount: number; cash_amount: number; tip_amount: number; reason: string; created_at: string } | null;
  status: 'Done' | 'Voided'; pending?: boolean; items: OfflineTransactionItem[];
};

export function commissionForLine(line: OfflineTransactionItem, sale: Pick<ReceiptData, 'items' | 'total_amount' | 'tip_amount'>) {
  const subtotal = sale.items.reduce((sum, item) => sum + item.price_at_sale * item.quantity, 0);
  const gross = line.price_at_sale * line.quantity;
  const net = subtotal > 0 ? gross * (Number(sale.total_amount) - Number(sale.tip_amount ?? 0)) / subtotal : 0;

  return Math.round(Math.max(0, net) * (line.commission_rate ?? 0) / 100);
}

export async function expectedShiftCash(client: SupabaseClient, shift: { id: string; starting_cash: number }, online: boolean) {
  const db = await getStorageAdapter();
  const key = `shift-sales:${shift.id}`;
  const cached = await db.get<{ rows: ShiftSale[]; outflow: number }>('SYNC_ENGINE_STATE', key);
  let rows = cached?.rows ?? [];
  let outflow = Number(cached?.outflow ?? 0);

  if (online) {
    const [salesResult, outflowResult] = await Promise.all([
      client.from('transactions').select('id,total_amount,status,payment_method,payment_parts').eq('shift_id', shift.id).overrideTypes<ShiftSale[], { merge: false }>(),
      client.rpc('drawer_outflow', { shift: shift.id }),
    ]);

    if (salesResult.error || outflowResult.error) throw salesResult.error || outflowResult.error;
    rows = salesResult.data ?? [];
    outflow = Number(outflowResult.data ?? 0);
    await db.put('SYNC_ENGINE_STATE', { id: key, rows, outflow });
  }

  const known = new Set(rows.map((row) => row.id));
  const pending = await db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE');
  const local = await db.getAll<ShiftSale>('LOCAL_TRANSACTION_CACHE');
  const sales: PaymentSummary[] = rows.filter((row) => row.status === 'Done');

  for (const item of pending) {
    if (item.type === 'CREATE_TRANSACTION' && !known.has(item.id) && item.metadata?.shift_id === shift.id) {
      sales.push(item.metadata);
      known.add(item.id);
    }
  }

  if (!online) {
    for (const item of local) {
      if (!known.has(item.id) && item.shift_id === shift.id && item.status === 'Done') {
        sales.push(item);
        known.add(item.id);
      }
    }
  }

  return Math.round((Number(shift.starting_cash) + sales.reduce((total, row) => total + paymentShare(row, 'Cash'), 0) - outflow) * 100) / 100;
}
