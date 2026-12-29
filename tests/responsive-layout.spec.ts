import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { dehydrate, QueryClient } from '@tanstack/react-query';

const owner = {
  id: 'd0000000-0000-0000-0000-000000000002',
  email: 'manager@fenina.com',
  username: 'manager',
  nama_lengkap: 'Fenina Owner Manager',
  role: 'Owner/Manager',
  is_active: true,
};

const service = {
  id: '11111111-1111-1111-1111-111111111111',
  nama_layanan: 'Signature Hair Spa',
  harga_jual: 150000,
  kategori: 'Hair Care',
  description: 'Perawatan rambut dan kulit kepala',
  duration_minutes: 60,
  available_offline: true,
  is_active: true,
};

const barbers = [
  { id: 'db000000-0000-0000-0000-000000000001', nama: 'Demo Barber', is_active: true },
  { id: 'db000000-0000-0000-0000-000000000002', nama: 'Demo Barber Dua', is_active: true },
  { id: 'db000000-0000-0000-0000-000000000003', nama: 'Demo Barber Tiga', is_active: true },
  { id: 'db000000-0000-0000-0000-000000000004', nama: 'Demo Barber Empat', is_active: true },
];

const bookings = [
  { time: '10:00', customer: 'Arya Pratama Rahardian Pelanggan Barbershop', treatment: 'Paket Signature Cut, Shave dan Perawatan Kulit Kepala' },
  { time: '10:30', customer: 'Dian Setiawan', treatment: 'Cukur Janggut Handuk Hangat' },
  { time: '11:00', customer: 'Bayu Kusuma', treatment: 'Skin Fade Premium' },
];
const laterBooking = { time: '10:00', customer: 'Pelanggan Besok', treatment: 'Cukur Janggut' };
const browserTime = new Date('2026-12-23T18:10:00Z');

const shift = {
  id: '33333333-3333-3333-3333-333333333333',
  cashier_id: owner.id,
  operator_name: owner.nama_lengkap,
  start_time: new Date().toISOString(),
  starting_cash: 100000,
  expected_cash: 100000,
  status: 'Open',
};

test.use({ timezoneId: 'UTC' });

test.beforeEach(async ({ page, context }) => {
  await page.clock.setFixedTime(browserTime);
  await context.route('**/rest/v1/**', async route => {
    const endpoint = new URL(route.request().url()).pathname.split('/rest/v1/')[1];
    const responses: Record<string, unknown> = {
      'rpc/get_user_salt': [{ salt: '9f72b64d1f2e4a8b', is_active: true, role: owner.role }],
      'rpc/verify_user_credentials': [owner],
      services: [service],
      users: [owner],
      cash_shifts: [shift],
      customers: [{
        id: '00000000-0000-0000-0000-000000000000',
        nama_lengkap: 'Walk-in Customer/Guest',
        nomor_telepon: '000000000000',
        membership_tier: 'Silver',
        total_omset: 0,
        total_kunjungan: 0,
      }],
      barbers,
      appointments: [...bookings, laterBooking].map((booking, index) => ({
        id: `40000000-0000-0000-0000-00000000000${index}`,
        appointment_ts: `2026-12-${index < bookings.length ? '24' : '25'}T${booking.time}:00+07:00`,
        barber_id: barbers[0].id,
        barbers: { nama: barbers[0].nama },
        customers: { nama_lengkap: booking.customer },
        services: { id: service.id, nama_layanan: booking.treatment, duration_minutes: 30 },
      })),
    };

    await route.fulfill({ json: responses[endpoint] ?? [] });
  });
  await context.route('**/functions/v1/authenticate', route => route.fulfill({ json: {
    user: owner,
    access_token: 'mock-access-token',
    expires_at: Math.floor(browserTime.getTime() / 1000) + 3600,
  } }));
  await context.route('**/api/v1/telemetry', route => route.fulfill({ json: {} }));
  await page.goto('/');
  await expect(page.locator('#login-view')).toBeVisible();
});

async function loginWithMockProfile(page: Page) {
  await page.locator('#login-email').fill(owner.email);
  await page.locator('#login-password').fill('password123');
  await page.locator('#login-submit-btn').click();
  await expect(page.locator('#pos-terminal-view')).toBeVisible();
}

