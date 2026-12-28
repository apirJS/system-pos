import { useId, type ReactNode } from 'react';
import { Banknote, X } from 'lucide-react';

interface CloseShiftModalProps {
  amount: string;
  onAmountChange: (amount: string) => void;
  amountError: string | null;
  submitError?: string | null;
  canConfirm: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  summary?: ReactNode;
  children?: ReactNode;
}

export default function CloseShiftModal({
  amount,
  onAmountChange,
  amountError,
  submitError,
  canConfirm,
  onConfirm,
  onCancel,
  summary,
  children,
}: CloseShiftModalProps) {
  const id = useId();

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-inverse-surface/40 backdrop-blur-md" onClick={onCancel} aria-hidden="true" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        className="relative w-full min-w-0 max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl border border-border-subtle bg-surface p-4 text-on-surface shadow-overlay sm:p-6"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border-subtle pb-3">
          <h2 id={`${id}-title`} className="flex items-center gap-2 text-base font-bold">
            <Banknote className="size-5 shrink-0 text-primary-muted" aria-hidden="true" />
            Tutup Shift
          </h2>
          <button
            type="button"
            aria-label="Tutup dialog"
            onClick={onCancel}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-container hover:text-on-surface"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-4 py-4">
          <p id={`${id}-description`} className="text-sm text-muted">
            Masukkan jumlah uang tunai yang ada di laci kasir.
          </p>
          {summary}
          <div className="space-y-1.5">
            <label htmlFor={`${id}-amount`} className="block text-xs font-bold text-on-surface">Uang Tunai Fisik di Laci</label>
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-bold text-muted">Rp</span>
              <input
                id={`${id}-amount`}
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => onAmountChange(e.target.value)}
                placeholder="0"
                aria-invalid={!!amountError}
                aria-describedby={amountError ? `${id}-amount-error` : undefined}
                className="input-focus min-h-11 w-full rounded-xl border border-border-subtle bg-surface-container py-2 pl-10 pr-3.5 font-mono text-sm font-semibold text-on-surface aria-invalid:border-danger-border"
              />
            </div>
            {amountError && <p id={`${id}-amount-error`} className="text-xs font-semibold text-danger">{amountError}</p>}
          </div>
          {children}
          {submitError && <p role="alert" className="text-xs font-semibold text-danger">{submitError}</p>}
        </div>

        <footer className="grid grid-cols-1 gap-2 border-t border-border-subtle pt-4 min-[360px]:grid-cols-2">
          <button type="button" onClick={onCancel} className="btn-secondary min-h-11 justify-center">Batal</button>
          <button type="button" onClick={onConfirm} disabled={!canConfirm} className="btn-primary min-h-11 justify-center">Tutup Shift</button>
        </footer>
      </section>
    </div>
  );
}
