import 'fake-indexeddb/auto';
import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest';
import { openSecureDB, safeAddToQueue, saveActiveShift, saveSessionCredentials } from './storageEngine';
import { flushMutationQueue } from './syncEngine';

const baseUrl = 'http://localhost:8080';

function photoDataUrl(bytes: number) {
  return `data:image/png;base64,${Buffer.alloc(bytes).toString('base64')}`;
}

function offlineSale(offline_media: string) {
  return {
    type: 'CREATE_TRANSACTION',
    payload: {
      id: crypto.randomUUID(),
      session_id: crypto.randomUUID(),
      processed_by: crypto.randomUUID(),
      payment_method: 'Bank Transfer',
      offline_media,
      total_amount: 50000,
      status: 'Done',
      cart: [{ service_id: crypto.randomUUID(), harga_jual: 50000, quantity: 1 }],
    },
  };
}

beforeEach(async () => {
  const db = await openSecureDB();

  for (const store of ['OFFLINE_MUTATION_QUEUE', 'QUARANTINED_MUTATIONS', 'SYNC_ENGINE_STATE', 'LOCAL_TRANSACTION_CACHE', 'ACTIVE_SHIFT_STORE']) {
    await db.clear(store);
  }

  await saveSessionCredentials('authenticated-test-token', baseUrl, 'test.anon.key', Date.now() / 1000 + 3600);
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => vi.unstubAllGlobals());

it('keeps an unauthorized shift in the queue without consuming a retry', async () => {
  const id = crypto.randomUUID();

  await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload: { id, cashier_id: crypto.randomUUID(), start_time: new Date().toISOString(), starting_cash: 50000 } });
  vi.mocked(fetch).mockImplementation(async url => {
    return new URL(String(url)).pathname === '/rest/v1/cash_shifts'
      ? Response.json({ code: '42501', message: 'Unauthorized' }, { status: 401 })
      : Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 0, pending: 1, sessionRequired: true });
  const db = await openSecureDB();

  expect(await db.get('OFFLINE_MUTATION_QUEUE', id)).toMatchObject({ retryCount: 0 });
  expect(await db.count('QUARANTINED_MUTATIONS')).toBe(0);
  db.close();
});

it('resumes a receipt upload after storage returns 401 without spending a retry', async () => {
  const sale = offlineSale(photoDataUrl(32));

  await safeAddToQueue(sale);
  let uploads = 0;
  let saved = 0;

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname;

    if (path.startsWith('/storage/v1/object/transaction-receipts/')) {
      uploads++;
      const token = new Headers(init?.headers).get('Authorization');

      return token === 'Bearer refreshed-session-token'
        ? Response.json({ Key: path })
        : Response.json({ message: 'Session expired' }, { status: 401 });
    }

    if (path === '/rest/v1/transactions' && init?.method === 'POST') saved++;

    return Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 0, failed: 0, pending: 1, sessionRequired: true });
  const db = await openSecureDB();

  expect(await db.get('OFFLINE_MUTATION_QUEUE', sale.payload.id)).toMatchObject({ retryCount: 0 });
  expect(await db.count('QUARANTINED_MUTATIONS')).toBe(0);
  db.close();

  await saveSessionCredentials('refreshed-session-token', baseUrl, 'test.anon.key', Date.now() / 1000 + 3600);
  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 1, pending: 0 });
  expect({ uploads, saved }).toEqual({ uploads: 2, saved: 1 });
});

it('syncs post-checkout customer capture after both the customer and receipt exist', async () => {
  const sale = offlineSale('');
  const saleId = sale.payload.id;
  const customerId = crypto.randomUUID();

  await safeAddToQueue(sale);
  await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: { id: customerId, name: 'Pelanggan Baru', email: 'demo@example.test', customer_type: 'PARTIAL' } });
  await safeAddToQueue({ type: 'ATTACH_TRANSACTION_CUSTOMER', payload: { id: saleId, customer_id: customerId, customer_name: 'Pelanggan Baru' } });

  const writes: string[] = [];

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname;

    if (path === '/rest/v1/customers' && init?.method === 'POST') {
      writes.push('customer');
      expect(JSON.parse(String(init.body))).toMatchObject({ email: 'demo@example.test', customer_type: 'PARTIAL' });
    }

    if (path === '/rest/v1/transactions' && init?.method === 'POST') writes.push('sale');
    if (path === '/rest/v1/transactions' && init?.method === 'PATCH') {
      writes.push('capture');
      expect(JSON.parse(String(init.body))).toMatchObject({ customer_id: customerId });

      return Response.json([{ id: saleId }]);
    }

    return Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 3, failed: 0, pending: 0 });
  expect(writes).toEqual(['customer', 'sale', 'capture']);
});

