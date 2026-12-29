import type { CartItem } from '../../types';

export type CartDraft = {
  cart: CartItem[];
  selectedCustomerId: string;
  activeAppointmentId?: string;
  walkInId?: string;
  walkInName?: string;
  manualDiscount: string;
  tipInput: string;
  tipBarberId: string;
};

export type OpenBill = CartDraft & { id: string; savedAt: string };
