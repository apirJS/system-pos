import { AlertCircle, Banknote } from 'lucide-react';
import type { useCashShift } from '../../hooks/pos/useCashShift';
import { NAME_MAX_LENGTH } from '../../lib/inputValidation';

interface ShiftOpeningFormProps {
  shift: Pick<ReturnType<typeof useCashShift>, 'operatorNameError' | 'operatorNameInput' | 'setOperatorNameInput' | 'startingCashError' | 'startingCashInput' | 'setStartingCashInput' | 'handleOpenShift' | 'isOpenShiftReady' | 'shiftError' | 'isOperatorNameValid'>;
}

export default function ShiftOpeningForm({ shift }: ShiftOpeningFormProps) {
  const { operatorNameError, operatorNameInput, setOperatorNameInput, startingCashError, startingCashInput,
    setStartingCashInput, handleOpenShift, isOpenShiftReady, shiftError, isOperatorNameValid } = shift;

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-2 sm:p-6 min-h-full max-w-7xl mx-auto w-full font-sans bg-background">
      <div className="max-w-md w-full bg-surface p-4 sm:p-8 rounded-3xl shadow-premium-lg border border-border text-center space-y-6">
        <div className="w-16 h-16 bg-secondary rounded-2xl flex items-center justify-center mx-auto text-on-solid mb-2 shadow-premium-brand">
          <Banknote className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-primary">Buka Shift Kasir</h2>
          <p className="text-xs text-muted font-medium leading-relaxed mt-2">
            Deklarasikan identitas kasir bertugas dan saldo kas awal laci sebelum melayani transaksi penjualan.
          </p>
        </div>

        {/* Cashier Name Input */}
        <div className="space-y-2 text-left">
          <label htmlFor="operator-name-input" className="text-[10px] font-bold uppercase tracking-wider text-neutral-strong">
            Nama Lengkap Kasir/Operator <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            id="operator-name-input"
            required
            aria-invalid={operatorNameError}
            aria-describedby={operatorNameError ? 'operator-name-error' : undefined}
            value={operatorNameInput}
            onChange={(e) => setOperatorNameInput(e.target.value)}
            placeholder="Masukkan nama operator..."
            className={`w-full bg-surface-hover border rounded-xl py-3.5 px-4 text-xs font-semibold text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/12 transition-all ${operatorNameError
                ? 'border-danger'
                : 'border-border'
              }`}
          />
          {operatorNameError && (
            <p id="operator-name-error" className="text-[10px] text-danger font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> Nama operator harus berisi 3–{NAME_MAX_LENGTH} karakter.
            </p>
          )}
        </div>

        {/* Saldo Awal Kas Input */}
        <div className="space-y-2 text-left">
          <label htmlFor="starting-cash-input" className="text-[10px] font-bold uppercase tracking-wider text-neutral-strong">Saldo Awal Kas Laci</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-secondary">Rp</span>
            <input
              type="text"
              inputMode="decimal"
              id="starting-cash-input"
              required
              aria-invalid={!!startingCashError}
              aria-describedby={startingCashError ? 'starting-cash-error' : undefined}
              value={startingCashInput}
              onChange={(e) => setStartingCashInput(e.target.value)}
              placeholder="0"
              className="w-full bg-surface-hover border border-border rounded-xl py-3.5 pl-10 pr-4 text-xs font-mono text-neutral-foreground focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/12 transition-all"
            />
          </div>
          {startingCashError && <p id="starting-cash-error" className="text-xs font-semibold text-danger">{startingCashError}</p>}
        </div>

        <button
          onClick={handleOpenShift}
          disabled={!isOpenShiftReady}
          id="open-shift-btn"
          className="w-full bg-secondary text-on-solid font-bold uppercase tracking-wider text-xs py-3.5 rounded-full hover:bg-primary shadow-premium-brand hover:shadow-premium-brand-hover hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-y-0 cursor-pointer"
        >
          Buka Shift &amp; Jualan
        </button>

        {shiftError && <p role="alert" className="text-xs font-semibold text-danger">{shiftError}</p>}

        {(!isOperatorNameValid || !startingCashInput.trim()) && (
          <p className="text-[9px] text-danger font-bold uppercase tracking-wider -mt-3">
            {!isOperatorNameValid ? 'Lengkapi nama operator kasir.' : 'Saldo laci wajib dideklarasikan.'}
          </p>
        )}
      </div>
    </div>
  );
}