async function expectViewportFit(page: Page) {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const outside = [...document.querySelectorAll<HTMLElement>('main, main *, #login-view input, #login-view button')]
      .filter(element => {
        if (!(element instanceof HTMLElement) || element.closest('thead')?.getBoundingClientRect().width === 1) return false;
        const rect = element.getBoundingClientRect();

        if (!rect.width || !rect.height || getComputedStyle(element).visibility === 'hidden') return false;

        return rect.right > width + 1 || rect.left < -1;
      })
      .map(element => `${element.tagName} ${element.className}`);
    const workspace = document.querySelector('main > div:last-child');

    return { page: document.documentElement.scrollWidth - width, workspace: workspace ? workspace.scrollWidth - workspace.clientWidth : 0, outside };
  });

  expect(overflow).toEqual({ page: 0, workspace: 0, outside: [] });
}

test('opens the dashboard with a sales cache from before refunds', async ({ page }) => {
  const client = new QueryClient();

  client.setQueryData(['dashboard-sales', '2026-12-23T17:00:00.000Z'], {
    rawTxs: [],
    recentTransactionIds: [],
    serverRevenue: [],
    count: 0,
    sum: 0,
    yesterdayCount: 0,
    yesterdaySum: 0,
    serviceCounts: {},
  }, { updatedAt: browserTime.getTime() });

  await page.evaluate(snapshot => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('fsrms-query-cache', 1);

    request.onupgradeneeded = () => { request.result.createObjectStore('query-cache'); };

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('query-cache', 'readwrite');

      tx.oncomplete = () => { db.close(); resolve(); };

      tx.onabort = () => { db.close(); reject(tx.error); };

      tx.objectStore('query-cache').put(snapshot, 'client-state');
    };
  }), { clientState: dehydrate(client), timestamp: browserTime.getTime(), buster: '' });
  client.clear();

  const errors: string[] = [];

  page.on('pageerror', error => errors.push(error.message));
  await page.reload();
  await loginWithMockProfile(page);
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Grafik Pendapatan' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('populated revenue chart keeps its controls and labels readable and exports the selected period', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/rest/v1/v_daily_revenue?*', route => route.fulfill({
    json: ['07', '08', '09', '10', '11', '12'].map((month, index) => ({
      date: `2026-${month}-24`,
      total: (index + 1) * 1_000_000,
    })),
  }));
  await loginWithMockProfile(page);
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();

  const card = page.getByRole('region', { name: 'Grafik Pendapatan' });
  const periods = card.getByRole('group', { name: 'Periode pendapatan' });
  const csv = card.getByRole('button', { name: 'Unduh pendapatan CSV' });
  const heading = card.getByRole('heading', { name: 'Grafik Pendapatan' });
  const chart = card.getByRole('group', { name: 'Grafik pendapatan dalam rupiah' });
  const month = periods.getByRole('button', { name: 'Bulan' });

  await month.click();
  await expect(month).toHaveAttribute('aria-pressed', 'true');
  await expect(card.getByText('Tren: Meningkat')).toBeVisible();
  await expect(csv).toBeEnabled();
  const desktopPeriods = await periods.boundingBox();
  const desktopCsv = await csv.boundingBox();

  expect(desktopPeriods!.x + desktopPeriods!.width).toBeLessThanOrEqual(desktopCsv!.x);
  expect(Math.abs(desktopPeriods!.y - desktopCsv!.y)).toBeLessThan(4);

  for (const width of [320, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(chart).toBeVisible();
    await expectViewportFit(page);
    await expect.poll(() => chart.evaluate(element => {
      const plot = element.getBoundingClientRect();
      const labels = [...element.querySelectorAll('text')].map(label => label.getBoundingClientRect());
      const horizontal = [...element.querySelectorAll('text[text-anchor="middle"]')].map(label => label.getBoundingClientRect());
      const fits = labels.every(rect => rect.left >= plot.left && rect.right <= plot.right
        && rect.top >= plot.top && rect.bottom <= plot.bottom);
      const spaced = horizontal.every((rect, index) => index === 0 || rect.left >= horizontal[index - 1].right + 4);

      return fits && spaced;
    }), { message: `Chart labels fit without overlapping at ${width}px` }).toBe(true);

    if (width === 320) {
      const phonePeriods = await periods.boundingBox();
      const phoneTitle = await heading.boundingBox();

      expect(phonePeriods!.y).toBeGreaterThanOrEqual(phoneTitle!.y + phoneTitle!.height);
    }
  }

  const december = chart.getByRole('img', { name: /Des '26.*6\.000\.000/ });

  await december.focus();
  await expect(december.locator('foreignObject')).toHaveCSS('opacity', '1');
  const downloadPromise = page.waitForEvent('download');

  await csv.click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('pendapatan-bulanan-2026-12-24.csv');
  expect(await readFile(await download.path(), 'utf8')).toContain(`"Des '26",6000000`);
});

test('checkout validates tender and optional customer capture', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('fsrms_feature_flags', JSON.stringify({ CHECKOUT_V2_ENABLED: true })));
  await loginWithMockProfile(page);
  await page.getByText(service.nama_layanan, { exact: true }).first().click();
  await page.getByRole('combobox', { name: `Kapster untuk ${service.nama_layanan}` }).selectOption(barbers[0].id);

  const checkout = page.locator('#checkout-btn');
  const cash = page.getByLabel('Uang diterima', { exact: true });

  await cash.fill('10000000000');
  await expect(cash).toHaveAttribute('aria-invalid', 'true');
  await expect(checkout).toBeDisabled();
  await cash.fill('150001,50');
  await expect(checkout).toBeEnabled();
  await checkout.click();

  const name = page.getByLabel('Nama Pelanggan', { exact: true });
  const phone = page.locator('#capture-customer-wa');
  const save = page.locator('#capture-save-btn');

  await name.fill('x'.repeat(151));
  await phone.fill('abc081234567890');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await expect(save).toBeDisabled();
  await name.fill('Raka Putra');
  await phone.fill('0812-3456-7890');
  await expect(save).toBeEnabled();
  await page.locator('#capture-skip-btn').click();
  await expect(page.locator('#thermal-receipt-area')).toContainText('Pelanggan: Walk-in');
});

