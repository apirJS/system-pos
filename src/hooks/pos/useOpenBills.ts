import { useEffect, useState } from 'react';
import { CartItem, Treatment, type RetailProduct } from '../../types';
import { getStorageAdapter } from '../../utils/storageEngine';
import type { CartDraft, OpenBill } from './cartDraft';

interface OpenBillsOptions {
  cashierId?: string;
  currentDraft: CartDraft;
  cartBackupKey: string;
  treatments: Treatment[];
  products: RetailProduct[];
  checkoutBusy: boolean;
  onHold: () => void;
  onResume: (draft: CartDraft) => void;
}

export function useOpenBills({ cashierId, currentDraft, cartBackupKey, treatments, products, checkoutBusy, onHold, onResume }: OpenBillsOptions) {
  const [openBills, setOpenBills] = useState<OpenBill[]>([]);
  const [billError, setBillError] = useState('');
  const [billBusy, setBillBusy] = useState(false);
  const billPrefix = `open-bill:${cashierId}:`;

  useEffect(() => {
    if (!cashierId) return;
    let disposed = false;
    const read = async () => {
      const db = await getStorageAdapter();
      const records = await db.getAll<{ id: string }>('SYNC_ENGINE_STATE');

      if (!disposed) setOpenBills(records.filter((record): record is OpenBill => record.id?.startsWith?.(billPrefix) &&
        'savedAt' in record && typeof record.savedAt === 'string' && 'cart' in record && Array.isArray(record.cart))
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
    };

    void read().catch(() => { if (!disposed) setBillError('Pesanan terbuka gagal dimuat.'); });

    return () => { disposed = true; };
  }, [billPrefix, cashierId]);

  const holdOrder = async () => {
    if (!cashierId || !currentDraft.cart.length || billBusy || checkoutBusy) return;
    setBillBusy(true);
    setBillError('');
    try {
      const bill: OpenBill = { ...currentDraft, id: billPrefix + crypto.randomUUID(), savedAt: new Date().toISOString() };
      const db = await getStorageAdapter();

      await db.put('SYNC_ENGINE_STATE', bill);
      setOpenBills(previous => [bill, ...previous]);
      onHold();
    } catch {
      setBillError('Pesanan belum tersimpan. Keranjang masih tersedia.');
    } finally {
      setBillBusy(false);
    }
  };

  const resumeOrder = async (bill: OpenBill) => {
    if (currentDraft.cart.length || billBusy) return;
    setBillBusy(true);
    setBillError('');
    try {
      const db = await getStorageAdapter();
      const transaction = db.transaction('SYNC_ENGINE_STATE', 'readwrite');
      const store = transaction.objectStore('SYNC_ENGINE_STATE');

      if (!await store.get(bill.id)) throw new Error('Pesanan sudah dibuka di tab lain.');
      const refreshed = bill.cart.map((line): CartItem => {
        if (line.treatment) return {
          quantity: line.quantity, lineId: line.lineId, barber_id: line.barber_id,
          treatment: treatments.find(row => row.id === line.treatment.id) ?? line.treatment
        };

        return { quantity: line.quantity, lineId: line.lineId, product: products.find(row => row.id === line.product.id) ?? line.product };
      });

      sessionStorage.setItem(cartBackupKey, JSON.stringify({ ...bill, cart: refreshed }));
      await store.delete(bill.id);
      await transaction.done;
      setOpenBills(previous => previous.filter(row => row.id !== bill.id));
      onResume({ ...bill, cart: refreshed });
    } catch (error) {
      setBillError(error instanceof Error ? error.message : 'Pesanan belum bisa dibuka.');
    } finally {
      setBillBusy(false);
    }
  };

  return { openBills, billBusy, billError, holdOrder, resumeOrder };
}
