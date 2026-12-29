import { SHOP_NAME } from '../brand';
import { paymentLabels, paymentShare, rupiah, singlePaymentMethods, type ReceiptData } from './posSales';

export function receiptDetails(receipt: ReceiptData) {
  const subtotal = Math.round(receipt.items.reduce((sum, item) => sum + item.price_at_sale * item.quantity, 0));
  const cashDue = paymentShare(receipt, 'Cash');
  const received = Number(receipt.cash_received ?? cashDue);

  return {
    date: new Date(receipt.created_at).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }) + ' WIB',
    cashier: receipt.operator_name || '–',
    customer: receipt.customer_name || 'Walk-in',
    status: receipt.status === 'Voided' ? 'Transaksi dibatalkan'
      : receipt.refund ? 'Dana dikembalikan penuh'
      : receipt.pending ? 'Tercatat lokal · Menunggu sinkronisasi' : '',
    items: receipt.items.map(item => ({
      name: item.product_name || item.service_name || item.product_id || item.service_id,
      barber: item.barber_name,
      quantity: item.quantity,
      unitPrice: rupiah(item.price_at_sale),
      total: rupiah(item.quantity * item.price_at_sale),
    })),
    subtotal: rupiah(subtotal),
    discount: rupiah(receipt.discount_amount),
    total: rupiah(receipt.total_amount),
    payment: paymentLabels[receipt.payment_method],
    paymentParts: receipt.payment_method === 'Split' ? singlePaymentMethods.flatMap(method => {
      const amount = paymentShare(receipt, method);

      return amount > 0 ? [{ label: paymentLabels[method], value: rupiah(amount) }] : [];
    }) : [],
    tip: Number(receipt.tip_amount) > 0 ? {
      label: receipt.tip_barber_name ? `Tip · ${receipt.tip_barber_name}` : 'Tip kapster',
      value: rupiah(Number(receipt.tip_amount)),
    } : null,
    cash: (receipt.payment_method === 'Cash' || cashDue > 0)
      ? { received: rupiah(received), change: rupiah(Math.max(0, received - cashDue)) }
      : null,
  };
}

function wrapPrintLine(text: string, columns: number): string[] {
  const lines: string[] = [];
  let remaining = text.trim();

  while (remaining.length > columns) {
    const space = remaining.lastIndexOf(' ', columns);
    const end = space > 0 ? space : columns;

    lines.push(remaining.slice(0, end));
    remaining = remaining.slice(end).trimStart();
  }

  lines.push(remaining);

  return lines;
}

export function receiptText(receipt: ReceiptData, width?: 58 | 80) {
  const details = receiptDetails(receipt);
  const columns = width === 58 ? 32 : width === 80 ? 48 : null;
  const divider = columns ? '-'.repeat(columns) : '';
  const amountRow = (label: string, value: string) => {
    if (!columns) return [`${label}: ${value}`];
    const gap = columns - label.length - value.length;

    return gap > 0 ? [label + ' '.repeat(gap) + value] : [label, value.padStart(columns)];
  };

  const lines = [
    SHOP_NAME, 'STRUK PEMBAYARAN',
    ...(details.status ? [details.status] : []),
    details.date, `Kasir: ${details.cashier}`, `Pelanggan: ${details.customer}`, divider,
    ...details.items.flatMap(item => [
      item.name,
      ...(item.barber ? [`Kapster: ${item.barber}`] : []),
      ...amountRow(`${item.quantity} x ${item.unitPrice}`, item.total),
    ]),
    divider,
    ...amountRow('Subtotal', details.subtotal),
    ...amountRow('Diskon', details.discount),
    ...(details.tip ? amountRow(details.tip.label, details.tip.value) : []),
    ...amountRow('TOTAL', details.total),
    `Metode: ${details.payment}`,
    ...details.paymentParts.flatMap(part => amountRow(part.label, part.value)),
    ...(details.cash ? [
      ...amountRow('Uang diterima', details.cash.received),
      ...amountRow('Kembalian', details.cash.change),
    ] : []),
    '', `No. ${receipt.id}`, 'Terima kasih!',
  ];

  return (columns ? lines.flatMap(line => line.length > columns ? wrapPrintLine(line, columns) : line) : lines).join('\n');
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
