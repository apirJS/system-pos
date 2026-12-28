// =========================================================================
// src/utils/storageAdapter.ts
// FSRMS Hardening Ops — Pluggable Storage Architecture Interfaces
// =========================================================================

import type { PaymentMethod, PaymentParts } from '../types';

export interface StorageObjectStore {
  get<T>(key: IDBValidKey): Promise<T | null | undefined>;
  put(value: unknown): Promise<unknown>;
  delete(key: IDBValidKey): Promise<void>;
  getAll<T>(): Promise<T[]>;
  count(): Promise<number>;
}

export interface StorageTransaction {
  objectStore(name: string): StorageObjectStore;
  done: Promise<void>;
}

export interface StorageAdapter {
  get<T>(storeName: string, key: IDBValidKey): Promise<T | null | undefined>;
  put(storeName: string, value: unknown): Promise<unknown>;
  delete(storeName: string, key: IDBValidKey): Promise<void>;
  getAll<T>(storeName: string): Promise<T[]>;
  count(storeName: string): Promise<number>;
  close(): void;
  transaction(storeNames: string | string[], mode?: 'readonly' | 'readwrite'): StorageTransaction;
}

export interface MutationMetadata {
  total_amount?: number;
  payment_method?: PaymentMethod | null;
  payment_parts?: PaymentParts | null;
  tip_amount?: number;
  customer_id?: string | null;
  service_ids?: string[];
  shift_id?: string | null;
  operator_name?: string;
  starting_cash?: number;
  actual_cash?: number;
  expected_cash?: number;
  status?: string;
}

export interface QueuedMutation {
  id: string;
  type: string;
  created_at?: string;
  metadata?: MutationMetadata;
  payload: { iv: string; data: string };
  retryCount?: number;
  correlationId?: string;
}

export interface QuarantinedMutation {
  queueId: string;
  id?: string;
  type: string;
  quarantinedAt: string;
  retryCount: number;
  correlationId?: string;
  reason?: string;
  errorLog?: string;
  incident_metadata?: { error?: string };
}
