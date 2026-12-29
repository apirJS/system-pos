import type { SupabaseClient } from '@supabase/supabase-js';
import { base64ToBlob } from '../utils/storageEngine';

export const RECEIPT_BUCKET = 'transaction-receipts';
export const RECEIPT_TARGET_BYTES = 150 * 1024;

export function isInlineReceipt(media: unknown): media is `data:image/${string}` {
  return typeof media === 'string' && media.startsWith('data:image/');
}

export async function uploadTransactionReceipt(supabase: SupabaseClient, transactionId: string, media: string) {
  const match = /^data:(image\/(jpeg|png|webp));base64,/.exec(media);

  if (!match) throw new Error('Format bukti pembayaran tidak didukung.');

  const [, contentType, format] = match;
  const path = `${transactionId}.${format === 'jpeg' ? 'jpg' : format}`;
  const { error } = await supabase.storage.from(RECEIPT_BUCKET).upload(
    path,
    base64ToBlob(media, contentType),
    { contentType, upsert: false },
  );

  // A previous attempt may have uploaded the proof before its transaction was acknowledged.
  if (error && error.status !== 409 && !['409', 'Duplicate', 'ResourceAlreadyExists'].includes(error.statusCode ?? '')) {
    const failure = new Error(`Receipt upload failed${error.status ? ` (${error.status})` : ''}: ${error.message}`, { cause: error });

    throw Object.assign(failure, { status: error.status });
  }

  return path;
}
