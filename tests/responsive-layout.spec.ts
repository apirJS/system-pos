import { expect, test, type Page } from '@playwright/test';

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

const shift = {
  id: '33333333-3333-3333-3333-333333333333',
  cashier_id: owner.id,
  operator_name: owner.nama_lengkap,
  start_time: new Date().toISOString(),
  starting_cash: 100000,
  expected_cash: 100000,
  status: 'Open',
};

test.beforeEach(async ({ page, context }) => {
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
      therapists: [{ id: 'db000000-0000-0000-0000-000000000001', nama: 'Demo Terapis', is_active: true }],
    };
    await route.fulfill({ json: responses[endpoint] ?? [] });
  });
  await context.route('**/functions/v1/authenticate', route => route.fulfill({ json: {
    user: owner,
    access_token: 'mock-access-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  } }));
  await context.route('**/api/v1/telemetry', route => route.fulfill({ json: {} }));
  await page.goto('/');
  await expect(page.locator('#login-view')).toBeVisible();
});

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

test('owner pages and checkout fit phones, tablets and desktop', async ({ page }) => {
  test.setTimeout(90_000);
  const widths = [320, 390, 768, 1024, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expectViewportFit(page);
  }
  await page.locator('#login-email').fill(owner.email);
  await page.locator('#login-password').fill('password123');
  await page.locator('#login-submit-btn').click();
  await expect(page.locator('#pos-terminal-view')).toBeVisible();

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
  await page.locator('#checkout-btn').click();
  await expect(page.locator('#thermal-receipt-area')).toBeVisible();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 568 });
    await expectViewportFit(page);
    const receiptWidth = await page.locator('#thermal-receipt-area').evaluate(el => el.scrollWidth - el.clientWidth);
    expect(receiptWidth).toBeLessThanOrEqual(1);
  }
});