for (const role of ['Owner/Manager', 'Kasir/Front Desk']) {
  test(`navigation groups and destinations are available for ${role}`, async ({ page }) => {
    await page.route('**/rest/v1/rpc/verify_user_credentials', route =>
      route.fulfill({ json: [{ ...owner, role }] }),
    );
    await page.setViewportSize({ width: 1440, height: 800 });
    await loginWithMockProfile(page);

    const sidebar = page.getByRole('navigation', { name: 'Navigasi utama' });
    const assertGroups = async (navigation: typeof sidebar, mobile = false) => {
      await expect(navigation.getByRole('group')).toHaveCount(4);
      await expect(navigation.getByRole('group', { name: 'Penjualan' })
        .getByRole('button', { name: 'Riwayat Transaksi' })).toBeVisible();
      await expect(navigation.getByRole('group', { name: 'Pelanggan & Jadwal' })
        .getByRole('button', { name: 'Antrean Walk-in' })).toBeVisible();
      await expect(navigation.getByRole('group', { name: 'Katalog' })
        .getByRole('button', { name: 'Produk Ritel' })).toBeVisible();
      const management = navigation.getByRole('group', { name: 'Pengelolaan' });

      await expect(management.getByRole('button', { name: mobile ? 'Pengaturan' : 'Pengaturan & Sinkronisasi', exact: true })).toBeVisible();
      const ownerCount = role === 'Owner/Manager' ? 1 : 0;

      await expect(navigation.getByRole('button', { name: 'Dashboard' })).toHaveCount(ownerCount);
      await expect(management.getByRole('button', { name: mobile ? 'Manajemen Staf' : 'Manajemen Pengguna' })).toHaveCount(ownerCount);
    };

    await assertGroups(sidebar);
    const products = sidebar.getByRole('button', { name: 'Produk Ritel' });

    await products.click();
    await expect(page.locator('#retail-products-view')).toBeVisible();
    await expect(products).toHaveAttribute('aria-current', 'page');

    await page.setViewportSize({ width: 1024, height: 600 });
    await expect(sidebar.getByRole('heading', { name: 'Katalog' })).toBeHidden();
    await expect(products).toBeVisible();

    await page.setViewportSize({ width: 320, height: 660 });
    const more = page.getByRole('button', { name: 'Lainnya' });

    await more.click();
    const drawer = page.getByRole('navigation', { name: 'Menu lainnya' });

    await assertGroups(drawer, true);
    await expect(drawer.getByRole('button', { name: 'Produk Ritel' })).toHaveAttribute('aria-current', 'page');
    await expect(drawer.getByRole('button', { name: 'Terminal POS' })).toHaveCount(0);
    await drawer.getByRole('button', { name: 'Riwayat Transaksi' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Riwayat Transaksi', exact: true })).toBeVisible();
  });
}

test('owner pages and checkout fit phones, tablets and desktop', async ({ page }) => {
  test.setTimeout(90_000);
  const widths = [320, 390, 768, 1024, 1280, 1440];

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expectViewportFit(page);
  }

  await loginWithMockProfile(page);

  const screens = [
    { desktop: 'Dashboard', compact: 'Dashboard', id: 'dashboard-view', more: true },
    { desktop: 'Basis Data Pelanggan', compact: 'Pelanggan', id: 'customer-db-view', more: false },
    { desktop: 'Katalog Layanan', compact: 'Katalog Layanan', id: 'service-catalog-view', more: true },
    { desktop: 'Matriks Janji Temu', compact: 'Janji Temu', id: 'appointments-view', more: false },
    { desktop: 'Manajemen Pengguna', compact: 'Manajemen Staf', id: 'user-management-view', more: true },
    { desktop: 'Pengaturan & Sinkronisasi', compact: 'Pengaturan', id: 'settings-tab', more: true },
    { desktop: 'Terminal POS', compact: 'Terminal POS', id: 'pos-terminal-view', more: false },
  ];

  for (const width of widths) {
    const height = width === 320 ? 568 : 900;
    const compact = width < 1280 && !(width >= 896 && width > height);

    await page.setViewportSize({ width, height });
    for (const screen of screens) {
      if (compact && screen.more) await page.getByRole('button', { name: 'Lainnya', exact: true }).click();
      await page.getByRole('button', { name: compact ? screen.compact : screen.desktop, exact: true }).click();
      await expect(page.locator(`#${screen.id}`)).toBeVisible();
      await expectViewportFit(page);
    }

    await page.getByText(service.nama_layanan, { exact: true }).first().click();
    if (compact) await page.getByRole('button', { name: /Tinjau Keranjang/ }).click();
    await expect(page.locator('#checkout-btn')).toBeVisible();
    await expectViewportFit(page);
    if (compact) await page.getByRole('button', { name: '✕', exact: true }).click();
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: /Tinjau Keranjang/ }).click();
  await page.getByRole('combobox', { name: `Kapster untuk ${service.nama_layanan}` }).selectOption(barbers[0].id);
  await expect(page.locator('#checkout-btn')).toBeEnabled();
  await page.locator('#checkout-btn').click();
  const dialog = page.getByRole('dialog', { name: 'Nota transaksi' });
  const receipt = dialog.locator('#thermal-receipt-area');

  await expect(receipt).toBeVisible();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 568 });
    await expectViewportFit(page);
    for (const paper of [58, 80]) {
      const size = dialog.getByRole('button', { name: `${paper} mm` });

      await size.click();
      await expect(size).toHaveAttribute('aria-pressed', 'true');
      expect(await receipt.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await expect(receipt.getByText('Total', { exact: true }).locator('..')).toContainText('Rp');
    }
  }

  await page.emulateMedia({ media: 'print' });
  await expect(receipt).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cetak melalui browser' })).toBeHidden();
  await expect(page.locator('#pos-terminal-view')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
});

