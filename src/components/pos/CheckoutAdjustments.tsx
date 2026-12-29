import { Barber } from '../../types';
import { CheckoutMoneyField } from './CheckoutMoneyField';

interface CheckoutAdjustmentsProps {
  manualError: string | null;
  tipError: string | null;
  manualDiscount: string;
  setManualDiscount: (value: string) => void;
  tipBarbers: Barber[];
  tipInput: string;
  setTipInput: (value: string) => void;
  tipAmount: number;
  tipBarberId: string;
  setTipBarberId: (value: string) => void;
}

export default function CheckoutAdjustments({ manualError, tipError, manualDiscount, setManualDiscount, tipBarbers, tipInput, setTipInput, tipAmount, tipBarberId, setTipBarberId }: CheckoutAdjustmentsProps) {
  return (
    <details open={manualError || tipError ? true : undefined} className="space-y-2">
      <summary className="cursor-pointer text-primary">Diskon manual dan tip</summary>
      <CheckoutMoneyField label="Diskon manual (Rp)" value={manualDiscount} onChange={setManualDiscount} />
      {manualError && <p role="alert" className="text-danger">{manualError}</p>}
      {tipBarbers.length > 0 && <CheckoutMoneyField label="Tip kapster (Rp)" value={tipInput} onChange={setTipInput} />}
      {tipAmount > 0 && tipBarbers.length > 1 && (
        <label className="block text-xs">
          Penerima tip
          <select value={tipBarberId} onChange={event => setTipBarberId(event.target.value)}
            className="block w-full min-h-12 rounded-lg border border-border bg-surface-input px-3">
            <option value="">Pilih kapster</option>
            {tipBarbers.map(barber => <option key={barber.id} value={barber.id}>{barber.nama}</option>)}
          </select>
        </label>
      )}
      {tipError && <p role="alert" className="text-danger">{tipError}</p>}
      {tipAmount > 0 && tipBarbers.length === 0 && <button type="button" className="btn-secondary" onClick={() => setTipInput('')}>Hapus tip</button>}
    </details>
  );
}
