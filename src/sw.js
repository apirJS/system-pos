import { matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';
import { flushMutationQueue } from './utils/syncEngine';
import { sendTelemetry } from './utils/storageEngine';

const isApiRequest = (url) => url.pathname.includes('/rest/v1/') || url.pathname.startsWith('/api/v1/');

// Register navigations before precaching, which can also match "/" as index.html.
registerRoute(
  ({ request }) => request.mode === 'navigate',
  async ({ event, url }) => {
    try {
      return (await event.preloadResponse) || await fetch(event.request);
    } catch (error) {
      const cachedPage = isApiRequest(url) ? undefined : await matchPrecache('/index.html');

      if (cachedPage) return cachedPage;
      throw error;
    }
  }
);

precacheAndRoute(self.__WB_MANIFEST || []);
registerRoute(({ url }) => isApiRequest(url), new NetworkOnly());

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('unhandledrejection', (event) => {
  console.error('Service worker request failed:', event.reason);
  void sendTelemetry({
    event: 'sw_unhandled_rejection',
    error_message: event.reason?.message || String(event.reason),
    timestamp: new Date().toISOString(),
  });
});

async function syncAndNotifyClients() {
  const result = await flushMutationQueue();

  if (!result) return;

  if (result.acknowledged || result.failed || result.pending || result.sessionRequired) {
    const clients = await self.clients.matchAll({ type: 'window' });

    for (const client of clients) {
      client.postMessage({ type: 'MUTATION_SYNC_RESULT', result });
    }
  }

  return result;
}

self.addEventListener('sync', (event) => {
  if (event.tag !== 'sync-transactions') return;
  event.waitUntil(syncAndNotifyClients().then((result) => {
    if (result?.failed && result.pending) throw new Error('POS sync has pending changes to retry.');
  }));
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'BACKGROUND_SYNC_TRIGGER') return;
  event.waitUntil(syncAndNotifyClients().catch((error) => {
    console.error('POS background sync failed:', error);
  }));
});
