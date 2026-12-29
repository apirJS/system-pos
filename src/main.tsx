import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider, type PersistedClient, type Persister } from '@tanstack/react-query-persist-client';
import { openDB } from 'idb';
import App from './App.tsx';
import './index.css';

// 1. Configure the QueryClient with offlineFirst networkMode
// React Query is configured as the sole cache owner for all Supabase/API dynamic data.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      gcTime: 1000 * 60 * 60 * 24 * 7, // Keep cache entries for 7 days
      staleTime: 1000 * 60 * 5,       // Consider data fresh for 5 minutes
      retry: 2,
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});

// 2. Set up IndexedDB-based Persister wrapper using idb
const createIndexedDBPersister = (dbName = 'fsrms-query-cache'): Persister => {
  const dbPromise = openDB<{ 'query-cache': { key: string; value: PersistedClient } }>(dbName, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('query-cache')) {
        db.createObjectStore('query-cache');
      }
    },
  });

  return {
    persistClient: async (client) => {
      try {
        const db = await dbPromise;

        await db.put('query-cache', client, 'client-state');
      } catch (err) {
        console.error('React Query Persister: Failed to save query cache to IndexedDB:', err);
      }
    },
    restoreClient: async () => {
      try {
        const db = await dbPromise;

        return await db.get('query-cache', 'client-state');
      } catch (err) {
        console.error('React Query Persister: Failed to restore query cache from IndexedDB:', err);

        return undefined;
      }
    },
    removeClient: async () => {
      try {
        const db = await dbPromise;

        await db.delete('query-cache', 'client-state');
      } catch (err) {
        console.error('React Query Persister: Failed to delete query cache from IndexedDB:', err);
      }
    },
  };
};

const persister = createIndexedDBPersister();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days cache validity
      }}
    >
      <App />
    </PersistQueryClientProvider>
  </StrictMode>,
);
