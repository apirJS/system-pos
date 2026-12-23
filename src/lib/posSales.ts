import type { Discount, OfflineTransaction, OfflineTransactionItem } from '../types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureTransactionCashShift } from '../utils/cashShiftSync';
import { getStorageAdapter, loadActiveShift } from '../utils/storageEngine';
import { isInlineReceipt, uploadTransactionReceipt } from './transactionReceipt';
import { readBarberFields } from './barberFields';

export const rupiah = (amount: number) => `Rp ${Number(amount).toLocaleString('id-ID')}`;

export function calculateTotals(subtotal: number, discount: Discount | null) {
  const roundedSubtotal = Math.round(subtotal);
  const raw = discount ? (discount.tipe === 'percentage' ? subtotal * discount.nilai / 100 : discount.nilai) : 0;
  const discountAmount = Math.min(roundedSubtotal, Math.max(0, Math.round(raw)));
  return { subtotal: roundedSubtotal, discountAmount, grandTotal: roundedSubtotal - discountAmount };
}

export async function completeSale(client: SupabaseClient, sale: OfflineTransaction, shiftConfirmed = false) {
  if (!shiftConfirmed) {
    const shift = await ensureTransactionCashShift(client, sale, loadActiveShift);
    if (shift.error) return shift;
  }
  const media = isInlineReceipt(sale.offline_media)
    ? await uploadTransactionReceipt(client, sale.id, sale.offline_media) : sale.offline_media;
  return client.rpc('complete_pos_sale', { sale: { ...sale, offline_media: media, cart: undefined, items: undefined, shift_opening: undefined }, lines: sale.items.map(readBarberFields) });
}

export type ReceiptData = {
  id: string; created_at: string; total_amount: number; discount_amount: number;
  payment_method: OfflineTransaction['payment_method']; cash_received?: number | null;
  customer_name?: string | null; customer_phone?: string | null; operator_name?: string;
  status: 'Done' | 'Voided'; pending?: boolean; items: OfflineTransactionItem[];
};

export function commissionForLine(line: OfflineTransactionItem, sale: Pick<ReceiptData, 'items' | 'total_amount'>) {
  const subtotal = sale.items.reduce((sum, item) => sum + item.price_at_sale * item.quantity, 0);
  const gross = line.price_at_sale * line.quantity;
  const net = subtotal > 0 ? gross * sale.total_amount / subtotal : 0;
  return Math.round(Math.max(0, net) * (line.commission_rate ?? 0) / 100);
}

export function todayBounds() {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const start = new Date(`${day}T00:00:00+07:00`);
  return [start.toISOString(), new Date(start.getTime() + 86400000).toISOString()];
}

export async function expectedShiftCash(client: SupabaseClient, shift: { id: string; starting_cash: number }, online: boolean) {
  const db = await getStorageAdapter();
  const key = `shift-sales:${shift.id}`;
  let rows = (await db.get('SYNC_ENGINE_STATE', key))?.rows ?? [];
  if (online) {
    const { data, error } = await client.from('transactions').select('id,total_amount,status,payment_method').eq('shift_id', shift.id);
    if (!error && data) {
      rows = data;
      await db.put('SYNC_ENGINE_STATE', { id: key, rows });
    } else if (error) throw error;
  }
  const known = new Set(rows.map((row: any) => row.id));
  const pending = await db.getAll('OFFLINE_MUTATION_QUEUE');
  const local = await db.getAll('LOCAL_TRANSACTION_CACHE');
  const sales = rows.filter((row: any) => row.status === 'Done' && row.payment_method === 'Cash');
  for (const item of pending) {
    if (item.type === 'CREATE_TRANSACTION' && !known.has(item.id) && item.metadata?.shift_id === shift.id && item.metadata.payment_method === 'Cash') {
      sales.push({ total_amount: item.metadata.total_amount });
      known.add(item.id);
    }
  }
  if (!online) {
    for (const item of local) {
      if (!known.has(item.id) && item.shift_id === shift.id && item.payment_method === 'Cash' && item.status === 'Done') {
        sales.push(item);
        known.add(item.id);
      }
    }
  }
  return Number(shift.starting_cash) + sales.reduce((total: number, row: any) => total + Number(row.total_amount), 0);
}
