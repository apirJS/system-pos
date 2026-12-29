import { createClient } from '@supabase/supabase-js';
import { getAuthenticatedSessionToken, getSessionCredentials } from '../utils/storageEngine';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

function hasSupabaseCredentials(url?: string, anonKey?: string): boolean {
  return Boolean(url && anonKey?.split('.').length === 3);
}

export const isSupabaseReady = hasSupabaseCredentials(supabaseUrl, supabaseAnonKey);

export function createPosSupabaseClient(url?: string, anonKey?: string) {
  const ready = hasSupabaseCredentials(url, anonKey);

  return createClient(
    url || 'https://placeholder.supabase.co',
    anonKey || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.placeholder.placeholder',
    {
      async accessToken() {
        const credentials = await getSessionCredentials();

        if (!credentials || credentials.supabaseUrl !== url || credentials.supabaseAnonKey !== anonKey) {
          return null;
        }

        return getAuthenticatedSessionToken(credentials);
      },
      global: {
        async fetch(resource, options) {
          if (!ready) throw new Error('Supabase credentials are missing or invalid.');

          const controller = new AbortController();
          const abort = () => controller.abort();

          if (options?.signal?.aborted) abort();
          else options?.signal?.addEventListener('abort', abort, { once: true });

          const timeout = setTimeout(abort, 15_000);

          try {
            return await fetch(resource, { ...options, signal: controller.signal });
          } finally {
            clearTimeout(timeout);
            options?.signal?.removeEventListener('abort', abort);
          }
        },
      },
    }
  );
}

export const supabase = /* @__PURE__ */ createPosSupabaseClient(supabaseUrl, supabaseAnonKey);