it('quarantines a new offline receipt when its catalog price has changed', async () => {
  const mutation = offlineSale('payment-proof.jpg');
  const item = mutation.payload.cart[0];
  const payload = {
    ...mutation.payload,
    checkout_version: 1,
    items: [{ service_id: item.service_id, price_at_sale: item.harga_jual, quantity: item.quantity }],
  };

  await safeAddToQueue({ ...mutation, payload });
  vi.mocked(fetch).mockImplementation(async (url, init) => {
    if (new URL(String(url)).pathname !== '/rest/v1/rpc/complete_pos_sale') return Response.json([]);
    expect(JSON.parse(String(init?.body))).toMatchObject({ lines: [{ price_at_sale: 50000 }] });

    return Response.json({ code: 'PT409', message: 'Harga layanan tidak cocok dengan katalog.' }, { status: 409 });
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 0, failed: 1, pending: 0 });
  const db = await openSecureDB();

  expect(await db.get('QUARANTINED_MUTATIONS', payload.id)).toMatchObject({
    retryCount: 1,
    payload: { total_amount: 50000, offline_media: 'payment-proof.jpg' },
  });
  db.close();
});

it('uploads the receipt before replay, retaining the queue on failure and reusing the file and line IDs on retry', async () => {
  const imageSize = 140 * 1024;
  const mutation = offlineSale(photoDataUrl(imageSize));
  const id = mutation.payload.id;
  const path = `${id}.png`;

  await safeAddToQueue(mutation);
  const calls: string[] = [];
  const lineIds: string[] = [];
  let uploads = 0;

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const pathname = new URL(String(url)).pathname;

    if (pathname === `/storage/v1/object/transaction-receipts/${path}`) {
      calls.push('upload');
      const headers = new Headers(init?.headers);

      expect(headers.get('Authorization')).toBe('Bearer authenticated-test-token');
      expect(headers.get('x-upsert')).toBe('false');
      const body = init?.body;

      assert(body instanceof FormData, 'Expected a multipart upload');
      const proof = body.get('');

      assert(proof instanceof Blob, 'Expected a proof image');
      expect(proof.size).toBe(imageSize);
      expect(proof.type).toBe('image/png');
      uploads++;
      if (uploads === 1) return Response.json({ message: 'Temporarily unavailable' }, { status: 503 });
      if (uploads === 3) return Response.json({ code: 'Duplicate', message: 'The resource already exists' }, { status: 409 });

      return Response.json({ Key: `transaction-receipts/${path}` });
    }

    if (pathname === '/rest/v1/transactions') {
      calls.push('transaction');
      const row = JSON.parse(String(init?.body));

      expect(row).toMatchObject({ id, offline_media: path });

      return Response.json([row], { status: 201 });
    }

    if (pathname === '/rest/v1/transaction_items') {
      calls.push('lines');
      const [line] = JSON.parse(String(init?.body));

      lineIds.push(line.id);
      if (lineIds.length === 1) return Response.json({ message: 'Lost acknowledgement' }, { status: 502 });

      return new Response(null, { status: 201 });
    }

    return Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 0, pending: 1 });
  expect(calls).toEqual(['upload']);
  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 0, pending: 1 });
  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 1, pending: 0 });
  expect(calls).toEqual(['upload', 'upload', 'transaction', 'lines', 'upload', 'transaction', 'lines']);
  expect(lineIds[0]).toMatch(/^[\da-f-]{36}$/);
  expect(lineIds[1]).toBe(lineIds[0]);
});

it('recovers the oversized-image quarantine and leaves unrelated failures alone', async () => {
  const failed = offlineSale(photoDataUrl(2 * 1024 * 1024));
  const existingPath = offlineSale('older-receipt.jpg');
  const db = await openSecureDB();
  const errorLog = JSON.stringify({ code: '22001', message: 'value too long for type character varying(512)' });

  for (const mutation of [failed, existingPath]) {
    await db.put('QUARANTINED_MUTATIONS', {
      ...mutation,
      queueId: mutation.payload.id,
      correlationId: crypto.randomUUID(),
      quarantinedAt: new Date().toISOString(),
      errorLog,
    });
  }

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const pathname = new URL(String(url)).pathname;

    if (pathname === '/rest/v1/transactions') {
      const row = JSON.parse(String(init?.body));

      expect(row.offline_media).toBe(`${failed.payload.id}.png`);
    }

    return Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 1, pending: 0 });
  expect(await db.get('QUARANTINED_MUTATIONS', failed.payload.id)).toBeUndefined();
  expect(await db.get('QUARANTINED_MUTATIONS', existingPath.payload.id)).toBeDefined();
});

