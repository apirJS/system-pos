import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openSecureDB, safeAddToQueue, saveSessionCredentials } from './storageEngine';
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
  for (const store of ['OFFLINE_MUTATION_QUEUE', 'QUARANTINED_MUTATIONS', 'SYNC_ENGINE_STATE', 'LOCAL_TRANSACTION_CACHE']) {
    await db.clear(store);
  }
  await saveSessionCredentials('authenticated-test-token', baseUrl, 'test.anon.key', Date.now() / 1000 + 3600);
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => vi.unstubAllGlobals());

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
      const proof = (init?.body as FormData).get('');
      expect(proof).toBeInstanceOf(Blob);
      expect((proof as Blob).size).toBe(imageSize);
      expect((proof as Blob).type).toBe('image/png');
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
