import { describe, it, expect, vi } from 'vitest';
import { Discount } from '../types';

import { calculateTotals as calculateDiscountAndTotal, commissionForLine, validateShiftCashInput } from '../lib/posSales';
import { printBluetoothReceipt, receiptText } from '../lib/receiptPrinter';

describe('shift cash input', () => {
  it.each([
    ['0', 0],
    [' 341000 ', 341000],
    ['341000,5', 341000.5],
    ['9999999999.99', 9_999_999_999.99],
  ])('accepts %s', (input, amount) => {
    expect(validateShiftCashInput(input)).toEqual({ amount, error: null });
  });

  it.each(['-1', '1e10', '100.000', '12.3456', 'Rp 100000', '10000000000'])('rejects %s', (input) => {
    expect(validateShiftCashInput(input)).toEqual({ amount: null, error: expect.any(String) });
  });

  it('keeps an empty field distinct from a zero balance', () => {
    expect(validateShiftCashInput('')).toEqual({ amount: null, error: null });
  });
});

describe('POSTerminalView Discount & IDR Whole-Number Calculations', () => {
  // --- Dynamic Platinum Discount Mock ---
  const platinumDiscount: Discount = {
    id: 'd0000000-0000-0000-0000-000000000010',
    nama: 'Platinum Member 10%',
    tipe: 'percentage',
    nilai: 10,
    is_active: true,
  };

  // --- Dynamic Gold Discount Mock ---
  const goldDiscount: Discount = {
    id: 'd0000000-0000-0000-0000-000000000005',
    nama: 'Gold Member 5%',
    tipe: 'percentage',
    nilai: 5,
    is_active: true,
  };

  // --- Dynamic Nominal Discount Mock ---
  const nominalDiscount: Discount = {
    id: 'd0000000-0000-0000-0000-000000000002',
    nama: 'Nominal Coupon Rp 50.000',
    tipe: 'nominal',
    nilai: 50000,
    is_active: true,
  };

  it('should handle null discount states correctly and return whole numbers', () => {
    const subtotal = 350000.75;
    const result = calculateDiscountAndTotal(subtotal, null);
    
    expect(result.discountAmount).toBe(0);
    expect(result.grandTotal).toBe(350001); // 350000.75 rounds up to 350001
  });

  it('should calculate percentage discounts accurately for standard IDR amounts', () => {
    const subtotal = 200000; // Creambath Spa
    const result = calculateDiscountAndTotal(subtotal, platinumDiscount);
    
    expect(result.discountAmount).toBe(20000);
    expect(result.grandTotal).toBe(180000);
  });

  it('should calculate nominal discounts accurately', () => {
    const subtotal = 350000;
    const result = calculateDiscountAndTotal(subtotal, nominalDiscount);
    
    expect(result.discountAmount).toBe(50000);
    expect(result.grandTotal).toBe(300000);
  });

  it('should perform correct whole-number rounding to eliminate cents (Edge Case 1)', () => {
    // 5% of 355255 is 17762.75
    // 17762.75 should round to 17763
    const subtotal = 355255;
    const result = calculateDiscountAndTotal(subtotal, goldDiscount);

    expect(result.discountAmount).toBe(17763);
    expect(result.grandTotal).toBe(337492); // 355255 - 17763 = 337492
  });

  it('should perform correct whole-number rounding to eliminate cents (Edge Case 2)', () => {
    // 5% of 10.05 is 0.5025
    // 0.5025 should round to nearest integer which is 1 (if 0.5 rounds up) or 0 (if 0.5025 rounds down to 1 decimal, wait, to nearest integer it rounds to 1!)
    // Let's verify standard integer rounding math:
    // Math.round(0.5025) is 1.
    const subtotal = 10.05;
    const result = calculateDiscountAndTotal(subtotal, goldDiscount);

    expect(result.discountAmount).toBe(1); // Math.round(0.5025) rounds to 1
    expect(result.grandTotal).toBe(9); // 10.05 - 1 = 9.05, Math.round(9.05) is 9
  });

  it('applies a percentage to the rounded checkout subtotal, matching the database', () => {
    expect(calculateDiscountAndTotal(100.5, { ...goldDiscount, nilai: 50 })).toEqual({
      subtotal: 101, discountAmount: 51, grandTotal: 50,
    });
  });

  it('caps a nominal discount at the subtotal', () => {
    expect(calculateDiscountAndTotal(10000, nominalDiscount)).toMatchObject({ discountAmount: 10000, grandTotal: 0 });
  });

  it('should preserve integer precision for large IDR calculations', () => {
    const subtotal = 5850000; // Large Rupiah transaction
    const result = calculateDiscountAndTotal(subtotal, platinumDiscount);
    
    expect(result.discountAmount).toBe(585000);
    expect(result.grandTotal).toBe(5265000);
  });
});

it('uses net sale amounts for commission and sends both paper widths in ESC/POS packets', async () => {
  const item = {
    service_id: 'cut',
    service_name: 'Paket Potong Rambut dan Perawatan Kulit Kepala',
    barber_name: 'Kapster Dengan Nama yang Sangat Panjang',
    price_at_sale: 50000, quantity: 2, commission_rate: 25,
  };
  const receipt = { id: '078ba4bd-deb0-4933-b868-40e0c2db2140', created_at: '2026-12-23T01:00:00Z', discount_amount: 10000, total_amount: 90000,
    payment_method: 'Cash' as const, cash_received: 100000, status: 'Done' as const, items: [item] };

  expect(commissionForLine(item, receipt)).toBe(22500);
  const disconnect = vi.fn();
  const write = vi.fn(async (_chunk: Uint8Array) => {});
  const server = { getPrimaryServices: async () => [{ getCharacteristics: async () => [
    { properties: { write: true }, writeValueWithResponse: write },
  ] }], disconnect };

  vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => ({ gatt: { connect: async () => server } }) } });
  try {
    for (const width of [58, 80] as const) {
      write.mockClear();
      const text = receiptText(receipt, width);
      const columns = width === 58 ? 32 : 48;

      expect(text).toContain('-'.repeat(columns) + '\n');
      expect(text.split('\n').every(line => line.length <= columns)).toBe(true);
      expect(text).toMatch(/Kembalian +Rp 10\.000/);
      await printBluetoothReceipt(text);
      const chunks = write.mock.calls.map(([chunk]) => chunk);

      expect(chunks.every(chunk => chunk.byteLength <= 20)).toBe(true);
      const bytes = Buffer.concat(chunks);

      expect([...bytes.subarray(0, 2)]).toEqual([0x1b, 0x40]);
      expect(bytes.subarray(2).toString().replace(/\n/g, '')).toContain(receipt.id);
    }

    expect(disconnect).toHaveBeenCalledTimes(2);
    const message = receiptText(receipt);

    expect(message).toContain(item.service_name);
    expect(message).toContain('TOTAL: Rp 90.000');
    expect(message).toContain('Kembalian: Rp 10.000');
    expect(message).not.toMatch(/ {2,}|-{3,}/);
  } finally { vi.unstubAllGlobals(); }
});
