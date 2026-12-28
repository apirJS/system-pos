import React from 'react';
import { Banknote, QrCode, CreditCard, Split } from 'lucide-react';

import type { PaymentMethod } from '../../types';

interface PaymentSelectorProps {
  paymentMethod: PaymentMethod;
  setPaymentMethod: (method: PaymentMethod) => void;
}

export default function PaymentSelector({
  paymentMethod,
  setPaymentMethod,
}: PaymentSelectorProps) {
  
  const paymentTabs: { id: PaymentMethod; label: string; icon: React.ReactNode }[] = [
    { id: 'Cash', label: 'Tunai', icon: <Banknote className="w-3.5 h-3.5" /> },
    { id: 'QRIS', label: 'QRIS', icon: <QrCode className="w-3.5 h-3.5" /> },
    { id: 'Bank Transfer', label: 'Transfer', icon: <CreditCard className="w-3.5 h-3.5" /> },
    { id: 'Split', label: 'Campur', icon: <Split className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="border-t border-border bg-surface-hover font-sans">
      <div className="px-4 pt-3 pb-1">
        <p className="text-[10px] font-bold uppercase tracking-widest text-secondary">Metode Pembayaran</p>
      </div>
      <div className="px-4 pb-3">
        <div className="bg-surface-dim rounded-xl p-1 border border-border grid grid-cols-2 sm:grid-cols-4 gap-1 relative">
          {paymentTabs.map((tab) => {
            const isActive = paymentMethod === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setPaymentMethod(tab.id)}
                className={`min-w-0 min-h-12 py-2 text-[10px] sm:text-xs font-bold uppercase rounded-lg transition-all duration-150 flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer border-none ${
                  isActive
                    ? 'bg-secondary shadow-premium-brand text-on-solid'
                    : 'bg-transparent text-muted-light hover:bg-surface/60 hover:text-primary'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
