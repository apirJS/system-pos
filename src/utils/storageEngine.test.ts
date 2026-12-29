import type { QueuedMutation } from './storageAdapter';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  decryptData,
  encryptData,
  openSecureDB,
  recoverCashShiftSchemaMutations,
  retryQuarantinedMutation,
  safeAddToQueue
} from './storageEngine';

const token = 'authenticated-test-token';
const schemaError = JSON.stringify({
  code: 'PGRST204',
  message: "Could not find the 'operator_name' column of 'cash_shifts' in the schema cache"
});
const dependencyError = 'Quarantine propagation from parent dependency failure';

function failedMutation(type: string, payload: Record<string, unknown>, errorLog: string, queueId: string) {
  return { queueId, type, payload, errorLog, correlationId: crypto.randomUUID(), quarantinedAt: new Date().toISOString() };
}

describe('cash shift mutation recovery', () => {
  beforeEach(async () => {
    const db = await openSecureDB();

    for (const name of ['OFFLINE_MUTATION_QUEUE', 'QUARANTINED_MUTATIONS', 'SYNC_ENGINE_STATE', 'SYSTEM_KEY_STORE', 'LOCAL_TRANSACTION_CACHE']) {
      await db.clear(name);
    }

    await db.put('auth_credentials', {
      id: 'active_session', token, supabaseUrl: 'http://localhost:8080', supabaseAnonKey: 'anon', expiresAt: Date.now() / 1000 + 3600
    });
    db.close();
  });

  it('keeps both an offline open and a close for the same shift', async () => {
    const id = crypto.randomUUID();

    await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload: { id, operator_name: 'Shift Operator', starting_cash: 50000 } });
    await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload: { id, actual_cash: 70000 } });

    const db = await openSecureDB();
    const records = await db.getAll('OFFLINE_MUTATION_QUEUE');
    const mutations = await Promise.all(records.map(record => decryptData(record.payload, token)));

    expect(mutations).toHaveLength(2);
    expect(mutations).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'CREATE_CASH_SHIFT', payload: expect.objectContaining({ id, starting_cash: 50000 }) }),
      expect.objectContaining({ type: 'CLOSE_CASH_SHIFT', payload: expect.objectContaining({ id, actual_cash: 70000 }) })
    ]));
    db.close();
  });

  it('re-encrypts only the failed open and its recoverable dependents after the schema is verified', async () => {
    const db = await openSecureDB();
    const shiftId = crypto.randomUUID();
    const transactionId = crypto.randomUUID();
    const unrelatedId = crypto.randomUUID();
    const open = failedMutation('CREATE_CASH_SHIFT', { id: shiftId, operator_name: 'Shift Operator' }, schemaError, shiftId);
    const close = failedMutation('CLOSE_CASH_SHIFT', { id: shiftId, actual_cash: 70000 }, dependencyError, `cash-shift-close:${shiftId}`);
    const transaction = failedMutation('CREATE_TRANSACTION', { id: transactionId, shift_id: shiftId, total_amount: 20000 }, dependencyError, transactionId);
    const unrelated = failedMutation('CREATE_SERVICE', { id: unrelatedId }, 'permission denied', unrelatedId);

    for (const item of [open, close, transaction, unrelated]) await db.put('QUARANTINED_MUTATIONS', item);

    expect(await recoverCashShiftSchemaMutations(async () => false)).toBe(0);
    expect(await db.count('QUARANTINED_MUTATIONS')).toBe(4);
    expect(await recoverCashShiftSchemaMutations(async () => true)).toBe(3);

    const restored = await db.getAll('OFFLINE_MUTATION_QUEUE');

    expect(restored).toHaveLength(3);
    for (const original of [open, close, transaction]) {
      const queued = restored.find(record => record.correlationId === original.correlationId)!;

      expect(queued.encrypted).toBe(true);
      expect(queued.retryCount).toBe(0);
      expect(await decryptData<{ payload: unknown }>(queued.payload, token)).toEqual({ type: original.type, payload: original.payload, correlationId: original.correlationId });
    }

    expect(await db.getAll('QUARANTINED_MUTATIONS')).toEqual([unrelated]);

    // A failed automatic replay must remain available for manual inspection instead of looping forever.
    await db.delete('OFFLINE_MUTATION_QUEUE', open.queueId);
    await db.put('QUARANTINED_MUTATIONS', { ...open, quarantinedAt: new Date().toISOString() });
    expect(await recoverCashShiftSchemaMutations(async () => true)).toBe(0);
    expect(await db.get('QUARANTINED_MUTATIONS', open.queueId)).toBeDefined();
    db.close();
  });

  it('preserves an already pending legacy close when restoring its failed open', async () => {
    const db = await openSecureDB();
    const id = crypto.randomUUID();
    const open = failedMutation('CREATE_CASH_SHIFT', { id, operator_name: 'Shift Operator' }, schemaError, id);
    const close = { type: 'CLOSE_CASH_SHIFT', payload: { id, actual_cash: 70000 }, correlationId: crypto.randomUUID() };
    const closeRecord = { id, encrypted: true, payload: await encryptData(close, token), type: close.type, correlationId: close.correlationId };

    await db.put('QUARANTINED_MUTATIONS', open);
    await db.put('OFFLINE_MUTATION_QUEUE', closeRecord);

    expect(await recoverCashShiftSchemaMutations(async () => true)).toBe(1);
    expect(await db.get('OFFLINE_MUTATION_QUEUE', id)).toEqual(closeRecord);
    const openRecord: QueuedMutation = await db.get('OFFLINE_MUTATION_QUEUE', `cash-shift-create:${id}`);

    expect((await decryptData<{ payload: unknown }>(openRecord.payload, token)).payload).toEqual(open.payload);
    db.close();
  });

  it('re-encrypts manual retries and preserves a quarantine on collision', async () => {
    const db = await openSecureDB();
    const id = crypto.randomUUID();
    const item = failedMutation('CREATE_SERVICE', { id, nama_layanan: 'Treatment' }, 'permission denied', id);

    await db.put('QUARANTINED_MUTATIONS', item);
    expect(await retryQuarantinedMutation(id)).toBe(true);
    const queued: QueuedMutation = await db.get('OFFLINE_MUTATION_QUEUE', id);

    expect((await decryptData<{ payload: unknown }>(queued.payload, token)).payload).toEqual(item.payload);
    await db.put('QUARANTINED_MUTATIONS', item);

    expect(await retryQuarantinedMutation(id)).toBe(false);
    expect(await db.get('QUARANTINED_MUTATIONS', id)).toEqual(item);
    expect(await db.get('OFFLINE_MUTATION_QUEUE', id)).toEqual(queued);
    db.close();
  });
});
