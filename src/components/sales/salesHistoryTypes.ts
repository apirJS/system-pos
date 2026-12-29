import type { ReceiptData } from '../../lib/posSales';

export type DailyRefund = NonNullable<ReceiptData['refund']> & {
  sale_id: string;
  sale: Pick<ReceiptData, 'total_amount' | 'tip_amount' | 'tip_barber_id' | 'items'>;
};
