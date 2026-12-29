import {
  Lock,
  Unlock
} from 'lucide-react';
import { useState } from 'react';
import { rupiah, validateShiftCashInput } from '../../lib/posSales';
import { clearActiveShift, safeAddToQueue } from '../../utils/storageEngine';
import type { DashboardViewProps } from './dashboardTypes';
import CloseShiftModal from '../pos/CloseShiftModal';

interface DashboardShiftProps {
  shiftSummary: NonNullable<DashboardViewProps['shiftSummary']>;
}

export default function DashboardShift({ shiftSummary }: DashboardShiftProps) {
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [actualCashInput, setActualCashInput] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);

  const { amount: actualCash, error: actualCashError } = validateShiftCashInput(actualCashInput);
  const calculatedVariance = actualCash === null ? null : actualCash - shiftSummary.expectedCash;
  const canConfirmCloseShift = confirmChecked && actualCash !== null;

  const handleConfirmCloseShift = async () => {
    if (!shiftSummary?.id || !canConfirmCloseShift) return;

    const payload = {
      id: shiftSummary.id,
      end_time: new Date().toISOString(),
      actual_cash: actualCash,
      expected_cash: shiftSummary.expectedCash,
      status: 'Closed'
    };

    try {
      // 1. Queue CLOSE_CASH_SHIFT mutation offline-safe
      await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });

      // 2. Clear local active shift cache
      await clearActiveShift();

      // 3. Close modal and clean up inputs
      setIsCloseShiftModalOpen(false);
      setActualCashInput('');
      setConfirmChecked(false);

      // 4. Dispatch shift update signals for hooks revalidation
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shift-updated'));
        window.dispatchEvent(new CustomEvent('pos-queue-updated'));
      }
    } catch (err) {
      console.error('Failed to close shift from dashboard:', err);
      alert('Gagal menutup shift. Silakan coba lagi.');
    }
  };

  return (
    <>
      <div className="bg-surface rounded-2xl p-4 sm:p-6 min-w-0 shadow-premium-md flex flex-col justify-between min-h-[220px]">
        <div>
          <h3 className="text-sm font-semibold text-on-surface mb-4 uppercase tracking-wider flex items-center gap-1.5">
            <Unlock className="w-4 h-4 text-primary-muted" />
            Shift Kasir Aktif
          </h3>
          {shiftSummary.shiftStatus === 'Open' ? (
            <div className="space-y-4 text-xs font-semibold text-on-surface">
              <div className="grid grid-cols-2 gap-3 border-y border-border-subtle py-3">
                <div>
                  <span className="text-[10px] font-bold text-muted-light uppercase tracking-wider block">Operator</span>
                  <span className="font-bold">{shiftSummary.operatorName}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-muted-light uppercase tracking-wider block">Modal Awal</span>
                  <span className="font-bold font-mono">Rp {shiftSummary.startingCash.toLocaleString('id-ID')}</span>
                </div>
              </div>

              <div className="flex justify-between items-center bg-surface-container p-3.5 rounded-xl border border-border-subtle">
                <div>
                  <span className="text-[9px] font-bold text-muted uppercase tracking-wider block">Laci Kas Ekspektasi</span>
                  <span className="text-sm font-bold text-primary font-mono">Rp {shiftSummary.expectedCash.toLocaleString('id-ID')}</span>
                </div>
                <button
                  onClick={() => {
                    setActualCashInput('');
                    setConfirmChecked(false);
                    setIsCloseShiftModalOpen(true);
                  }}
                  className="bg-primary text-on-solid hover:opacity-90 text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-xl transition-all shadow-premium-sm cursor-pointer"
                >
                  Tutup Shift
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-surface-container border border-dashed border-border-subtle p-6 rounded-xl text-center flex flex-col items-center justify-center gap-2">
              <Lock className="w-6 h-6 text-muted-light" />
              <p className="text-xs text-muted font-normal">Shift kasir saat ini ditutup.</p>
              <p className="text-[10px] text-muted-light">Silakan buka shift kasir di menu Terminal POS untuk melayani transaksi.</p>
            </div>
          )}
        </div>
      </div>

      {isCloseShiftModalOpen && (
        <CloseShiftModal
          amount={actualCashInput}
          onAmountChange={setActualCashInput}
          amountError={actualCashError}
          canConfirm={canConfirmCloseShift}
          onConfirm={handleConfirmCloseShift}
          onCancel={() => setIsCloseShiftModalOpen(false)}
          summary={(
            <dl className="space-y-2 rounded-xl border border-border-subtle bg-surface-container p-3 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-muted">Operator</dt>
                <dd className="font-bold wrap-anywhere">{shiftSummary.operatorName}</dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-muted">Modal Awal</dt>
                <dd className="font-mono font-bold">{rupiah(shiftSummary.startingCash)}</dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border-subtle pt-2">
                <dt className="text-muted">Ekspektasi Uang di Laci</dt>
                <dd className="font-mono font-bold text-primary">{rupiah(shiftSummary.expectedCash)}</dd>
              </div>
            </dl>
          )}
        >
          {calculatedVariance !== null && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border-subtle bg-surface-container p-3 text-xs font-bold">
              <span>Selisih</span>
              <span className={`font-mono ${calculatedVariance >= 0 ? 'text-success-strong' : 'text-danger'}`}>
                {calculatedVariance === 0 ? 'Sesuai (Rp 0)' :
                  calculatedVariance > 0 ? `Surplus +${rupiah(calculatedVariance)}` :
                    `Defisit -${rupiah(Math.abs(calculatedVariance))}`}
              </span>
            </div>
          )}
          <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-muted">
            <input
              type="checkbox"
              checked={confirmChecked}
              onChange={(e) => setConfirmChecked(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary"
            />
            Saya sudah menghitung uang tunai di laci dan mengonfirmasi jumlah di atas.
          </label>
        </CloseShiftModal>
      )}
    </>
  );
}
