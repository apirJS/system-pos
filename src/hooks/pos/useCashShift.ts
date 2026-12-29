import { useEffect, useRef, useState } from 'react';
import { NAME_MAX_LENGTH } from '../../lib/inputValidation';
import { expectedShiftCash, validateShiftCashInput } from '../../lib/posSales';
import { CashShift } from '../../types';
import { persistCashShiftClosing, persistCashShiftOpening } from '../../utils/cashShiftSync';
import type { QueuedMutation } from '../../utils/storageAdapter';
import { clearActiveShift, getStorageAdapter, loadActiveShift, safeAddToQueue, saveActiveShift } from '../../utils/storageEngine';

interface CashShiftOptions {
  cashierId?: string;
  hasCashierId: boolean;
  currentUser?: { id: string; email: string; nama_lengkap: string };
  isAuthReady: boolean;
  isOnline: boolean;
  onRefreshQueues: () => void;
}

export function useCashShift({ cashierId, hasCashierId, currentUser, isAuthReady, isOnline, onRefreshQueues }: CashShiftOptions) {
  const [activeShift, setActiveShift] = useState<CashShift | null>(null);
  const [isShiftLoading, setIsShiftLoading] = useState(true);
  const [isShiftSaving, setIsShiftSaving] = useState(false);
  const [shiftError, setShiftError] = useState<string | null>(null);
  const shiftRevision = useRef(0);

  const [startingCashInput, setStartingCashInput] = useState('');
  const [operatorNameInput, setOperatorNameInput] = useState('');
  const [actualCashInput, setActualCashInput] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseSaved, setExpenseSaved] = useState(false);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);

  // Restore activeShift from IndexedDB
  useEffect(() => {
    const restoreShiftFromIDB = async () => {
      try {
        const restored = await loadActiveShift();

        if (restored) {
          setActiveShift(restored);
        }
      } catch (err) {
        console.error('[ActiveShift] Failed to restore shift:', err);
      } finally {
        setIsShiftLoading(false);
      }
    };

    restoreShiftFromIDB();
  }, []);

  // Auto-fill operator name
  useEffect(() => {
    const name = currentUser?.nama_lengkap;

    if (name) {
      setOperatorNameInput((prev) => prev === '' ? name : prev);
    }
  }, [currentUser]);

  // Reconcile the local shift with the operator's open shift on the server.
  const fetchCashShifts = async () => {
    if (!isOnline || !currentUser?.id || isShiftSaving || isShiftLoading) return;
    const revision = shiftRevision.current;

    try {
      const db = await getStorageAdapter();
      const [pending, quarantined] = await Promise.all([
        db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE'),
        db.getAll<Pick<QueuedMutation, 'type'>>('QUARANTINED_MUTATIONS')
      ]);

      // A locally closed shift may remain open on the server until synchronization.
      if ([...pending, ...quarantined].some(item => item.type === 'CLOSE_CASH_SHIFT')) return;

      const { supabase } = await import('../../lib/supabaseClient');
      let query = supabase.from('cash_shifts').select('*');

      query = activeShift?.id
        ? query.eq('id', activeShift.id)
        : query.eq('cashier_id', currentUser.id).eq('status', 'Open').order('start_time', { ascending: false }).limit(1);
      const { data, error } = await query.maybeSingle();

      if (error) throw error;
      if (shiftRevision.current !== revision) return;

      if (data?.status === 'Closed') {
        await clearActiveShift();
        setActiveShift(null);
      } else if (data) {
        const shift = { ...data, operator_name: data.operator_name || currentUser.nama_lengkap } as CashShift;

        await saveActiveShift(shift);
        setActiveShift(shift);
      }
    } catch (err) {
      console.error('Failed to verify shift on server:', err);
    }
  };

  useEffect(() => {
    if (!isAuthReady) return;
    fetchCashShifts();
    window.addEventListener('global-sync-complete', fetchCashShifts);
    window.addEventListener('pwa-sync-complete', fetchCashShifts);

    return () => {
      window.removeEventListener('global-sync-complete', fetchCashShifts);
      window.removeEventListener('pwa-sync-complete', fetchCashShifts);
    };
  }, [isAuthReady, activeShift?.id, isOnline, isShiftLoading, isShiftSaving, currentUser?.id]);

  const operatorName = operatorNameInput.trim();
  const operatorNameLength = [...operatorName].length;
  const isOperatorNameValid = operatorNameLength >= 3 && operatorNameLength <= NAME_MAX_LENGTH;
  const operatorNameError = operatorNameInput.length > 0 && !isOperatorNameValid;
  const { amount: startingCash, error: startingCashError } = validateShiftCashInput(startingCashInput);
  const { amount: actualCash, error: actualCashError } = validateShiftCashInput(actualCashInput);
  const isOpenShiftReady = startingCash !== null && isOperatorNameValid && hasCashierId && isAuthReady && !isShiftSaving;
  const isCloseShiftReady = !!activeShift?.id && actualCash !== null && isAuthReady && !isShiftSaving;

  const handleOpenShift = async () => {
    if (!isOpenShiftReady || !cashierId) return;
    const payload = {
      id: crypto.randomUUID(),
      cashier_id: cashierId,
      operator_name: operatorName,
      starting_cash: startingCash,
      expected_cash: startingCash,
      status: 'Open' as const,
      start_time: new Date().toISOString(),
    };

    setIsShiftSaving(true);
    shiftRevision.current++;
    setShiftError(null);
    try {
      let saved = false;

      if (isOnline) {
        try {
          const { supabase } = await import('../../lib/supabaseClient');
          const { error } = await persistCashShiftOpening(supabase, payload);

          if (error) throw error;
          saved = true;
        } catch (err) {
          console.warn('Shift opening will be retried by synchronization:', err);
        }
      }

      if (!saved) {
        await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload });
        onRefreshQueues();
      }

      await saveActiveShift(payload);
      setActiveShift(payload);
      window.dispatchEvent(new CustomEvent('shift-updated'));
    } catch (err) {
      console.error('Could not save cash shift opening:', err);
      setShiftError('Gagal menyimpan shift. Coba kembali.');
    } finally {
      setIsShiftSaving(false);
    }
  };

  const handleCloseShift = async () => {
    if (!activeShift || !isCloseShiftReady) return;
    setIsShiftSaving(true);
    shiftRevision.current++;
    setShiftError(null);
    try {
      const { supabase } = await import('../../lib/supabaseClient');
      const expectedCash = await expectedShiftCash(supabase, activeShift, isOnline).catch(() => expectedShiftCash(supabase, activeShift, false));
      const payload = {
        id: activeShift.id,
        end_time: new Date().toISOString(),
        actual_cash: actualCash,
        expected_cash: expectedCash,
        status: 'Closed',
      };
      let saved = false;

      if (isOnline) {
        try {
          const db = await getStorageAdapter();
          const pending = await db.getAll<QueuedMutation>('OFFLINE_MUTATION_QUEUE');

          // Complete pending openings and transactions before closing a shift.
          if (!pending.some(item => ['CREATE_CASH_SHIFT', 'CREATE_TRANSACTION', 'UPDATE_TRANSACTION'].includes(item.type))) {
            const { error } = await persistCashShiftClosing(supabase, payload);

            if (error) throw error;
            saved = true;
          }
        } catch (err) {
          console.warn('Shift closing will be retried by synchronization:', err);
        }
      }

      if (!saved) {
        await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });
        onRefreshQueues();
      }

      await clearActiveShift();
      setActiveShift(null);
      setOperatorNameInput('');
      setActualCashInput('');
      setIsCloseShiftModalOpen(false);
      window.dispatchEvent(new CustomEvent('shift-updated'));
    } catch (err) {
      console.error('Could not save cash shift closing:', err);
      setShiftError('Gagal menutup shift. Coba kembali.');
    } finally {
      setIsShiftSaving(false);
    }
  };

  return {
    activeShift, isShiftLoading, expenseOpen, setExpenseOpen, expenseSaved, setExpenseSaved, isCloseShiftModalOpen,
    setIsCloseShiftModalOpen, actualCashInput, setActualCashInput, actualCashError, shiftError, isCloseShiftReady, handleCloseShift,
    startingCashInput, setStartingCashInput, operatorNameInput, setOperatorNameInput, isOperatorNameValid, operatorNameError,
    startingCashError, isOpenShiftReady, handleOpenShift
  };
}