it('restores the exact cash shift and replays a legacy quarantined sale only when the original opening is available', async () => {
  const mutation = offlineSale(photoDataUrl(2 * 1024 * 1024));
  const { id, processed_by } = mutation.payload;
  const shift = {
    id: crypto.randomUUID(), cashier_id: processed_by, operator_name: 'Kasir Uji', status: 'Open',
    starting_cash: 50000, expected_cash: 50000, start_time: new Date().toISOString(),
  };
  const db = await openSecureDB();

  await db.put('QUARANTINED_MUTATIONS', {
    ...mutation,
    payload: { ...mutation.payload, shift_id: shift.id },
    queueId: id,
    correlationId: crypto.randomUUID(),
    quarantinedAt: new Date().toISOString(),
    errorLog: `Sync conflict: ${JSON.stringify({ code: '23503', message: 'violates transactions_shift_id_fkey' })}`,
  });
  await saveActiveShift({ ...shift, id: crypto.randomUUID() });

  const writes: string[] = [];

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const path = new URL(String(url)).pathname;

    if (init?.method === 'GET') return Response.json([]);
    writes.push(path);
    if (path === '/rest/v1/cash_shifts') {
      expect(JSON.parse(String(init?.body))).toEqual(shift);

      return Response.json([shift], { status: 201 });
    }

    if (path === '/rest/v1/transactions') {
      expect(JSON.parse(String(init?.body))).toMatchObject({ id, shift_id: shift.id, offline_media: `${id}.png` });
    }

    return Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 0, pending: 0 });
  expect(await db.get('QUARANTINED_MUTATIONS', id)).toBeDefined();
  expect(writes).toEqual([]);

  await saveActiveShift(shift);
  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 1, pending: 0 });
  expect(await db.get('QUARANTINED_MUTATIONS', id)).toBeUndefined();
  expect(writes).toEqual([
    '/rest/v1/cash_shifts', `/storage/v1/object/transaction-receipts/${id}.png`,
    '/rest/v1/transactions', '/rest/v1/transaction_items',
  ]);
});

it('uses the sale snapshot after the shift was closed locally, then syncs the closing', async () => {
  const mutation = offlineSale(photoDataUrl(1));
  const shift = {
    id: crypto.randomUUID(), cashier_id: mutation.payload.processed_by, operator_name: 'Kasir Uji',
    status: 'Open', starting_cash: 50000, expected_cash: 50000, start_time: new Date().toISOString(),
  };

  await safeAddToQueue({ ...mutation, payload: { ...mutation.payload, shift_id: shift.id, shift_opening: shift } });
  await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload: {
    id: shift.id, actual_cash: 50000, expected_cash: 50000, end_time: new Date().toISOString(),
  } });

  const calls: string[] = [];

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const request = new URL(String(url));

    if (init?.method === 'GET') return Response.json([]);
    calls.push(`${init?.method} ${request.pathname}`);
    if (request.pathname === '/rest/v1/cash_shifts') {
      const row = JSON.parse(String(init?.body));

      expect(row.status).toBe(init?.method === 'POST' ? 'Open' : 'Closed');

      return Response.json([{ id: shift.id, ...row }]);
    }

    if (request.pathname === '/rest/v1/transactions') {
      const row = JSON.parse(String(init?.body));

      expect(row.shift_id).toBe(shift.id);
      expect(row).not.toHaveProperty('shift_opening');
    }

    return Response.json([]);
  });

  expect(await flushMutationQueue()).toMatchObject({ acknowledged: 2, failed: 0, pending: 0 });
  expect(calls).toEqual([
    'POST /rest/v1/cash_shifts', `POST /storage/v1/object/transaction-receipts/${mutation.payload.id}.png`,
    'POST /rest/v1/transactions', 'POST /rest/v1/transaction_items', 'PATCH /rest/v1/cash_shifts',
  ]);
});
