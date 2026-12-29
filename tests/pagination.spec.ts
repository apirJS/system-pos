import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { WalkIn } from '../src/views/WalkInView';

const now = new Date('2026-12-24T05:30:00Z');
const id = (index: number) => `a0000000-0000-0000-0000-${String(index).padStart(12, '0')}`;
const sequence = (index: number) => String(index + 1).padStart(2, '0');
const owner = { id: id(0), email: 'manager@fenina.com', username: 'manager', nama_lengkap: 'Owner Demo', role: 'Owner/Manager', is_active: true };
const customers = Array.from({ length: 12 }, (_, index) => ({
  id: id(100 + index),
  nama_lengkap: `Pelanggan ${sequence(index)}`,
  nomor_telepon: `08123456${String(index).padStart(4, '0')}`,
  membership_tier: index < 11 ? 'Silver' : 'Gold',
}));
const services = Array.from({ length: 11 }, (_, index) => ({
  id: id(200 + index), nama_layanan: `Layanan ${sequence(index)}`, harga_jual: 10000,
  duration_minutes: 30, kategori: 'Hair Cut', is_active: true, available_offline: true,
}));
const barbers = Array.from({ length: 11 }, (_, index) => ({
  id: id(300 + index), nama: `Kapster ${sequence(index)}`, is_active: true,
}));
const products = Array.from({ length: 10 }, (_, index) => ({
  id: id(400 + index), name: `Pomade ${sequence(index)}`, sku: `SKU-${sequence(index)}`, sell_price: 20000,
  stock: 20, category: 'Styling', updated_at: now.toISOString(),
}));
const shift = {
  id: id(500), cashier_id: owner.id, operator_name: owner.nama_lengkap, start_time: now.toISOString(),
  starting_cash: 0, expected_cash: 0, status: 'Open',
};
const sales = Array.from({ length: 11 }, (_, index) => ({
  id: id(600 + index),
  created_at: `2026-12-24T04:${59 - index}:00Z`,
  customer_name: `Pembeli ${sequence(index)}`,
  total_amount: 10000,
  discount_amount: 0,
  payment_method: 'Cash',
  status: 'Done',
  transaction_items: [{
    service_id: services[0].id, service_name: services[0].nama_layanan, barber_id: barbers[index].id,
    barber_name: barbers[index].nama, quantity: 1, price_at_sale: 10000, commission_rate: 20,
  }],
}));
const appointments = Array.from({ length: 8 }, (_, index) => ({
  id: id(700 + index),
  appointment_ts: `2026-12-24T${index < 7 ? '10' : '16'}:00:00+07:00`,
  barber_id: barbers[index].id,
  barbers: { nama: barbers[index].nama },
  customers: { nama_lengkap: `Reservasi ${sequence(index)}` },
  services: services[0],
}));

test.beforeEach(async ({ page, context }) => {
  await page.clock.setFixedTime(now);
  await page.setViewportSize({ width: 1440, height: 900 });
  let availableProducts = [...products];
  const walkIns = customers.map<WalkIn>((customer, index) => ({
    id: id(800 + index), customer_name: customer.nama_lengkap, service_id: services[0].id,
    barber_id: null, status: 'Waiting', created_at: now.toISOString(),
  }));

  await context.route('**/rest/v1/**', async route => {
    const url = new URL(route.request().url());
    const endpoint = url.pathname.split('/rest/v1/')[1];

    if (endpoint === 'products' && route.request().method() === 'PATCH') {
      const targetId = url.searchParams.get('id')?.slice(3);

      availableProducts = availableProducts.filter(product => product.id !== targetId);
      await route.fulfill({ json: { id: targetId } });

      return;
    }

    if (endpoint === 'walk_ins' && route.request().method() === 'POST') {
      const entry = route.request().postDataJSON() as WalkIn;
      const index = walkIns.findIndex(item => item.id === entry.id);

      if (index === -1) walkIns.push(entry);
      else walkIns[index] = entry;
      await route.fulfill({ status: 201 });

      return;
    }

    const responses: Record<string, unknown> = {
      'rpc/get_user_salt': [{ salt: '9f72b64d1f2e4a8b', is_active: true, role: owner.role }],
      'rpc/verify_user_credentials': [owner],
      customers, services, barbers, appointments,
      products: availableProducts,
      users: [owner],
      cash_shifts: [shift],
      transactions: sales,
      walk_ins: walkIns.filter(entry => entry.status === 'Waiting' || entry.status === 'In Progress'),
      sale_refunds: [{
        sale_id: id(900), created_at: now.toISOString(), amount: 5000, cash_amount: 5000, tip_amount: 0,
        reason: 'Layanan dibatalkan', sale: null,
      }],
    };

    await route.fulfill({ json: responses[endpoint] ?? [] });
  });
  await context.route('**/functions/v1/authenticate', route => route.fulfill({
    json: { user: owner, access_token: 'mock-access-token', expires_at: Math.floor(now.getTime() / 1000) + 3600 },
  }));
  await context.route('**/api/v1/telemetry', route => route.fulfill({ json: {} }));
  await page.goto('/', { waitUntil: 'commit' });
  await page.locator('#login-email').fill(owner.email);
  await page.locator('#login-password').fill('password123');
  await page.locator('#login-submit-btn').click();
  await expect(page.locator('#pos-terminal-view')).toBeVisible();
});