test('appointment cards keep every line visible and stay in order across viewports', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loginWithMockProfile(page);
  await page.getByRole('button', { name: 'Matriks Janji Temu', exact: true }).click();
  const appointments = page.locator('#appointments-view');
  const cards = bookings.map(({ customer }) => appointments.getByRole('button', { name: new RegExp(customer) }));

  for (const width of [1280, 1440, 768, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    for (const [index, card] of cards.entries()) {
      await expect(card).toBeVisible();
      const { customer, treatment } = bookings[index];

      for (const label of [customer, treatment]) {
        const fits = await card.getByText(label, { exact: true }).evaluate(element => {
          const card = element.closest('button')!.getBoundingClientRect();
          const text = document.createRange();

          text.selectNodeContents(element);

          return [...text.getClientRects()].every(line =>
            line.left >= card.left && line.right <= card.right &&
            line.top >= card.top && line.bottom <= card.bottom);
        });

        expect(fits, `${label} fits the card at ${width}px`).toBe(true);
      }

      if (index > 0) {
        const previous = await cards[index - 1].boundingBox();
        const current = await card.boundingBox();

        expect(current!.y).toBeGreaterThanOrEqual(previous!.y + previous!.height);
      }
    }

    await expect(cards[1].getByText('10:30', { exact: true })).toBeVisible();
    await expectViewportFit(page);
  }

  await cards[0].click();
  await expect(page.getByRole('heading', { name: 'Detail Jadwal Reservasi' })).toBeVisible();
  await expect(page.getByText(bookings[0].customer, { exact: true }).last()).toBeVisible();
  await expectViewportFit(page);
});

