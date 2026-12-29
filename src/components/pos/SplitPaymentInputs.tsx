import React from 'react';
import { paymentLabels, singlePaymentMethods } from '../../lib/posSales';
import { type SinglePaymentMethod } from '../../types';
import { CheckoutMoneyField } from './CheckoutMoneyField';

interface SplitPaymentInputsProps {
  split: Record<SinglePaymentMethod, string>;
  setSplit: React.Dispatch<React.SetStateAction<Record<SinglePaymentMethod, string>>>;
  splitError: string | null;
}

export default function SplitPaymentInputs({ split, setSplit, splitError }: SplitPaymentInputsProps) {
  return (
    <div className="space-y-2 px-4 pb-3">
      {singlePaymentMethods.map(method => <CheckoutMoneyField key={method} label={paymentLabels[method]} value={split[method]} onChange={value => setSplit(previous => ({ ...previous, [method]: value }))} />)}
      {splitError && <p role="status" className="text-xs text-danger">{splitError}</p>}
    </div>
  );
}