function pager(page: Page, label: string) {
  const navigation = page.getByRole('navigation', { name: `Paginasi ${label}`, exact: true });

  return {
    navigation,
    status: navigation.getByRole('status'),
    previous: navigation.getByRole('button', { name: 'Halaman sebelumnya' }),
    next: navigation.getByRole('button', { name: 'Halaman berikutnya' }),
  };
}

async function expectTableToFit(page: Page, table: Locator) {
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(table).toBeVisible();
    await expect.poll(() => table.evaluate(element => {
      const viewport = document.documentElement;
      const bounds = element.getBoundingClientRect();
      const controlsFit = [...element.querySelectorAll('button, select')].every(control => {
        const box = control.getBoundingClientRect();

        return box.width === 0 || box.height === 0 || (box.left >= bounds.left && box.right <= bounds.right + 1);
      });

      return viewport.scrollWidth === viewport.clientWidth && element.scrollWidth <= element.clientWidth + 1 && controlsFit;
    })).toBe(true);
  }
}

test('customer pagination fits each viewport and resets for search and membership filters', async ({ page }) => {
  await page.getByRole('button', { name: 'Basis Data Pelanggan', exact: true }).click();
  const customersTable = page.locator('#customer-db-view');
  const { navigation, status, previous, next } = pager(page, 'pelanggan');

  await expect(customersTable.locator('tbody tr')).toHaveCount(10);
  await expect(status).toContainText('1–10 dari 12');
  await expect(previous).toBeDisabled();
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(navigation).toBeVisible();
    await expect.poll(() => navigation.evaluate(element => {
      const viewportWidth = document.documentElement.clientWidth;
      const bounds = element.getBoundingClientRect();

      return bounds.left >= 0 && bounds.right <= viewportWidth
        && element.scrollWidth === element.clientWidth && document.documentElement.scrollWidth === viewportWidth;
    })).toBe(true);
  }

  await next.focus();
  await next.press('Enter');
  await expect(next).toBeDisabled();
  await expect(status).toContainText('11–12 dari 12');
  await expect(customersTable.getByText('Pelanggan 01', { exact: true })).toHaveCount(0);
  const search = customersTable.getByPlaceholder(/Cari pelanggan/);

  await search.fill('Pelanggan 01');
  await expect(customersTable.getByText('Pelanggan 01', { exact: true })).toBeVisible();
  await expect(navigation).toHaveCount(0);
  await search.clear();
  await expect(previous).toBeDisabled();
  await next.click();
  await customersTable.getByRole('combobox').selectOption('Silver');
  await expect(status).toContainText('1–10 dari 11');
});

test('deleting the last item on the last product page returns to a populated page', async ({ page }) => {
  await page.getByRole('button', { name: 'Produk Ritel', exact: true }).click();
  const { navigation, next } = pager(page, 'produk ritel');

  await next.click();
  await expect(page.getByText('Pomade 10', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hapus Pomade 10', exact: true }).click();
  await page.getByRole('button', { name: 'Hapus produk', exact: true }).click();
  await expect(navigation).toHaveCount(0);
  await expect(page.getByText('Pomade 01', { exact: true })).toBeVisible();
  await expect(page.getByText('Pomade 10', { exact: true })).toHaveCount(0);
});

test('transaction and refund tables keep their columns, row actions, and full CSV export', async ({ page }) => {
  await page.getByRole('button', { name: 'Riwayat Transaksi', exact: true }).click();
  const salesTable = page.getByRole('table', { name: 'Nota transaksi' });
  const refundTable = page.getByRole('table', { name: 'Refund harian' });
  const salesPager = pager(page, 'riwayat transaksi');
  const commissionPager = pager(page, 'komisi kapster');

  await expect(salesTable.getByRole('columnheader')).toHaveText(['Waktu WIB', 'No. nota', 'Pelanggan', 'Pembayaran', 'Total', 'Status', 'Aksi']);
  await expect(refundTable.getByRole('cell', { name: 'Layanan dibatalkan' })).toBeVisible();
  await expectTableToFit(page, salesTable);
  await salesPager.next.click();
  await expect(salesPager.status).toContainText('11 dari 11');
  const sale = salesTable.getByRole('row').filter({ hasText: 'Pembeli 11' });
  const actions = sale.getByRole('button', { name: 'Aksi nota Pembeli 11' });
  const popover = page.getByRole('group', { name: 'Aksi nota Pembeli 11' });

  await expect(sale.getByRole('cell', { name: 'Rp 10.000' })).toBeVisible();
  await expect(popover).toBeHidden();
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 568 });
    await actions.scrollIntoViewIfNeeded();
    await actions.press('Enter');
    await expect(popover).toBeInViewport({ ratio: 1 });
    const trigger = await actions.boundingBox();
    const panel = await popover.boundingBox();

    expect(Math.min(Math.abs(panel!.y - trigger!.y - trigger!.height), Math.abs(trigger!.y - panel!.y - panel!.height))).toBeLessThan(12);
    await popover.getByRole('button', { name: 'Lihat / Cetak' }).focus();
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(actions).toBeFocused();
  }

  await actions.click();
  await popover.getByRole('button', { name: 'Lihat / Cetak' }).click();
  const receipt = page.getByRole('dialog', { name: 'Nota transaksi' });

  await expect(receipt).toContainText('Pembeli 11');
  await receipt.getByRole('button', { name: 'Tutup struk' }).click();
  await actions.click();
  await popover.getByRole('button', { name: 'Void' }).click();
  const correction = page.getByRole('dialog', { name: /^Void/ });

  await expect(correction).toBeVisible();
  await correction.getByRole('button', { name: 'Batal', exact: true }).click();
  await expect(commissionPager.status).toContainText('1–10 dari 11');
  await commissionPager.next.click();
  await expect(page.getByText('Kapster 11', { exact: true })).toBeVisible();
  const downloaded = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Unduh Transaksi CSV' }).click();
  const csv = await readFile((await (await downloaded).path())!, 'utf8');

  expect(csv).toContain('Pembeli 01');
  expect(csv).toContain('Pembeli 11');
  expect(csv).toContain('Layanan dibatalkan');
  expect(csv.trimEnd().split('\r\n')).toHaveLength(13);
});