test('the calendar scrolls inside the workspace while navigation stays in the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1534, height: 782 });
  await loginWithMockProfile(page);
  const appointments = page.getByRole('button', { name: 'Matriks Janji Temu', exact: true });
  const workspace = page.locator('main > div:last-child');
  const hours = page.getByRole('navigation', { name: 'Paginasi jam jadwal harian' });

  await appointments.click();
  await expect(page.getByRole('button', { name: new RegExp(bookings[0].customer) })).toBeVisible();
  await expect(hours).toBeAttached();
  for (const { width, height } of [
    { width: 1534, height: 782 },
    { width: 1024, height: 680 },
    { width: 768, height: 1024 },
    { width: 320, height: 568 },
  ]) {
    await test.step(`Check scrolling at ${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await workspace.evaluate(element => { element.scrollTop = 0; });
      await workspace.hover({ position: { x: 12, y: 32 } });
      await page.mouse.wheel(0, 4000);
      await expect(hours).toBeInViewport();
      await page.mouse.wheel(0, 4000);

      await expect.poll(() => workspace.evaluate(element => {
        const main = element.closest('main')!;
        const header = main.querySelector('header')!.getBoundingClientRect();
        const shell = main.parentElement!.getBoundingClientRect();
        const sidebar = document.querySelector('aside.app-sidebar')!.getBoundingClientRect();
        const viewport = document.documentElement;

        return {
          documentIsPinned: scrollY === 0 && viewport.scrollHeight <= viewport.clientHeight + 1,
          shellFits: Math.abs(shell.top) <= 1 && Math.abs(shell.bottom - viewport.clientHeight) <= 1,
          headerVisible: header.top >= 0 && header.bottom <= viewport.clientHeight,
          sidebarFits: sidebar.width === 0 || (sidebar.top >= 0 && sidebar.bottom <= viewport.clientHeight + 1),
        };
      })).toEqual({ documentIsPinned: true, shellFits: true, headerVisible: true, sidebarFits: true });
      await expectViewportFit(page);
    });
  }

  await hours.getByRole('button', { name: 'Halaman berikutnya' }).click();
  await expect(hours).toContainText('15:00–17:00 WIB');
  await page.setViewportSize({ width: 1534, height: 782 });
  await page.getByRole('button', { name: 'Pengaturan & Sinkronisasi', exact: true }).click();
  await expect(page.locator('#settings-tab')).toBeInViewport();
  await expect.poll(() => workspace.evaluate(element => element.scrollTop)).toBe(0);
  await appointments.click();
  await expect(page.getByRole('heading', { name: 'Jadwal Barber' })).toBeInViewport();
});

test('calendar displays and saves bookings on the selected Jakarta date', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loginWithMockProfile(page);
  await page.getByRole('button', { name: 'Matriks Janji Temu', exact: true }).click();

  const calendar = page.locator('#appointments-view');
  const todayBooking = calendar.getByRole('button', { name: new RegExp(bookings[0].customer) });
  const tomorrowBooking = calendar.getByRole('button', { name: new RegExp(laterBooking.customer) });

  await expect(calendar.getByText('Hari ini, 24 Des 2026')).toBeVisible();
  await expect(todayBooking).toBeVisible();
  await expect(tomorrowBooking).toHaveCount(0);

  await calendar.getByRole('button', { name: 'Hari berikutnya' }).click();
  await expect(tomorrowBooking).toBeVisible();
  await expect(todayBooking).toHaveCount(0);

  await calendar.getByRole('button', { name: 'Agenda Minggu' }).click();
  await expect(todayBooking).toBeVisible();
  await expect(tomorrowBooking).toBeVisible();
  await calendar.getByRole('button', { name: 'Minggu berikutnya' }).click();
  await expect(todayBooking).toHaveCount(0);
  await calendar.getByRole('button', { name: 'Minggu sebelumnya' }).click();
  await calendar.getByRole('button', { name: 'Lanes Hari' }).click();

  await calendar.getByRole('button', { name: 'New Booking' }).click();
  const form = calendar.locator('form');

  await expect(calendar.getByRole('heading', { name: 'Buat Janji Temu · 25 Des 2026' })).toBeVisible();
  await form.getByLabel('Nama Tamu').fill('Pelanggan Baru');
  await form.getByRole('button', { name: `${barbers[1].nama} Barber`, exact: true }).click();
  await form.getByLabel('Pilih Jenis Layanan Barbershop').selectOption(service.id);
  await form.getByRole('button', { name: '09:00', exact: true }).click();

  const saved = page.waitForRequest(request => request.url().includes('/rest/v1/appointments') && request.method() === 'POST');

  await form.getByRole('button', { name: 'Simpan Booking' }).click();
  expect((await saved).postDataJSON()).toMatchObject({ appointment_ts: '2026-12-25T02:00:00.000Z' });
});
