import { SHOP_NAME } from '../brand';
import { rupiah, type ReceiptData } from './posSales';

export function receiptText(receipt: ReceiptData, width: 58 | 80) {
  const columns = width === 58 ? 32 : 48;
  const subtotal = Math.round(receipt.items.reduce((sum, item) => sum + item.price_at_sale * item.quantity, 0));
  const received = receipt.cash_received ?? receipt.total_amount;
  const line = (label: string, value: string) => label + ' '.repeat(Math.max(1, columns - label.length - value.length)) + value;
  return [SHOP_NAME, 'NOTA KASIR', `No. ${receipt.id}`, new Date(receipt.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
    `Kasir: ${receipt.operator_name || '-'}`, `Pelanggan: ${receipt.customer_name || 'Walk-in'}`,
    ...(receipt.status === 'Voided' ? ['*** VOID ***'] : []), '-'.repeat(columns),
    ...receipt.items.flatMap(item => [item.service_name || item.service_id, ...(item.therapist_name ? [`Kapster: ${item.therapist_name}`] : []),
      line(`${item.quantity} x ${rupiah(item.price_at_sale)}`, rupiah(item.quantity * item.price_at_sale))]),
    '-'.repeat(columns), line('Subtotal', rupiah(subtotal)), line('Diskon', rupiah(receipt.discount_amount)), line('TOTAL', rupiah(receipt.total_amount)),
    `Metode: ${receipt.payment_method}`, ...(receipt.payment_method === 'Cash' ? [line('Tunai', rupiah(received)), line('Kembalian', rupiah(Math.max(0, received - receipt.total_amount)))] : []),
    '', 'Terima kasih!', ''].join('\n');
}

// Common ESC/POS BLE GATT service UUIDs for portable thermal printers.
const printerServices = ['000018f0-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455'];

type WritableCharacteristic = { properties: { write: boolean; writeWithoutResponse: boolean }; writeValueWithResponse(data: Uint8Array): Promise<void>; writeValueWithoutResponse(data: Uint8Array): Promise<void> };
type PrinterServer = { connected: boolean; disconnect(): void; connect(): Promise<PrinterServer>; getPrimaryServices(): Promise<{ getCharacteristics(): Promise<WritableCharacteristic[]> }[]> };
type PrinterBluetooth = { requestDevice(options: { filters: { services: string[] }[]; optionalServices: string[] }): Promise<{ gatt?: PrinterServer }> };

export async function printBluetoothReceipt(text: string) {
  const bluetooth = (navigator as Navigator & { bluetooth?: PrinterBluetooth }).bluetooth;
  if (!bluetooth) throw new Error('Bluetooth BLE membutuhkan browser yang mendukung Web Bluetooth (HTTPS atau localhost).');
  const device = await bluetooth.requestDevice({ filters: printerServices.map(service => ({ services: [service] })), optionalServices: printerServices });
  const server = await device.gatt?.connect();
  if (!server) throw new Error('Printer tidak dapat dihubungkan.');
  try {
    const services = await server.getPrimaryServices();
    const characteristics = (await Promise.all(services.map(service => service.getCharacteristics()))).flat();
    const writer = characteristics.find(c => c.properties.write || c.properties.writeWithoutResponse);
    if (!writer) throw new Error('Printer tidak menyediakan karakteristik tulis ESC/POS yang didukung.');
    const ascii = text.normalize('NFKD').replace(/[^\x20-\x7e\n]/g, '?');
    const bytes = new Uint8Array([0x1b, 0x40, ...new TextEncoder().encode(ascii), 0x0a, 0x0a, 0x0a]);
    for (let offset = 0; offset < bytes.length; offset += 20) {
      const chunk = bytes.slice(offset, offset + 20);
      if (writer.properties.write) await writer.writeValueWithResponse(chunk);
      else {
        await writer.writeValueWithoutResponse(chunk);
        await new Promise(resolve => setTimeout(resolve, 25));
      }
    }
  } finally { server.disconnect(); }
}