test('POS keeps the full cart total when paginating its catalog and cart lines', async ({ page }) => {
  const catalog = pager(page, 'layanan POS');

  await expect(catalog.status).toContainText('1–9 dari 11');
  for (const service of services.slice(0, 5)) {
    await page.getByRole('heading', { name: service.nama_layanan, exact: true }).click();
  }

  await catalog.next.click();
  await page.getByRole('heading', { name: 'Layanan 10', exact: true }).click();
  const cart = pager(page, 'keranjang');

  await expect(cart.status).toContainText('1–5 dari 6');
  await cart.next.click();
  await expect(page.getByRole('button', { name: 'Kurangi Layanan 10' })).toBeVisible();
  await expect(page.getByText('Grand Total').locator('..')).toContainText('Rp 60.000');
});

test('the walk-in table keeps queue positions and supports start, pay, and cancel from the row menu', async ({ page }) => {
  const walkIn = page.getByRole('button', { name: 'Antrean Walk-in', exact: true });

  await walkIn.click();
  const table = page.getByRole('table', { name: 'Daftar antrean walk-in' });

  await expect(table.getByRole('columnheader')).toHaveText(['No.', 'Tamu', 'Layanan', 'Status', 'Kapster', 'Aksi']);
  await expectTableToFit(page, table);
  await pager(page, 'antrean walk-in').next.click();
  const guest = table.getByRole('row').filter({ hasText: 'Pelanggan 11' });
  const actions = guest.getByRole('button', { name: 'Aksi antrean Pelanggan 11' });
  const popover = page.getByRole('group', { name: 'Aksi antrean Pelanggan 11' });
  const start = popover.getByRole('button', { name: 'Mulai' });

  await expect(guest.getByRole('cell', { name: '11', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: 'Pelanggan 01', exact: true })).toHaveCount(0);
  await actions.click();
  await expect(start).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();

  await page.setViewportSize({ width: 320, height: 568 });
  await guest.getByRole('combobox').selectOption(barbers[0].id);
  await actions.click();
  await expect(popover).toBeInViewport({ ratio: 1 });
  await start.click();
  await expect(popover).toBeHidden();
  await expect(guest.locator('td[data-label="Kapster"]')).toHaveText('Kapster 01');
  await expect(guest.locator('td[data-label="Status"]')).toHaveText('Sedang dilayani');
  await actions.click();
  await popover.getByRole('button', { name: 'Bayar' }).click();
  await expect(page.locator('#pos-terminal-view')).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await walkIn.click();
  await pager(page, 'antrean walk-in').next.click();
  await actions.click();
  await popover.getByRole('button', { name: 'Batalkan' }).click();
  await expect(guest).toHaveCount(0);
  await expect(table.getByRole('cell', { name: 'Pelanggan 12', exact: true })).toBeVisible();
});

test('calendar exposes later hours and busy days', async ({ page }) => {
  await page.getByRole('button', { name: 'Matriks Janji Temu', exact: true }).click();
  const hours = pager(page, 'jam jadwal harian');

  await expect(hours.status).toContainText('09:00–14:00 WIB');
  await hours.next.click();
  await expect(page.getByRole('button', { name: /Reservasi 08/ })).toBeVisible();
  await page.getByRole('button', { name: 'Agenda Minggu' }).click();
  const weekDay = page.getByRole('navigation', { name: /^Paginasi janji temu/ });

  await weekDay.getByRole('button', { name: 'Halaman berikutnya' }).click();
  await expect(page.getByRole('button', { name: /Reservasi 07/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Reservasi 01/ })).toHaveCount(0);
});
