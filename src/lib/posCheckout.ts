import type { Barber, CartItem, OfflineTransaction } from '../types';
import { getAuthenticatedSessionToken, getSessionCredentials, openSecureDB, safeAddToQueue } from '../utils/storageEngine';
import { completeSale, type ReceiptData } from './posSales';
import { cartItemDetails } from './retailProducts';

type PosSaleDetails = Omit<OfflineTransaction, 'id' | 'session_id' | 'created_at' | 'cart' | 'items'>;

export function createPosTransaction(cart: CartItem[], barbers: Barber[], details: PosSaleDetails): OfflineTransaction {
  const txId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const sessionId = crypto.randomUUID();

  const cartItems = cart.map(item => {
    const details = cartItemDetails(item);
    const barber = barbers.find(row => row.id === item.barber_id);

    return {
      service_id: item.treatment?.id,
      product_id: item.product?.id,
      nama_layanan: details.name,
      harga_jual: details.price,
      quantity: item.quantity,
      barber_id: item.barber_id,
      barber_name: barber?.nama,
      commission_rate: Number(barber?.commission_rate ?? 0),
    };
  });

  return {
    ...details,
    id: txId,
    session_id: sessionId,
    created_at: nowIso,
    cart: cartItems,
    items: cartItems.map(item => ({
      service_id: item.service_id,
      product_id: item.product_id,
      price_at_sale: item.harga_jual,
      quantity: item.quantity,
      barber_id: item.barber_id,
      commission_rate: item.commission_rate,
      service_name: item.service_id ? item.nama_layanan : undefined,
      product_name: item.product_id ? item.nama_layanan : undefined,
      barber_name: item.barber_name,
    }))
  };
}

interface SavePosSaleOptions {
  isOnline: boolean;
  hasRetailItems: boolean;
  onRefreshQueues: () => void;
  cartBackupKey: string;
}

export async function savePosSale(
  tx: OfflineTransaction,
  { isOnline, hasRetailItems, onRefreshQueues, cartBackupKey }: SavePosSaleOptions,
): Promise<ReceiptData> {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify({ ...tx, offline_media: undefined }));
  }

  let pending = true;
  const canSend = isOnline && getAuthenticatedSessionToken(await getSessionCredentials());

  if (hasRetailItems && !canSend) throw new Error('Sambungkan internet dan masuk kembali untuk menjual produk.');
  if (canSend) {
    const { supabase } = await import('./supabaseClient');
    let result;

    try {
      result = await completeSale(supabase, tx);
    } catch (err) {
      if (err && typeof err === 'object' && 'status' in err && err.status === 401) window.dispatchEvent(new CustomEvent('pos-server-session-required'));
      console.warn('Online checkout failed, queuing offline:', err);
    }

    if (result?.status === 401) window.dispatchEvent(new CustomEvent('pos-server-session-required'));
    if (result?.error && result.status >= 400 && result.status < 500 && ![401, 408, 429].includes(result.status)) {
      throw result.error;
    }

    pending = !result || Boolean(result.error);
  }

  if (pending) {
    await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
    onRefreshQueues();
  }

  sessionStorage.removeItem(cartBackupKey);
  const savedReceipt: ReceiptData = {
    id: tx.id, created_at: tx.created_at, total_amount: tx.total_amount, discount_amount: tx.discount_amount,
    payment_method: tx.payment_method, payment_parts: tx.payment_parts, manual_discount_amount: tx.manual_discount_amount,
    tip_amount: tx.tip_amount, tip_barber_id: tx.tip_barber_id, tip_barber_name: tx.tip_barber_name, cash_received: tx.cash_received, customer_name: tx.customer_name,
    customer_phone: tx.customer_phone, operator_name: tx.operator_name, status: 'Done', pending, items: tx.items,
  };

  try {
    const db = await openSecureDB();

    await db.put('LOCAL_TRANSACTION_CACHE', { ...savedReceipt, shift_id: tx.shift_id, walk_in_id: tx.walk_in_id });
    db.close();
  } catch (error) {
    console.warn('Checkout was saved but its local receipt cache is unavailable:', error);
  }

  return savedReceipt;
}
