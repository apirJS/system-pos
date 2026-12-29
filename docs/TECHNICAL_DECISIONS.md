# Keputusan Teknis AuraDesk

AuraDesk adalah POS barbershop untuk Owner dan Kasir. Kasir dapat mencatat penjualan layanan saat koneksi putus. Ketika jaringan dan sesi server tersedia, aplikasi mengirim perubahan yang masih tersimpan di browser. PostgreSQL menyimpan catatan penjualan resmi dan menjalankan aturan harga, stok, shift, dan refund.

Panduan ini mengikuti kode branch `dev` pada commit `f101a44`. Tiap keputusan punya cuplikan kode dan tautan ke baris sumber. Istilah **nota** berarti catatan satu pembayaran, sementara **shift** berarti giliran kerja kasir dengan laci dan saldo awalnya sendiri.

## Gambaran alur

```mermaid
flowchart LR
    Kasir --> POS["POS di browser"]
    POS -->|"Layanan saat offline"| Queue["Antrean IndexedDB"]
    Queue --> Sync["Mesin sinkronisasi<br/>halaman atau service worker"]
    POS -->|"Checkout online"| API["API Supabase"]
    Sync -->|"Kirim ulang saat sesi valid"| API
    API --> DB["PostgreSQL<br/>nota, stok, shift, refund"]
    API --> File["Storage<br/>foto bukti bayar"]
```

### Mulai dari sini

| Yang ingin dipahami | Bagian yang dibaca |
| --- | --- |
| Di mana frontend, API, dan database berjalan | [Arsitektur dan cara aplikasi dibuka](#arsitektur-dan-cara-aplikasi-dibuka) |
| Apa yang terjadi saat koneksi putus atau penjualan gagal dikirim | [Penyimpanan browser dan sinkronisasi](#penyimpanan-browser-dan-sinkronisasi) |
| Cara masuk, izin Owner dan Kasir, serta dua jenis PIN | [Identitas operator dan hak akses](#identitas-operator-dan-hak-akses) |
| Dari keranjang sampai nota, foto bukti bayar, dan stok | [Checkout dan katalog](#checkout-dan-katalog) |
| Cara kas laci dihitung dan apa yang terjadi saat void atau refund | [Shift dan koreksi pembayaran](#shift-dan-koreksi-pembayaran) |
| Cara data pelanggan, booking, dan walk-in disimpan | [Pelanggan dan jadwal kapster](#pelanggan-dan-jadwal-kapster) |
| Asal angka di dashboard, desain UI, dan cara membaca error | [Laporan, tampilan, dan diagnosis](#laporan-tampilan-dan-diagnosis) |
| Cara menyalakan lingkungan lokal dan memeriksa perubahan | [Menjalankan proyek dan menguji perubahan](#menjalankan-proyek-dan-menguji-perubahan) |

### Satu contoh dari kasir sampai server

Kasir membuka shift dengan Rp100.000 sebagai uang kembalian. Saat offline ia menerima Rp50.000 tunai untuk potong rambut. POS menyimpan nota dan ID shift ke antrean browser, lalu menampilkan Rp150.000 sebagai kas yang seharusnya ada di laci. Saat koneksi dan sesi kembali tersedia, mesin sinkronisasi mengirim penjualan. PostgreSQL memeriksa harga katalog dan menyelesaikan nota beserta rinciannya. Setelah server mengonfirmasi, entri dikeluarkan dari antrean. Jika harga berbeda, nota disimpan di Karantina agar nominal yang dicatat kasir tetap bisa diperiksa.

## Arsitektur dan cara aplikasi dibuka

### 1. React di browser dan Supabase sebagai backend

Vite membangun React sebagai aplikasi satu halaman. `App.tsx` mengatur halaman dan alur kasir. Halaman seperti Dashboard dan Janji Temu dimuat saat dibutuhkan. Klien Supabase memanggil API database, autentikasi, penyimpanan file, dan Edge Function.

```tsx
const DashboardView = lazy(() => import('./components/DashboardView'));
const CustomerDBView = lazy(() => import('./components/CustomerDBView'));
const ServiceCatalogView = lazy(() => import('./components/ServiceCatalogView'));
const RetailProductsView = lazy(() => import('./components/RetailProductsView'));
const AppointmentsView = lazy(() => import('./components/AppointmentsView'));
const UserManagementView = lazy(() => import('./components/UserManagementView'));
const QueueInspector = lazy(() => import('./components/QueueInspector'));
```
```ts
export const supabase = /* @__PURE__ */ createPosSupabaseClient(supabaseUrl, supabaseAnonKey);
```
[App.tsx:34](../src/App.tsx#L34-L40) · [supabaseClient.ts:53](../src/lib/supabaseClient.ts#L53)

### 2. Nginx menyatukan frontend dan API lokal

Browser membuka satu alamat, biasanya `http://localhost:8080`. Nginx menyajikan file hasil build dan meneruskan API ke layanan Compose. `try_files` mengembalikan halaman utama React ketika rute aplikasi dibuka langsung. File worker dan manifest diberi aturan cache terpisah agar browser memeriksa versi terbaru.

```nginx
root /usr/share/nginx/html;
index index.html index.htm;
try_files $uri $uri/ /index.html;
```
```nginx
location /rest/v1/ {
    set $rest http://rest:3000;
    rewrite ^/rest/v1/(.*)$ /$1 break;
    proxy_pass $rest;
}
```
```nginx
root /usr/share/nginx/html;
add_header Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0" always;
```
[nginx.conf:15](../nginx.conf#L15-L17) · [proxy.conf:18](../supabase/docker/proxy.conf#L18-L22) · [nginx.conf:9](../nginx.conf#L9-L10)

### 3. Halaman bisa dibuka offline melalui service worker

Vite menyisipkan daftar aset ke worker Workbox yang ditulis proyek. Saat aplikasi dibuka, worker mencoba respons jaringan, lalu memakai `index.html` yang tersimpan jika jaringan gagal. Rute REST dan telemetri memakai `NetworkOnly`. POS membaca cache data dan antrean lewat IndexedDB.

```ts
strategies: 'injectManifest',
srcDir: 'src',
filename: 'sw.js',
```
```js
  return (await event.preloadResponse) || await fetch(event.request);
} catch (error) {
  const cachedPage = isApiRequest(url) ? undefined : await matchPrecache('/index.html');

  if (cachedPage) return cachedPage;
  throw error;
```
```js
precacheAndRoute(self.__WB_MANIFEST || []);
registerRoute(({ url }) => isApiRequest(url), new NetworkOnly());
```
[vite.config.ts:15](../vite.config.ts#L15-L17) · [sw.js:14](../src/sw.js#L14-L19) · [sw.js:24](../src/sw.js#L24-L25)

### 4. Instalasi PWA mengikuti kemampuan browser

Aplikasi memakai manifest untuk mode mandiri. Jika browser memberi event instalasi, tombol di Pengaturan memakai event itu sekali. iOS mendapat petunjuk instalasi manual. Status terpasang dibaca kembali agar tombol sesuai dengan keadaan browser.

```ts
if (isIOS()) {
  setShowIOSPrompt(true);

  return;
}
```
```ts
// A beforeinstallprompt event can be used only once, even if dismissed.
deferredPrompt.current = null;
setIsInstallable(false);
try {
```
[usePWAInstall.ts:24](../src/hooks/usePWAInstall.ts#L24-L28) · [usePWAInstall.ts:72](../src/hooks/usePWAInstall.ts#L72-L75)

### 5. Pembaruan aplikasi punya tombol muat ulang

Banner memberi tahu kasir saat pembaruan perlu dimuat. Tombol **Perbarui Aplikasi** meminta worker memuat ulang halaman. Worker juga memanggil `skipWaiting()` saat instalasi, jadi banner adalah petunjuk untuk memuat ulang halaman dan menyelesaikan pekerjaan sebelum klik.

```ts
const triggerUpdate = () => {
  updateServiceWorker(true);
};
```
```js
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});
```
[usePWAUpdate.ts:22](../src/hooks/usePWAUpdate.ts#L22-L24) · [sw.js:27](../src/sw.js#L27-L29)

### 6. Koneksi browser dan sesi server diperiksa terpisah

Status jaringan berasal dari `navigator.onLine`. Browser bisa tersambung sementara token Supabase sudah habis. Pada kondisi itu kasir masih bisa bekerja dengan sesi lokal. Saat permintaan Supabase menggantung, klien memakai batas waktu 15 detik.

```tsx
const checkActualConnectivity = (): boolean => navigator.onLine;
```
```ts
const timeout = setTimeout(abort, 15_000);

try {
  return await fetch(resource, { ...options, signal: controller.signal });
} finally {
```
[App.tsx:116](../src/App.tsx#L116) · [supabaseClient.ts:39](../src/lib/supabaseClient.ts#L39-L43)

## Penyimpanan browser dan sinkronisasi

### 7. Cache bacaan dan antrean perubahan memakai tempat berbeda

TanStack Query menyimpan hasil bacaan seperti dashboard ke IndexedDB `fsrms-query-cache`. Mesin sinkronisasi menyimpan perubahan yang belum terkirim ke `OFFLINE_MUTATION_QUEUE` di database browser utama. Worker punya penyimpanan ketiga melalui Cache Storage untuk file aplikasi. Dengan pemisahan ini, cache bacaan dapat diperbarui tanpa menghapus antrean penjualan.

```tsx
const createIndexedDBPersister = (dbName = 'fsrms-query-cache'): Persister => {
  const dbPromise = openDB<{ 'query-cache': { key: string; value: PersistedClient } }>(dbName, 1, {
```
```js
await db.put('OFFLINE_MUTATION_QUEUE', record);
```
[main.tsx:26](../src/main.tsx#L26-L27) · [storageEngine.js:955](../src/utils/storageEngine.js#L955) · [Cache aset aplikasi](../src/sw.js)

### 8. Adapter IndexedDB punya cadangan memori

Kode memakai antarmuka penyimpanan yang sama untuk IndexedDB dan cadangan memori. Jika browser menolak membuka IndexedDB, aplikasi masih bisa menjalankan operasi di memori. Dalam mode ini, perubahan lokal hanya bertahan selama konteks itu hidup. Tab dan worker juga punya memori masing-masing.

```js
try {
  return new IndexedDBAdapter(await openSecureDB());
} catch (err) {
  console.warn('Storage Engine: IndexedDB probe failed (e.g. Node/SSR environment, privacy mode, restricted context). Falling back to MemoryAdapter.', err);

  return new MemoryAdapter();
```
```ts
export interface StorageAdapter {
  get<T>(storeName: string, key: IDBValidKey): Promise<T | null | undefined>;
  put(storeName: string, value: unknown): Promise<unknown>;
  delete(storeName: string, key: IDBValidKey): Promise<void>;
```
[storageEngine.js:314](../src/utils/storageEngine.js#L314-L319) · [storageAdapter.ts:21](../src/utils/storageAdapter.ts#L21-L24)

### 9. Format hasil dashboard diberi versi

Cache query bisa bertahan hingga tujuh hari. Ketika laporan mendapat bentuk data baru, versi pada query key membuat dashboard meminta hasil yang cocok. Angka `2` diperkenalkan setelah hasil lama yang belum punya `hourlySales` membuat dashboard gagal terbuka.

```tsx
  persister,
  maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days cache validity
}}
```
```ts
// Earlier persisted results lack the hourly sales and refund ledger.
queryKey: ['dashboard-sales', 2, startOfDay],
```
[main.tsx:75](../src/main.tsx#L75-L77) · [useDashboardData.ts:116](../src/hooks/useDashboardData.ts#L116-L117) · [Tes dashboard dengan cache lama](../tests/responsive-layout.spec.ts)

### 10. Upgrade skema browser membersihkan cache lama secara terarah

Saat nama `therapist` berubah menjadi `barber`, migrasi IndexedDB v13 membersihkan cache kapster, jadwal, nota, dan walk-in yang bisa diambil ulang. Antrean transaksi dan Karantina memakai penyimpanan tersendiri. Hasil dashboard ditangani lewat query key pada keputusan sebelumnya.

```js
if (oldVersion > 0 && oldVersion < 13) {
  if (db.objectStoreNames.contains('LOCAL_THERAPIST_CACHE')) db.deleteObjectStore('LOCAL_THERAPIST_CACHE');
  transaction.objectStore('LOCAL_APPOINTMENT_CACHE').clear();
  transaction.objectStore('LOCAL_TRANSACTION_CACHE').clear();
  const state = transaction.objectStore('SYNC_ENGINE_STATE');

  state.delete('walk-in-cache');
  state.getAllKeys().then(keys => {
```
[storageEngine.js:127](../src/utils/storageEngine.js#L127-L134)

### 11. Data pelanggan lokal digabung dengan hasil server

Saat daftar pelanggan dimuat ulang, entri dari server dipakai untuk ID yang sudah dikenal. Cache lokal yang ID-nya belum ada pada hasil server ikut dipertahankan. Contohnya, pelanggan yang baru dibuat offline tetap muncul sampai sinkronisasi menyusul.

```tsx
const supabaseIds = new Set(mappedFromSupabase.map(c => c.id));
const pendingLocalOnly = existingLocal.filter(c => !supabaseIds.has(c.id));
const merged = [...mappedFromSupabase, ...pendingLocalOnly];
```
[App.tsx:350](../src/App.tsx#L350-L352)

### 12. Isi antrean dan ringkasan antrean dipisahkan

Isi perubahan dienkripsi dengan AES-GCM sebelum disimpan. Ringkasan seperti tipe, ID korelasi, jumlah percobaan, dan metadata pembayaran bisa dibaca tanpa membuka payload. Dashboard dan Queue Inspector memakai ringkasan untuk hitungan dan status.

```js
const encryptedPayload = await encryptData(mutationData, sessionToken);
```
```js
const record = {
  id: queueRecordId,
  encrypted: true,
  payload: encryptedPayload,
  type: mutationData.type,
  correlationId: correlationId,
  retryCount: 0,
  metadata,
  created_at: new Date().toISOString()
```
[storageEngine.js:937](../src/utils/storageEngine.js#L937) · [storageEngine.js:944](../src/utils/storageEngine.js#L944-L952)

### 13. Ukuran antrean dan bukti bayar dibatasi

Mesin memeriksa jumlah entri, ukuran antrean, dan ukuran satu payload. Batas pada kode adalah 500 entri, sekitar 10 MiB data antrean terserialisasi yang sudah ada, dan sekitar 2 MiB data terserialisasi per perubahan. Saat ruang browser menipis, kode mencoba mengecilkan lampiran gambar. Kalau penyimpanan tetap gagal, kasir mendapat kesalahan saat menyimpan.

```js
if (totalSize > 10 * 1024 * 1024) { // 10MB limit
  console.warn(`[MEM-PRESSURE] Total serialized queue size (${(totalSize / (1024*1024)).toFixed(2)} MB) exceeds 10MB SRE limit.`);
```
```js
if (payloadStr.length > 2 * 1024 * 1024) { // 2MB payload size limit
  const sizeErr = new Error(`Mutation payload size (${(payloadStr.length / (1024*1024)).toFixed(2)} MB) exceeds strict 2MB SRE limit. Ingestion of "${mutationData.type}" blocked.`);
```
```js
if (currentCount >= MAX_QUEUE_DEPTH) {
  if (isCritical || isNonCriticalBusiness || !isDroppable) {
    const overflowErr = new Error(`Queue overflow limit (500) reached. Mutation "${mutationData.type}" blocked.`);

    overflowErr.code = 'fsrms-backpressure-overflow';
```
```js
if (remaining < fiveMB) {
  // Safe hybrid cross-thread canvas compression
  if (mutationData.payload && mutationData.payload.offline_media && mutationData.payload.offline_media.startsWith('data:image')) {
```
[storageEngine.js:808](../src/utils/storageEngine.js#L808-L809) · [storageEngine.js:819](../src/utils/storageEngine.js#L819-L820) · [storageEngine.js:839](../src/utils/storageEngine.js#L839-L843) · [storageEngine.js:924](../src/utils/storageEngine.js#L924-L926)

### 14. Riwayat nota di perangkat punya batas umur

Saat antrean ditulis, mesin menjalankan pembersihan cache transaksi. Baris lokal berstatus `Done` dengan tanggal lebih dari tujuh hari dapat dibuang. Pemeriksaan ini berjalan pada cache nota. Antrean aktif dan Karantina tetap punya jalur penyimpanan sendiri.

```js
for (const item of items) {
  if (item.status === 'Done') {
    const itemDate = new Date(item.created_at).getTime();

    if (now - itemDate > sevenDaysMs) {
      await store.delete(item.id);
      console.log(`TTL Eviction: Removed transaction #${item.id} (older than 7 days).`);
```
[storageEngine.js:1170](../src/utils/storageEngine.js#L1170-L1176)

### 15. Satu mesin mengirim perubahan dari halaman dan worker

Halaman dapat meminta service worker mengirim perubahan. Worker menunggu `flushMutationQueue()` dan mengirim ringkasan hasil kembali ke halaman. Halaman juga punya jalur sinkronisasi langsung, berguna ketika worker tidak bisa menangani permintaan. Setelah sinkron, UI memuat ulang data penjualan dan produk yang terdampak.

```js
async function syncAndNotifyClients() {
  const result = await flushMutationQueue();

  if (!result) return;

  if (result.acknowledged || result.failed || result.pending || result.sessionRequired) {
    const clients = await self.clients.matchAll({ type: 'window' });
```
```tsx
if (isOnline) {
  queryClient.invalidateQueries({ queryKey: ['dashboard-sales'] });
  queryClient.invalidateQueries({ queryKey: ['transactions'] });
  void refreshProducts();
  fetchServices();
```
[sw.js:47](../src/sw.js#L47-L53) · [App.tsx:560](../src/App.tsx#L560-L564) · [Mesin sinkronisasi](../src/utils/syncEngine.js)

### 16. Tab dan service worker bergiliran mengirim antrean

Web Locks memberikan kunci `active_sync_lock` ke satu proses. Proses lain melewati giliran kalau kunci sedang dipegang. Jika Web Locks tidak dapat dipakai, mesin menggunakan kunci sementara di IndexedDB. Ini mengurangi risiko dua tab mengirim perubahan yang sama pada waktu bersamaan.

```js
try {
  return await navigator.locks.request('active_sync_lock', { ifAvailable: true }, async (lock) => {
    if (!lock) {
      console.log('[SYNC-CONCURRENCY] Failed to acquire lock via Web Locks API (another tab is active). Skipping sync.');

      return;
    }

    return runSyncCycle();
```
```js
const store = tx.objectStore('SYNC_ENGINE_STATE');
const lock = await store.get('active_sync_lock');
const now = scheduler.now();

if (lock && lock.isLocked && (now - lock.lockedAt < 10000)) {
```
[syncEngine.js:1109](../src/utils/syncEngine.js#L1109-L1117) · [syncEngine.js:1130](../src/utils/syncEngine.js#L1130-L1134)

### 17. Antrean mengirim data yang dibutuhkan lebih dulu

Pembukaan shift serta pembuatan pelanggan, layanan, kapster, dan booking didahulukan. Penjualan dan perubahan biasa menyusul, tautan nota ke pelanggan dikirim setelahnya, dan penutupan shift ditempatkan di akhir. Pada prioritas yang sama, urutan mengikuti waktu pembuatan. Mesin juga menggabungkan beberapa perubahan pelanggan yang sejenis.

```js
const parents = ['CREATE_CASH_SHIFT', 'CREATE_CUSTOMER', 'CREATE_SERVICE', 'CREATE_BARBER', 'CREATE_APPOINTMENT'];
const priority = (type) => parents.includes(type) ? 0 : type === 'CLOSE_CASH_SHIFT' ? 3 : type === 'ATTACH_TRANSACTION_CUSTOMER' ? 2 : 1;

// Walk-in updates and checkouts keep their relative order so payment frees the chair before its next use.
return finalMutations.sort((a, b) => {
```
```js
if (m.type === 'UPDATE_CUSTOMER' || m.type === 'ADD_CUSTOMER_VISIT') {
  if (coalescedMap.has(key)) {
    const existing = coalescedMap.get(key);

    // Coalesce visits delta
    existing.payload.totalVisits = (existing.payload.totalVisits || 0) + (m.payload.totalVisitsDelta || 1);
```
[syncEngine.js:172](../src/utils/syncEngine.js#L172-L176) · [syncEngine.js:151](../src/utils/syncEngine.js#L151-L156)

### 18. Konfirmasi server dan pembaruan cache dicatat bersama

Saat server menerima perubahan, mesin menghapus entri antrean dan memperbarui cache nota dalam transaksi IndexedDB yang sama. Untuk walk-in, ID korelasi ikut dicek supaya respons lama tidak menghapus perubahan yang lebih baru. Jika respons hilang, ID nota yang sama bisa dikirim lagi.

```js
const deleteTx = db.transaction(['OFFLINE_MUTATION_QUEUE', 'LOCAL_TRANSACTION_CACHE'], 'readwrite');
const queueStore = deleteTx.objectStore('OFFLINE_MUTATION_QUEUE');
const cacheStore = deleteTx.objectStore('LOCAL_TRANSACTION_CACHE');
const latest = await queueStore.get(targetId);

if (latest?.correlationId === mut.correlationId || mut.type !== 'UPSERT_WALK_IN') await queueStore.delete(targetId);
```
[syncEngine.js:828](../src/utils/syncEngine.js#L828-L833)

### 19. Retry dibedakan antara login ulang, konflik, dan gangguan jaringan

`401` meminta sesi baru sambil mempertahankan jatah retry. Konflik `409` langsung masuk Karantina. Kegagalan yang bisa dicoba ulang bertahan hingga lima percobaan. Jeda retry bertambah dengan sedikit variasi waktu. Kegagalan transportasi berulang bisa membuat pengiriman berhenti sementara.

```js
} else if (response.status === 401) {
  // A new login can resume the queue. Preserve the mutation and its retry budget.
  return waitForFreshSession();
} else if (response.status === 409) {
  failCount++;
  lastErrorMsg = `Sync conflict: ${await response.text()}`;
  await handleMutationFailure(mut, lastErrorMsg, true);
  if (mut.payload?.id) quarantinedEntityIds.add(mut.payload.id);
```
```js
const shouldQuarantine = isNonTransient || currentRetryCount >= 5;
```
```js

const delay = Math.pow(2, exp) * base + jitter;

return Math.min(delay, 60000); // cap max delay at 60s
```
[syncEngine.js:878](../src/utils/syncEngine.js#L878-L885) · [syncEngine.js:255](../src/utils/syncEngine.js#L255) · [syncEngine.js:121](../src/utils/syncEngine.js#L121-L124)

### 20. Karantina bisa dipulihkan setelah penyebabnya ditangani

Owner bisa mengembalikan entri ke antrean dari Queue Inspector. Pemindahan dilakukan dengan transaksi IndexedDB. Beberapa kasus punya pemulihan otomatis yang mengenali error spesifik, misalnya batas lama pada bukti bayar atau penjualan yang kehilangan shift induknya. Fitur **Clear Inspector** menghapus isi kedua antrean lokal.

```js
const tx = db.transaction(['OFFLINE_MUTATION_QUEUE', 'QUARANTINED_MUTATIONS', 'SYNC_ENGINE_STATE'], 'readwrite');
const restored = await restorePreparedMutation(tx, item, record);

await tx.done;
if (restored && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('pos-queue-updated'));

return restored;
```
```js
typeof media !== 'string' || !media.startsWith('data:image/') ||
!error.includes('22001') || !error.includes('character varying(512)')) continue;
```
[storageEngine.js:1049](../src/utils/storageEngine.js#L1049-L1055) · [storageEngine.js:1067](../src/utils/storageEngine.js#L1067-L1069) · [Kontrol antrean dan Karantina](../src/components/QueueInspector.tsx)

## Identitas operator dan hak akses

### 21. Akun staf dan akun teknis Supabase dipisahkan

Operator memakai akun di `public.users`. Edge Function memeriksa profil aktif dan memperoleh sesi Supabase dengan akun terminal sesuai peran. Kata sandi terminal tinggal di Edge Function. Satu peran bisa dipakai beberapa staf, sehingga identitas orang yang bekerja tetap ditulis pada data penjualan dan shift.

```ts
const terminalEmail = user.role === "Owner/Manager" ? TERMINAL_OWNER_EMAIL : TERMINAL_CASHIER_EMAIL;
const { data, error } = await serviceClient.auth.signInWithPassword({ email: terminalEmail, password: TERMINAL_PASSWORD });

if (error || !data?.session) {
  return Response.json({ error: "Gagal membuka sesi Supabase." }, { status: 503, headers: corsHeaders });
```
```tsx
processed_by: cashierId,
shift_id: activeShift?.id,
```
```tsx
cashier_id: cashierId,
operator_name: operatorName,
```
[index.ts:117](../supabase/functions/authenticate/index.ts#L117-L121) · [POSTerminalView.tsx:648](../src/components/POSTerminalView.tsx#L648-L649) · [POSTerminalView.tsx:279](../src/components/POSTerminalView.tsx#L279-L280)

### 22. Halaman dan worker memakai token aktif dari IndexedDB

Supabase client membaca token yang disimpan bersama URL dan anon key. Token dari proyek lain, token kosong, dan token kedaluwarsa tidak dipakai untuk akses staf. `auth_credentials` menyediakan token yang bisa dibaca worker. Salinan sesi profil untuk memulihkan tampilan login dienkripsi dengan kunci perangkat di IndexedDB.

```ts
async accessToken() {
  const credentials = await getSessionCredentials();

  if (!credentials || credentials.supabaseUrl !== url || credentials.supabaseAnonKey !== anonKey) {
    return null;
  }

  return getAuthenticatedSessionToken(credentials);
},
```
```js

  const expiresAt = credentials.expiresAt ?? readSessionClaims(token)?.exp;

  return typeof expiresAt === 'number' && expiresAt * 1000 > Date.now() ? token : null;
}
```
```ts
  iv: btoa(String.fromCharCode(...iv)),
  data: btoa(String.fromCharCode(...new Uint8Array(ciphertext)))
};

localStorage.setItem('fsrms_secure_auth', JSON.stringify(payload));
```
[supabaseClient.ts:20](../src/lib/supabaseClient.ts#L20-L28) · [storageEngine.js:660](../src/utils/storageEngine.js#L660-L664) · [useAuth.ts:58](../src/hooks/useAuth.ts#L58-L62)

### 23. Login offline memakai kredensial yang pernah diverifikasi

Login online pertama menyimpan profil serta hasil PBKDF2 dan salt di browser. Verifikasi offline berlaku sampai 30 hari dari login online yang menyimpan data itu. Sesi lokal hasil login punya masa berlaku delapan jam. Kasir dapat memakai POS dan menyimpan transaksi lokal, lalu harus masuk kembali untuk mengirim antrean jika sesi server habis.

```js
offlineCacheExpiresAt: Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60),
supabaseSessionExpiresAt: expiresAt || 0,
```
```js
const inputHash = await hashPassword(password, record.passwordSalt);

if (inputHash !== record.passwordHash) {
  return { success: false, profile: null, error: 'Email/username atau password salah.' };
```
```ts
const LOCAL_SESSION_SECONDS = 8 * 60 * 60;
```
```ts
access_token: '',
expires_at: 0,
local_expires_at: Math.floor(Date.now() / 1000) + LOCAL_SESSION_SECONDS,
user: mappedUser
```
[storageEngine.js:373](../src/utils/storageEngine.js#L373-L374) · [storageEngine.js:419](../src/utils/storageEngine.js#L419-L422) · [useAuth.ts:46](../src/hooks/useAuth.ts#L46) · [useAuth.ts:380](../src/hooks/useAuth.ts#L380-L383)

### 24. Menu memakai peran, database juga menerapkan RLS

Role menentukan menu Owner dan Kasir yang terlihat. Di PostgreSQL, Row-Level Security menentukan baris yang boleh dibaca atau diubah. Contohnya, kebijakan produk memberi Owner hak untuk mengelola katalog dan memberi Kasir hak baca produk aktif. Bagian produk mengambil peran dari identitas terminal di `auth.users`.

```tsx
(!mobile || !item.mobileShortcut) &&
(item.allowed !== 'owner' || userRole === 'Owner/Manager') &&
(item.allowed !== 'pos' || userRole !== 'Terapis')),
```
```sql
CREATE POLICY products_owner ON public.products FOR ALL TO authenticated
    USING ((SELECT public.retail_terminal_role()) = 'Owner/Manager')
    WITH CHECK ((SELECT public.retail_terminal_role()) = 'Owner/Manager');

CREATE POLICY products_cashier_read ON public.products FOR SELECT TO authenticated
    USING (archived_at IS NULL AND (SELECT public.retail_terminal_role()) = 'Kasir/Front Desk');
```
[NavigationGroups.tsx:47](../src/components/NavigationGroups.tsx#L47-L49) · [20261228010000_retail_products.sql:34](../supabase/migrations/20261228010000_retail_products.sql#L34-L39) · [RLS layanan dan diskon](../supabase/migrations/20260611000003_rls_fix_kasir_write_access.sql)

### 25. Catatan audit memakai identitas operator nyata untuk transaksi dan shift

Akun teknis Supabase mewakili peran. Ketika trigger audit mencatat perubahan transaksi atau shift, fungsi mengambil `processed_by` atau `cashier_id` dari baris yang berubah. Ini membantu menelusuri siapa yang menangani penjualan atau shift tersebut.

```sql
IF TG_TABLE_NAME = 'transactions' THEN
    v_user_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.processed_by ELSE NEW.processed_by END;
ELSIF TG_TABLE_NAME = 'cash_shifts' THEN
    v_user_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.cashier_id ELSE NEW.cashier_id END;
```
[20260611000005_rls_audit_trail_identity.sql:53](../supabase/migrations/20260611000005_rls_audit_trail_identity.sql#L53-L56)

### 26. PIN layar dan PIN persetujuan punya fungsi berbeda

**PIN Layar Kasir** membuka terminal untuk akun yang terdaftar pada browser itu. Pendaftaran perlu kata sandi akun dan pemeriksaan online. Setelah lima PIN salah, server menunda percobaan lima menit. **PIN Owner untuk Void dan Refund** dipakai saat menyetujui koreksi pembayaran. Keduanya diatur di **Pengaturan & Sinkronisasi**.

```tsx
<TerminalPinSettings key={currentUser.id} configured={terminalAccounts().some(account => account.id === currentUser.id)}
  isOnline={isOnline} onSave={async (password, pin) => {
    const result = await configureTerminalPin(password, pin);

    if (result.success) setPinRevision(value => value + 1);

    return result;
  }} />
{userRole === 'Owner/Manager' && <OwnerVoidPin isOnline={isOnline} ownerId={currentUser.id} />}
```
```sql
    failed_attempts = CASE WHEN entry.failed_attempts >= 4 THEN 0 ELSE entry.failed_attempts + 1 END,
    locked_until = CASE WHEN entry.failed_attempts >= 4 THEN now() + interval '5 minutes' END
WHERE device_key = device;
```
[App.tsx:1839](../src/App.tsx#L1839-L1847) · [20261228040000_terminal_pin.sql:43](../supabase/migrations/20261228040000_terminal_pin.sql#L43-L45) · [Pemeriksaan PIN koreksi](../supabase/migrations/20261228030000_cash_out_and_refunds.sql)

### 27. Ganti operator menunggu shift dan antrean lama selesai

Layar dapat dikunci saat kasir meninggalkan terminal. Untuk berpindah akun, aplikasi memeriksa shift lokal, antrean aktif, Karantina, dan shift terbuka di server. Kasir yang sama masih punya jalur kata sandi untuk membuka layar. Saat akun berganti, hak akses mengikuti akun baru.

```tsx
if (localShift) return { success: false, error: 'Buka layar dengan akun saat ini dan tutup shift sebelum berganti kasir.' };
if (pending || quarantined) return { success: false, error: 'Selesaikan antrean sinkronisasi sebelum berganti kasir.' };
const { supabase } = await import('./lib/supabaseClient');
const { data, error } = await supabase.from('cash_shifts').select('id')
  .eq('cashier_id', currentUser.id).eq('status', 'Open').limit(1).maybeSingle();

if (error) throw error;
if (data) return { success: false, error: 'Tutup shift pada akun saat ini sebelum berganti kasir.' };
```
```tsx
{terminalLocked && <TerminalLock currentId={currentUser.id} currentName={currentUser.nama_lengkap}
  isOnline={isOnline} onPin={unlockWithPin} onPassword={async password => {
    let result = await handleLogin(currentUser.email, password);

    if (!result.success && !navigator.onLine && currentUser.username) result = await handleLogin(currentUser.username, password);
    if (result.success) unlockTerminal();

    return result;
  }} />}
```
[App.tsx:1293](../src/App.tsx#L1293-L1300) · [App.tsx:1945](../src/App.tsx#L1945-L1953)

## Checkout dan katalog

### 28. Checkout mencoba server dulu dan menyimpan layanan secara lokal bila perlu

POS membuat ID nota sejak awal. Dengan koneksi dan token aktif, POS mencoba menyimpan ke Supabase. Jika jaringan atau sesi menghalangi pengiriman, transaksi layanan bisa disimpan sebagai pending di browser. Kesalahan validasi dari server seperti konflik harga ditampilkan ke kasir. Penjualan produk memerlukan penyelesaian online karena stok harus dikonfirmasi.

```tsx
let pending = true;
const canSend = isOnline && getAuthenticatedSessionToken(await getSessionCredentials());

if (hasRetailItems && !canSend) throw new Error('Sambungkan internet dan masuk kembali untuk menjual produk.');
if (canSend) {
  const { supabase } = await import('../lib/supabaseClient');
  let result;

  try {
```
```tsx
}

if (pending) {
  await safeAddToQueue({ type: 'CREATE_TRANSACTION', payload: tx });
  onRefreshQueues();
```
[POSTerminalView.tsx:687](../src/components/POSTerminalView.tsx#L687-L695) · [POSTerminalView.tsx:708](../src/components/POSTerminalView.tsx#L708-L712)

### 29. Nota dan rincian memakai tabel berbeda

`transactions` berisi satu baris per nota. `transaction_items` berisi satu baris per jenis item atau penugasan kapster. Contohnya, satu nota bisa berisi dua potong rambut dan satu pomade. Rincian menyimpan harga satuan, jumlah, nama layanan atau produk, nama kapster, serta persentase komisi yang dipakai saat penjualan.

```tsx
items: cartItems.map(item => ({
  service_id: item.service_id,
  product_id: item.product_id,
  price_at_sale: item.harga_jual,
  quantity: item.quantity,
  barber_id: item.barber_id,
  commission_rate: item.commission_rate,
  service_name: item.service_id ? item.nama_layanan : undefined,
  product_name: item.product_id ? item.nama_layanan : undefined,
```
```sql
INSERT INTO transaction_items(transaction_id, service_id, product_id, price_at_sale, quantity, barber_id,
    commission_rate, service_name, barber_name, product_name)
SELECT sale_id, l.service_id, l.product_id, l.price_at_sale, l.quantity, l.barber_id,
    CASE WHEN l.product_id IS NOT NULL THEN 0 ELSE l.commission_rate END,
    coalesce(l.service_name, s.nama_layanan), l.barber_name, p.name
FROM jsonb_to_recordset(lines) AS l(service_id uuid, product_id uuid, price_at_sale numeric, quantity integer, barber_id uuid,
```
[POSTerminalView.tsx:670](../src/components/POSTerminalView.tsx#L670-L678) · [20261228020000_checkout_options.sql:170](../supabase/migrations/20261228020000_checkout_options.sql#L170-L175) · [Penambahan jumlah item](../supabase/migrations/20261222000000_pos_shift_operator_and_item_quantity.sql)

### 30. Penyimpanan nota dan penyelesaian layanan dilakukan dalam satu transaksi database

Aplikasi memanggil fungsi PostgreSQL `complete_pos_sale` lewat API. Fungsi menyimpan nota dan rincian, lalu menyelesaikan booking atau walk-in yang ditautkan. Jika salah satu langkah gagal, perubahan database dalam panggilan itu dibatalkan. Unggah lampiran dilakukan lebih dahulu lewat layanan Storage.

```ts
return client.rpc('complete_pos_sale', { sale: { ...sale, offline_media: media, cart: undefined, items: undefined, shift_opening: undefined }, lines: sale.items });
```
```sql
UPDATE transactions SET status = 'Done', synchronized_at = now() WHERE id = sale_id;
UPDATE appointments SET status = 'Done' WHERE id = (sale->>'appointment_id')::uuid;
UPDATE walk_ins SET status = 'Done' WHERE id = (sale->>'walk_in_id')::uuid;
RETURN sale_id;
```
[posSales.ts:82](../src/lib/posSales.ts#L82) · [20261228020000_checkout_options.sql:180](../supabase/migrations/20261228020000_checkout_options.sql#L180-L183)

### 31. ID nota mencegah penjualan ganda saat dikirim ulang

Jika koneksi putus setelah server menyimpan nota, browser bisa mengulang permintaan dengan ID yang sama. PostgreSQL mengunci proses berdasarkan ID nota. Nota yang sudah `Done` atau `Voided` dikembalikan sebagai hasil yang sama. Ini disebut *idempotensi*.

```tsx
const txId = crypto.randomUUID();
```
```sql
PERFORM pg_advisory_xact_lock(hashtext(sale_id::text));
SELECT status INTO existing_status FROM transactions WHERE id = sale_id;
IF existing_status IN ('Done', 'Voided') THEN RETURN sale_id; END IF;
```
[POSTerminalView.tsx:619](../src/components/POSTerminalView.tsx#L619) · [20261228020000_checkout_options.sql:74](../supabase/migrations/20261228020000_checkout_options.sql#L74-L76)

### 32. Harga dan jumlah akhir diperiksa dari katalog di server

Database mencocokkan harga kiriman dengan harga layanan atau produk aktif dan menghitung subtotal dari harga katalog dikali jumlah. Jika harga berbeda, `PT409` menjadi respons HTTP 409. Penjualan online harus diperbaiki dari katalog terbaru. Nota offline yang sudah dibayar dengan harga lama masuk Karantina dengan nominal asli saat pertama kali dikirim.

```sql
SELECT round(sum(coalesce(s.harga_jual, p.sell_price) * l.quantity)),
```
```sql
IF prices_match IS NOT TRUE THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Harga layanan atau produk tidak cocok dengan katalog.';
END IF;
```
[20261228020000_checkout_options.sql:78](../supabase/migrations/20261228020000_checkout_options.sql#L78) · [20261228020000_checkout_options.sql:90](../supabase/migrations/20261228020000_checkout_options.sql#L90-L92) · [Tes harga Rp1, harga cocok, dan pengiriman ulang](../supabase/tests/complete_pos_sale.sql)

### 33. Validasi uang berlaku di formulir dan database

POS memakai pemeriksa nominal yang sama untuk saldo shift, pembayaran tunai, diskon, dan tip. Nilai maksimum sesuai kolom `NUMERIC(12,2)`. Saldo nol diterima. Formulir memberi tahu masalah sebelum kasir menyimpan, dan fungsi checkout memeriksa batas total serta syarat pembayaran sebelum menyelesaikan nota.

```ts
// POS amounts are stored as NUMERIC(12,2).
export const MAX_MONEY_AMOUNT = 9_999_999_999.99;
```
```tsx
const { amount: startingCash, error: startingCashError } = validateShiftCashInput(startingCashInput);
const { amount: actualCash, error: actualCashError } = validateShiftCashInput(actualCashInput);
const isOpenShiftReady = startingCash !== null && isOperatorNameValid && hasCashierId && isAuthReady && !isShiftSaving;
const isCloseShiftReady = !!activeShift?.id && actualCash !== null && isAuthReady && !isShiftSaving;
```
```sql
IF due > 9999999999.99 THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'Total pembayaran melebihi batas nominal.';
END IF;
```
[posSales.ts:10](../src/lib/posSales.ts#L10-L11) · [POSTerminalView.tsx:270](../src/components/POSTerminalView.tsx#L270-L273) · [20261228020000_checkout_options.sql:119](../supabase/migrations/20261228020000_checkout_options.sql#L119-L121)

### 34. Pembayaran campur menyimpan rincian tiap metode

Nota menyimpan jumlah per metode pada `payment_parts`. Bayar campur memerlukan dua metode atau lebih dengan jumlah pas sebesar total. Misalnya dari Rp70.000 yang dibayar Rp20.000 tunai dan Rp50.000 QRIS, uang laci bertambah Rp20.000. Kembalian dihitung dari bagian tunainya.

```sql
IF (SELECT count(*) FROM jsonb_each(parts)) < 2 OR EXISTS (
    SELECT 1 FROM jsonb_each(parts) p WHERE p.key NOT IN ('Cash', 'QRIS', 'Bank Transfer')
        OR jsonb_typeof(p.value) <> 'number'
) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'Pilih minimal dua metode bayar campur.';
```
```sql
) OR (SELECT sum(value::numeric) FROM jsonb_each_text(parts)) <> due THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'Jumlah bayar campur harus sama dengan total nota.';
END IF;
```
```ts
export function paymentShare(sale: PaymentSummary, method: SinglePaymentMethod) {
  return Number(sale.payment_method === 'Split'
    ? sale.payment_parts?.[method] ?? 0
    : sale.payment_method === method ? sale.total_amount ?? 0 : 0);
}
```
[20261228020000_checkout_options.sql:127](../supabase/migrations/20261228020000_checkout_options.sql#L127-L131) · [20261228020000_checkout_options.sql:136](../supabase/migrations/20261228020000_checkout_options.sql#L136-L138) · [posSales.ts:48](../src/lib/posSales.ts#L48-L52)

### 35. Diskon dan tip dihitung dengan tujuan berbeda

Diskon pelanggan mengikuti aturan katalog diskon, lalu potongan manual dalam rupiah bulat ditambahkan selama total diskon tidak melampaui subtotal. Tip menambah yang dibayar pelanggan dan harus ditujukan kepada kapster yang tercantum pada nota. Tip dipisahkan dari pendapatan toko di laporan.

```sql
    discount := least(subtotal, coalesce(discount, 0)) + manual;
    IF discount > subtotal OR discount IS DISTINCT FROM (sale->>'discount_amount')::numeric THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE = 'Diskon melebihi subtotal atau diskon pelanggan berubah.';
    END IF;
ELSE
    discount := least(subtotal, greatest(0, round(coalesce((sale->>'discount_amount')::numeric, 0))));
```
```sql
    SELECT 1 FROM jsonb_to_recordset(lines) AS l(barber_id uuid, service_id uuid)
    WHERE l.barber_id = tip_barber AND l.service_id IS NOT NULL
) THEN
    RAISE SQLSTATE 'PT422' USING MESSAGE = 'Pilih kapster yang melayani nota ini untuk menerima tip.';
```
```sql
due := subtotal - discount + tip;
```
[20261228020000_checkout_options.sql:111](../supabase/migrations/20261228020000_checkout_options.sql#L111-L116) · [20261228020000_checkout_options.sql:99](../supabase/migrations/20261228020000_checkout_options.sql#L99-L102) · [20261228020000_checkout_options.sql:118](../supabase/migrations/20261228020000_checkout_options.sql#L118)

### 36. Stok ritel diperbarui bersama penyelesaian nota

Ketika nota menjadi `Done`, database mengurangi stok produk dengan syarat stok mencukupi, produk aktif, dan harga masih cocok. Dua kasir yang menjual barang terakhir bergantung pada pemeriksaan yang sama di server. Rincian produk pada nota selesai juga dilindungi dari perubahan langsung. Void dan refund mengembalikan unit yang tercatat.

```sql
UPDATE public.products SET stock = stock - line.units
WHERE id = line.product_id AND archived_at IS NULL AND stock >= line.units
  AND sell_price = line.min_price AND sell_price = line.max_price;
IF NOT FOUND THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Stok atau harga produk berubah. Periksa kembali keranjang.';
```
```sql
SELECT status INTO sale_status FROM public.transactions WHERE id = OLD.transaction_id FOR UPDATE;
IF sale_status IN ('Done', 'Voided') THEN
    RAISE EXCEPTION 'Rincian produk pada nota yang sudah selesai tidak dapat diubah.';
END IF;
```
[20261228010000_retail_products.sql:103](../supabase/migrations/20261228010000_retail_products.sql#L103-L107) · [20261228010000_retail_products.sql:69](../supabase/migrations/20261228010000_retail_products.sql#L69-L72) · [Tes perlindungan stok dan peran](../supabase/tests/retail_products.sql)

### 37. Katalog memakai arsip dan deaktivasi untuk menjaga riwayat

Owner dapat menonaktifkan layanan atau mengarsipkan produk. Produk aktif punya SKU unik tanpa membedakan kapitalisasi. Baris katalog dan snapshot pada rincian nota tetap tersedia untuk membaca penjualan lama.

```tsx
const { error } = await supabase.from('services').update({ is_active: false }).eq('id', id);
```
```tsx
const { data, error: archiveError } = await supabase.from('products').update({ archived_at: new Date().toISOString() })
  .eq('id', product.id).eq('updated_at', product.updated_at).select('id').maybeSingle();
```
```sql
CREATE UNIQUE INDEX products_active_sku ON public.products (lower(trim(sku))) WHERE archived_at IS NULL;
```
[App.tsx:853](../src/App.tsx#L853) · [RetailProductsView.tsx:99](../src/components/RetailProductsView.tsx#L99-L100) · [20261228010000_retail_products.sql:14](../supabase/migrations/20261228010000_retail_products.sql#L14)

### 38. Bukti bayar offline punya opsi nama pengirim dan foto

Untuk pembayaran digital offline, kasir dapat mencatat nama pengirim atau memilih foto sebagai bukti. Foto baru dikompresi dengan target 150 KiB. Ketika terkirim, file masuk ke bucket privat `transaction-receipts` dengan nama berdasarkan ID nota, dan database menyimpan path. Pergantian dari Base64 di kolom nota ke file ini memperbaiki error batas 512 karakter.

```tsx
offline_sender: requiresOfflineVerification && offlineVerificationMode === 'sender' ? sender : undefined,
offline_media: paymentMethod !== 'Cash' && offlineVerificationMode === 'photo' ? compressedImageMeta?.base64 : undefined,
```
```ts
export const RECEIPT_BUCKET = 'transaction-receipts';
export const RECEIPT_TARGET_BYTES = 150 * 1024;
```
```ts
const path = `${transactionId}.${format === 'jpeg' ? 'jpg' : format}`;
const { error } = await supabase.storage.from(RECEIPT_BUCKET).upload(
  path,
  base64ToBlob(media, contentType),
  { contentType, upsert: false },
);
```
[POSTerminalView.tsx:664](../src/components/POSTerminalView.tsx#L664-L665) · [transactionReceipt.ts:4](../src/lib/transactionReceipt.ts#L4-L5) · [transactionReceipt.ts:17](../src/lib/transactionReceipt.ts#L17-L22) · [Pengaturan bucket dan akses bukti bayar](../supabase/migrations/20260526000006_secure_storage.sql)

### 39. Keranjang aktif dan pesanan terbuka disimpan dengan cara berbeda

Keranjang aktif dicadangkan ke `sessionStorage` untuk kasir di tab itu. **Simpan Pesanan Terbuka** memindahkan isi ke IndexedDB dengan kunci akun kasir, sehingga kasir dapat melayani pelanggan lain dan melanjutkannya dari browser yang sama. Saat dilanjutkan, POS mengambil data katalog terbaru yang tersedia dan menghapus salinan pesanan terbuka dalam transaksi lokal.

```tsx
if (cart.length > 0) {
  sessionStorage.setItem(cartBackupKey, JSON.stringify(currentDraft));
} else {
```
```tsx
const billPrefix = `open-bill:${cashierId}:`;
```
```tsx
const store = transaction.objectStore('SYNC_ENGINE_STATE');

if (!await store.get(bill.id)) throw new Error('Pesanan sudah dibuka di tab lain.');
const refreshed = bill.cart.map((line): CartItem => {
  if (line.treatment) return { quantity: line.quantity, lineId: line.lineId, barber_id: line.barber_id,
    treatment: treatments.find(row => row.id === line.treatment.id) ?? line.treatment };
```
```tsx
sessionStorage.setItem(cartBackupKey, JSON.stringify({ ...bill, cart: refreshed }));
await store.delete(bill.id);
await transaction.done;
```
[POSTerminalView.tsx:161](../src/components/POSTerminalView.tsx#L161-L163) · [POSTerminalView.tsx:139](../src/components/POSTerminalView.tsx#L139) · [POSTerminalView.tsx:888](../src/components/POSTerminalView.tsx#L888-L893) · [POSTerminalView.tsx:898](../src/components/POSTerminalView.tsx#L898-L900)

### 40. Struk dibentuk dari satu data nota untuk beberapa keluaran

Preview memakai bagian terstruktur dari nota. Cetak termal memakai teks berlebar 32 atau 48 karakter untuk kertas 58 atau 80 mm. Aplikasi juga menyediakan cetak browser dan membuka draf WhatsApp yang bisa dikirim kasir. Web Bluetooth membutuhkan browser dan printer BLE yang kompatibel, serta URL HTTPS atau localhost.

```ts
const columns = width === 58 ? 32 : width === 80 ? 48 : null;
const divider = columns ? '-'.repeat(columns) : '';
const amountRow = (label: string, value: string) => {
```
```tsx
const message = encodeURIComponent(receiptText(receipt));

window.open(`https://wa.me/${number}?text=${message}`, '_blank', 'noopener,noreferrer');
```
```tsx
<button onClick={() => window.print()} className="btn-secondary w-full min-h-12 justify-center">Cetak melalui browser</button>
```
[receiptPrinter.ts:63](../src/lib/receiptPrinter.ts#L63-L65) · [ReceiptModal.tsx:66](../src/components/pos/ReceiptModal.tsx#L66-L68) · [ReceiptModal.tsx:138](../src/components/pos/ReceiptModal.tsx#L138)

## Shift dan koreksi pembayaran

### 41. Pembukaan dan penutupan shift adalah dua perubahan tersendiri

Kasir menyatakan saldo awal dan mulai melayani setelah ada shift aktif. POS memakai ID shift yang sama pada penjualan dan penutupan. Jika offline, pembukaan dan penutupan dapat masuk antrean dengan ID perubahan berbeda. Pengiriman ulang pembukaan mengabaikan duplikat agar shift yang sudah tutup tetap tutup.

```tsx
if (!saved) {
  await safeAddToQueue({ type: 'CREATE_CASH_SHIFT', payload });
  onRefreshQueues();
}

await saveActiveShift(payload);
```
```tsx
if (!saved) {
  await safeAddToQueue({ type: 'CLOSE_CASH_SHIFT', payload });
  onRefreshQueues();
}

await clearActiveShift();
setActiveShift(null);
```
```ts
  start_time: shift.start_time,
}, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle();

if (result.error || result.data) return result;
```
[POSTerminalView.tsx:305](../src/components/POSTerminalView.tsx#L305-L310) · [POSTerminalView.tsx:355](../src/components/POSTerminalView.tsx#L355-L361) · [cashShiftSync.ts:30](../src/utils/cashShiftSync.ts#L30-L34)

### 42. Pembukaan shift bisa dipulihkan dari penjualan offline

Penjualan lokal membawa salinan data pembukaan. Jika shift induk belum ditemukan, sinkronisasi bisa mengembalikan pembukaan dengan ID, kasir, jam, dan saldo awal yang sama. Untuk penjualan lama, kode juga mencoba membaca shift aktif di browser. Jalur penutupan sendiri masih mencari baris shift di server, sehingga entri penutupan yang tersisa sendirian dapat terus mendapat `404`.

```tsx
shift_id: activeShift?.id,
shift_opening: activeShift ?? undefined,
```
```ts
// Older queued sales have no snapshot. Their active shift may still be in IndexedDB.
const shift = matchesSale(sale.shift_opening) ? sale.shift_opening : await loadLocalShift();

if (!matchesSale(shift)) {
  return {
    error: {
      code: '23503',
```
```ts
if (!existing.data) {
  return { data: null, error: { message: 'Cash shift opening has not been synchronized.' }, status: 404 };
}
```
[POSTerminalView.tsx:649](../src/components/POSTerminalView.tsx#L649-L650) · [cashShiftSync.ts:62](../src/utils/cashShiftSync.ts#L62-L68) · [cashShiftSync.ts:91](../src/utils/cashShiftSync.ts#L91-L93)

### 43. Kas seharusnya dibedakan dari uang yang dihitung kasir

Kas seharusnya dihitung dari saldo awal plus bagian tunai penjualan, dikurangi kas keluar dan refund tunai. Browser ikut menghitung penjualan shift yang masih tertunda dan menyaring ID yang sudah ada di server. Pada penutupan, database menghitung ulang dari catatan yang sudah diterima. Kasir memasukkan jumlah uang fisik agar selisihnya terlihat.

```ts
return Math.round((Number(shift.starting_cash) + sales.reduce((total, row) => total + paymentShare(row, 'Cash'), 0) - outflow) * 100) / 100;
```
```sql
IF NEW.status = 'Closed' AND OLD.status = 'Open' THEN
    NEW.expected_cash := NEW.starting_cash + cash_sales_for_shift(NEW.id) - drawer_outflow(NEW.id);
END IF;
```
```tsx
const calculatedVariance = actualCash === null ? null : actualCash - shiftSummary.expectedCash;
```
[posSales.ts:144](../src/lib/posSales.ts#L144) · [20261228030000_cash_out_and_refunds.sql:57](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L57-L59) · [DashboardView.tsx:394](../src/components/DashboardView.tsx#L394)

### 44. Kas keluar dicatat sebagai pengeluaran shift

Pengeluaran laci seperti membeli perlengkapan punya ID, nominal, alasan, dan shift sendiri. Database memeriksa shift dan saldo yang bisa dikeluarkan sebelum mencatatnya. Angka tersebut menjadi pengurang kas dalam penutupan dan rekap shift.

```sql
CREATE TABLE public.cash_expenses (
    id uuid PRIMARY KEY,
    shift_id uuid NOT NULL REFERENCES public.cash_shifts(id) ON DELETE RESTRICT,
    amount numeric(12,2) NOT NULL CHECK (amount > 0),
    reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 200),
    created_at timestamptz NOT NULL DEFAULT now()
);
```
```sql
IF amount > drawer.starting_cash + public.cash_sales_for_shift(shift) - public.drawer_outflow(shift) THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Nominal kas keluar melebihi saldo laci.';
END IF;
```
[20261228030000_cash_out_and_refunds.sql:3](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L3-L9) · [20261228030000_cash_out_and_refunds.sql:83](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L83-L85)

### 45. Void hari ini dan refund hari sebelumnya menjaga jejak perubahan

Void dengan PIN Owner mengubah status nota hari ini menjadi `Voided`. Refund penuh untuk nota hari sebelumnya membuat satu baris `sale_refunds` per nota, memerlukan Owner online, shift aktif, alasan, dan PIN persetujuan. Owner mengembalikan uang lewat metode pembayaran asal. Sistem mencatat koreksi, mengurangi bagian tunai dari laci saat refund, mengembalikan produk ke stok, dan menyimpan nota asli.

```sql
UPDATE public.transactions SET status = 'Voided',
    voided_by = (SELECT owner_id FROM public.owner_void_pin WHERE id), voided_at = now(), void_reason = trim(reason)
WHERE id = sale_id AND status = 'Done'
    AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date
    AND NOT EXISTS (SELECT 1 FROM public.sale_refunds r WHERE r.sale_id = void_pos_sale.sale_id);
```
```sql
CREATE TABLE public.sale_refunds (
    sale_id uuid PRIMARY KEY REFERENCES public.transactions(id) ON DELETE RESTRICT,
    shift_id uuid NOT NULL REFERENCES public.cash_shifts(id) ON DELETE RESTRICT,
    approved_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    amount numeric(12,2) NOT NULL CHECK (amount >= 0),
    cash_amount numeric(12,2) NOT NULL CHECK (cash_amount BETWEEN 0 AND amount),
```
```sql
INSERT INTO public.sale_refunds (sale_id, shift_id, approved_by, amount, cash_amount, tip_amount, reason)
VALUES (sale_id, shift, (SELECT owner_id FROM public.owner_void_pin WHERE id), sale.total_amount, cash_paid, sale.tip_amount, trim(reason));
```
[20261228030000_cash_out_and_refunds.sql:122](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L122-L126) · [20261228030000_cash_out_and_refunds.sql:12](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L12-L17) · [20261228030000_cash_out_and_refunds.sql:157](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L157-L158) · [Cara mencatat refund](changes/34-kas-keluar-dan-refund.md)

### 46. Perubahan status selesai dijaga saat data lama dikirim ulang

Update walk-in yang terlambat dapat datang setelah pelanggan sudah membayar. Trigger mempertahankan status `Done` atau `Cancelled`. Untuk pembatalan nota, perubahan langsung ke `Voided` dilindungi dengan trigger, sehingga pengguna melewati fungsi persetujuan yang benar.

```sql
    IF OLD.status IN ('Done', 'Cancelled') THEN RETURN OLD; END IF;
    RETURN NEW;
END;
```
```sql
CREATE TRIGGER enforce_void_pin BEFORE INSERT OR UPDATE OR DELETE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.enforce_void_pin();
```
[20261223030000_preserve_pos_records.sql:19](../supabase/migrations/20261223030000_preserve_pos_records.sql#L19-L21) · [20261223010000_barbershop_mvp.sql:160](../supabase/migrations/20261223010000_barbershop_mvp.sql#L160) · [Aturan trigger pembatalan terbaru](../supabase/migrations/20261223020000_pos_shift_totals_and_void_guard.sql)

## Pelanggan dan jadwal kapster

### 47. Pengisian profil pelanggan dapat dipisah dari pembayaran

Nota bisa selesai dengan pelanggan tamu. Jika staf melengkapi nama atau nomor setelah pembayaran, perubahan `ATTACH_TRANSACTION_CUSTOMER` menunggu pelanggan dan nota tersedia. Trigger menjaga tautan pelanggan yang sudah tersimpan ketika mutasi lama dikirim ulang.

```tsx
await safeAddToQueue({ type: 'ATTACH_TRANSACTION_CUSTOMER', payload: {
  id: lastTransactionId, customer_id: finalCustId, customer_name: finalCustName, customer_phone: finalCustPhone,
} });

if (typeof sessionStorage !== 'undefined') {
  const debugTxStr = sessionStorage.getItem('fsrms_last_tx_debug');
```
```js
} else if (mut.type === 'ATTACH_TRANSACTION_CUSTOMER') {
  const { id, customer_id, customer_name, customer_phone } = mut.payload;
  const { data, error, status } = await supabase.from('transactions')
    .update({ customer_id, customer_name, customer_phone }).eq('id', id).select('id').maybeSingle();

  response = { ok: !!data && !error, status: !data && !error ? 409 : status,
    text: async () => JSON.stringify(error || 'Transaction could not be found for customer capture') };
```
[POSTerminalView.tsx:804](../src/components/POSTerminalView.tsx#L804-L809) · [syncEngine.js:645](../src/utils/syncEngine.js#L645-L651) · [Pencegahan tautan pelanggan terhapus saat replay](../supabase/migrations/20260607000002_preserve_customer_on_replay.sql)

### 48. Loyalitas memakai catatan satu per nota

Trigger menambahkan kunjungan dan nominal bagi nota selesai yang punya pelanggan. Catatan memakai ID transaksi sebagai kunci, sehingga pengiriman ulang memperbarui entri yang sama. Void menghapus entri loyalitasnya. Kolom email dan tipe pelanggan disimpan langsung pada profil pelanggan.

```sql
IF NEW.status = 'Done' AND NEW.customer_id IS NOT NULL THEN
    INSERT INTO customer_loyalty_ledger (transaction_id, customer_id, amount, visits_count)
    VALUES (NEW.id, NEW.customer_id, NEW.total_amount, 1)
    ON CONFLICT (transaction_id) DO UPDATE SET
        customer_id = EXCLUDED.customer_id,
        amount = EXCLUDED.amount;
ELSIF NEW.status = 'Voided' THEN
    DELETE FROM customer_loyalty_ledger WHERE transaction_id = NEW.id;
```
```sql
ALTER TABLE public.customers
    ADD COLUMN IF NOT EXISTS email varchar(255),
    ADD COLUMN IF NOT EXISTS customer_type text NOT NULL DEFAULT 'STANDARD'
```
[20260607000001_harden_crm_metadata.sql:24](../supabase/migrations/20260607000001_harden_crm_metadata.sql#L24-L31) · [20261223050000_customer_contact_fields.sql:3](../supabase/migrations/20261223050000_customer_contact_fields.sql#L3-L5)

### 49. Nama kapster di database dipindahkan lewat migrasi rename

Skema beralih dari nama lama `therapists` ke `barbers` tanpa membuat salinan tabel. Relasinya ikut berganti nama, termasuk `appointments.barber_id` dan baris nota. Beberapa file SQL awal masih memakai nama lama karena dijalankan sebelum migrasi ini.

```sql
ALTER TABLE public.therapists RENAME TO barbers;
ALTER TABLE public.appointments RENAME COLUMN therapist_id TO barber_id;
ALTER TABLE public.walk_ins RENAME COLUMN therapist_id TO barber_id;
ALTER TABLE public.transaction_items RENAME COLUMN therapist_id TO barber_id;
ALTER TABLE public.transaction_items RENAME COLUMN therapist_name TO barber_name;
```
[20261223040000_rename_therapists_to_barbers.sql:3](../supabase/migrations/20261223040000_rename_therapists_to_barbers.sql#L3-L7)

### 50. Jadwal memeriksa bentrok dengan durasi layanan

Booking pukul 10.00 selama 45 menit bertabrakan dengan booking pukul 10.30 untuk kapster yang sama. Formulir memberi tahu bentrok dari jadwal yang tersedia. Trigger database juga memeriksa rentang waktu ketika booking disimpan, dengan mengabaikan booking yang dibatalkan.

```sql
AND a.status <> 'Cancelled'
AND NEW.status <> 'Cancelled'
AND NEW.appointment_ts < a.appointment_ts + (s.duration_minutes * INTERVAL '1 minute')
AND a.appointment_ts < NEW.appointment_ts + (v_service_duration * INTERVAL '1 minute')
```
[20261223040000_rename_therapists_to_barbers.sql:51](../supabase/migrations/20261223040000_rename_therapists_to_barbers.sql#L51-L54) · [Pemeriksaan bentrok di formulir](../src/components/AppointmentsView.tsx)

### 51. Ubah jadwal memeriksa apakah booking masih sama

Perubahan jadwal mencocokkan status, waktu, dan kapster lama saat membuat permintaan. Jika perangkat lain sudah memindahkan atau menyelesaikan booking itu, perubahan berdasarkan data lama tidak menimpa keadaan baru.

```tsx
.update({ appointment_ts: updated.appointment_ts, barber_id: updated.barber_id })
.eq('id', original.id)
.eq('status', 'Scheduled')
.eq('appointment_ts', original.appointment_ts)
.eq('barber_id', original.barber_id)
.select('id')
```
[App.tsx:1117](../src/App.tsx#L1117-L1122)

### 52. Walk-in memisahkan antrean tunggu, kursi aktif, dan pembayaran

Walk-in dimulai dari `Waiting`. Saat pelanggan ditangani, status berubah ke `In Progress` dengan kapster yang dipilih. Indeks unik parsial memberi satu walk-in aktif per kapster. Setelah dibayar, checkout mengubah status menjadi `Done`, sehingga kursi kembali tersedia. Data antrean bisa ditampilkan bersama perubahan lokal yang belum terkirim.

```sql
);
CREATE UNIQUE INDEX walk_in_one_active_chair ON public.walk_ins(therapist_id) WHERE status = 'In Progress';
ALTER TABLE public.walk_ins ENABLE ROW LEVEL SECURITY;
```
```tsx
setEntries([...merged.values()].filter(row => row.status === 'Waiting' || row.status === 'In Progress').sort((a,b) => a.created_at.localeCompare(b.created_at)));
```
```sql
UPDATE walk_ins SET status = 'Done' WHERE id = (sale->>'walk_in_id')::uuid;
```
[20261223010000_barbershop_mvp.sql:21](../supabase/migrations/20261223010000_barbershop_mvp.sql#L21-L23) · [WalkInView.tsx:57](../src/components/WalkInView.tsx#L57) · [20261228020000_checkout_options.sql:182](../supabase/migrations/20261228020000_checkout_options.sql#L182)

## Laporan, tampilan, dan diagnosis

### 53. Kalender bisnis mengikuti WIB

Jadwal, batas hari laporan, void, dan refund mengikuti zona `Asia/Jakarta`. Misalnya, penjualan pukul 00.15 WIB masuk tanggal baru meskipun jam UTC masih tanggal sebelumnya. Filter database memakai awal hari termasuk dan awal hari berikutnya sebagai batas eksklusif.

```ts
export function jakartaDayBounds(day = jakartaDate()): [string, string] {
  const start = new Date(`${day}T00:00:00+07:00`).toISOString();
  const end = new Date(`${addCalendarDays(day, 1)}T00:00:00+07:00`).toISOString();

  return [start, end];
}
```
```ts
.gte('created_at', startOfYesterday)
.lt('created_at', endOfDay).overrideTypes<DashboardSale[], { merge: false }>();
```
```sql
IF sale.status IS DISTINCT FROM 'Done' OR (sale.created_at AT TIME ZONE 'Asia/Jakarta')::date >= (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RETURN 'Refund hanya tersedia untuk nota selesai dari hari sebelumnya.';
```
[jakartaCalendar.ts:31](../src/lib/jakartaCalendar.ts#L31-L36) · [useDashboardData.ts:139](../src/hooks/useDashboardData.ts#L139-L140) · [20261228030000_cash_out_and_refunds.sql:146](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L146-L147)

### 54. Dashboard memakai data rinci untuk hari ini dan agregat untuk riwayat

Grafik per jam membaca transaksi dan refund dari hari ini. Riwayat yang lebih panjang memakai `v_daily_revenue`, yang menjumlahkan penjualan bersih setelah tip dan menaruh nilai negatif refund pada tanggal pengembalian. Jika view gagal dimuat, kode menggunakan hasil penjualan langsung sebagai cadangan. Cadangan itu tidak mengurangi refund pada seri riwayat.

```ts
.from('v_daily_revenue')
.select('date, total')
.order('date', { ascending: true }).overrideTypes<{ date: string; total: number }[], { merge: false }>();
```
```sql
SELECT created_at, total_amount - tip_amount AS net FROM public.transactions WHERE status = 'Done'
UNION ALL
SELECT created_at, tip_amount - amount AS net FROM public.sale_refunds
```
```ts
const { data: fallbackTxs, error: fallbackError } = await supabase
  .from('transactions')
  .select('total_amount, tip_amount, created_at')
  .eq('status', 'Done').overrideTypes<Pick<DashboardSale, 'created_at' | 'tip_amount' | 'total_amount'>[], { merge: false }>();
```
[useDashboardData.ts:161](../src/hooks/useDashboardData.ts#L161-L163) · [20261228030000_cash_out_and_refunds.sql:181](../supabase/migrations/20261228030000_cash_out_and_refunds.sql#L181-L183) · [useDashboardData.ts:174](../src/hooks/useDashboardData.ts#L174-L177)

### 55. Penjualan lokal ditambahkan ke dashboard berdasarkan ID

Owner bisa melihat transaksi yang masih tertunda. Dashboard membentuk himpunan ID nota yang sudah muncul di server dan mengeluarkan ID yang sama dari antrean yang ditambahkan ke ringkasan harian. Setelah server mengakui transaksi, antarmuka memuat ulang data yang terkait.

```tsx
const unpostedQueue = useMemo(() => {
  const postedIds = new Set(onlineSalesData.recentTransactionIds);

  return offlineQueue.filter(item => item.type !== 'CREATE_TRANSACTION' || !postedIds.has(item.id));
}, [offlineQueue, onlineSalesData.recentTransactionIds]);

```
```tsx
const totalSalesToday = useMemo(() => selectRevenue(onlineSalesData.sum, unpostedQueue, startOfDay), [onlineSalesData.sum, unpostedQueue, startOfDay]);
const successTransactionsCount = useMemo(() => selectTransactionCount(onlineSalesData.count, unpostedQueue, startOfDay), [onlineSalesData.count, unpostedQueue, startOfDay]);
```
[App.tsx:510](../src/App.tsx#L510-L515) · [App.tsx:516](../src/App.tsx#L516-L517)

### 56. Komisi dibagi menurut nilai layanan dan dikoreksi pada tanggal refund

Untuk setiap layanan, kode memakai bagian subtotal layanan setelah diskon, dikali tarif kapster yang disimpan saat checkout. Tip dicatat untuk kapster penerima. Nota void dikeluarkan dari rekap. Refund mengurangi komisi dan tip pada hari pengembalian dana.

```ts
export function commissionForLine(line: OfflineTransactionItem, sale: Pick<ReceiptData, 'items' | 'total_amount' | 'tip_amount'>) {
  const subtotal = sale.items.reduce((sum, item) => sum + item.price_at_sale * item.quantity, 0);
  const gross = line.price_at_sale * line.quantity;
  const net = subtotal > 0 ? gross * (Number(sale.total_amount) - Number(sale.tip_amount ?? 0)) / subtotal : 0;

  return Math.round(Math.max(0, net) * (line.commission_rate ?? 0) / 100);
}
```
```tsx
Komisi dihitung dari pendapatan bersih per layanan setelah diskon.
Refund mengurangi komisi dan tip pada tanggal pengembalian dana. Nota void dikecualikan.
```
[posSales.ts:96](../src/lib/posSales.ts#L96-L102) · [SalesHistoryView.tsx:296](../src/components/SalesHistoryView.tsx#L296-L297)

### 57. Ekspor laporan memakai CSV dengan pembacaan per halaman

Laporan penjualan, komisi, dan rekap shift tutup dapat diunduh sebagai CSV. Kode mengambil data laporan per halaman, memberi penanda UTF-8, dan memperlakukan masukan yang menyerupai rumus sebagai teks. Owner dapat meninjau saldo awal, kas keluar, refund, kas yang dihitung, dan selisih pada shift lama.

```ts
return '\uFEFF' + rows.map(row => row.map(value => {
  if (typeof value === 'number') return String(value);
  const text = value ?? '';
  const cleaned = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text) ? "'" + text : text;

  return '"' + cleaned.replaceAll('"', '""') + '"';
```
```ts
const pageSize = 200;
const rows: T[] = [];

for (let start = 0; ; start += pageSize) {
  const { data, error } = await load(start, start + pageSize - 1);

  if (error) throw new Error(error.message);
```
[reportCsv.ts:4](../src/lib/reportCsv.ts#L4-L9) · [reportCsv.ts:27](../src/lib/reportCsv.ts#L27-L33) · [Rekap shift tutup](../src/components/ShiftHistory.tsx)

### 58. Tampilan memakai token desain, nama toko bersama, dan layout responsif

Warna utama disimpan di `index.css`, lalu komponen menggunakan kelas seperti `bg-surface` dan `border-border`. Nama toko berasal dari `brand.ts` dan dipakai juga pada manifest maupun struk. POS memilih sidebar atau navigasi ringkas berdasarkan ukuran dan orientasi. Kelompok menu berasal dari satu definisi yang dipakai tampilan berbeda.

```css
--color-surface: var(--color-brand-white);
--color-primary: #205C5A;
--color-secondary: var(--color-brand-teal);
```
```ts
export const SHOP_NAME = 'Fenina Barbershop';
```
```tsx
const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? !window.matchMedia("(min-width: 80rem), (min-width: 56rem) and (orientation: landscape)").matches : false);
const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
```
[index.css:18](../src/index.css#L18-L20) · [brand.ts:1](../src/brand.ts#L1) · [App.tsx:137](../src/App.tsx#L137-L138) · [Definisi menu Owner dan Kasir](../src/components/NavigationGroups.tsx)

### 59. Flag lokal tetap membedakan sebagian alur checkout

`CHECKOUT_V2_ENABLED` dibaca dari `localStorage`. Alur itu memengaruhi langkah pengisian data pelanggan setelah checkout. Flag browser dan `checkout_version` pada payload mempunyai tujuan berbeda. Mesin sync memakai `checkout_version` untuk memilih cara menyimpan nota saat replay.

```js
CHECKOUT_V2_ENABLED:        false,  // Phase 4: new checkout flow
```
```tsx
const CHECKOUT_V2_ENABLED = getFlag('CHECKOUT_V2_ENABLED');
```
```js
} else if (isTransaction && mut.payload.checkout_version === 1) {
  const { data, error, status } = await completeSale(supabase, mut.payload, true);

  response = { ok: !error, status, text: async () => JSON.stringify(error || data) };
```
[featureFlags.js:11](../src/utils/featureFlags.js#L11) · [POSTerminalView.tsx:98](../src/components/POSTerminalView.tsx#L98) · [syncEngine.js:652](../src/utils/syncEngine.js#L652-L655)

### 60. Log perilaku dan telemetri punya catatan terstruktur

ID korelasi menghubungkan kegagalan, retry, dan pemindahan satu perubahan ke Karantina. Catatan lokal memakai format peristiwa berversi dan memiliki batas jumlah. Telemetri yang dikirim disaring dari data pribadi dan punya antrean pengiriman tersendiri, sehingga kegagalan pengiriman telemetri dapat ditangani terpisah dari penjualan.

```js
schemaVersion: 1,
eventId:       crypto.randomUUID(),
correlationId: event.correlationId || event.trace_id || 'NO_CORRELATION',
eventType:     event.event_type || event.eventType,
layer:         event.layer,
```
```ts
const rawProps = raw.properties ?? {};
const sanitizedProps = sanitize(rawProps);
const cappedProps = enforcePayloadSizeLimit(sanitizedProps);
const payloadBytes = measurePayloadBytes(cappedProps);
```
```ts
const providerNames = this.config.providers.map(p => p.name);
const maxRetries = this.config.maxRetriesBeforeDLQ ?? 10;
const pending = await this.queue.getPending(providerNames, maxRetries, this.config.batchSize);
const batch = pending;
```
[observability.js:25](../src/utils/observability.js#L25-L29) · [TelemetryAdapter.ts:158](../src/utils/telemetry/TelemetryAdapter.ts#L158-L161) · [TelemetryAdapter.ts:218](../src/utils/telemetry/TelemetryAdapter.ts#L218-L221)

### 61. Pemeriksaan integritas server menunggu sesi Owner

Pemeriksaan lokal membaca kondisi penyimpanan browser. Pemeriksaan database berjalan dengan sesi Owner yang masih valid dan mencari rincian nota yatim, draf lama, dan transaksi selesai dengan total nol. Ini membantu membedakan masalah pada browser dengan data yang sudah tersimpan di server.

```js
if (runDbChecks && supabase && hasOwnerServerSession(await getSessionCredentials())) {
  try {
    const checks = [
      ['check_orphan_transaction_items', 'ORPHAN_ITEMS', 'HIGH'],
      ['check_stale_drafts', 'STALE_DRAFTS', 'MEDIUM'],
      ['check_zero_amount_transactions', 'ZERO_AMOUNT_DONE', 'HIGH'],
    ];
```
[integrityChecker.js:26](../src/utils/integrityChecker.js#L26-L32)

### 62. Banner sinkronisasi memakai ambang tingkat kegagalan

Siklus dengan setidaknya separuh upaya gagal diklasifikasikan `CRITICAL`. Satu gagal dari satu upaya sudah memenuhi ambang ini. Banner memakai teks umum tentang kerusakan data atau antrean penuh ketika event tidak membawa pesan khusus. Untuk diagnosis, lihat jenis perubahan, status, dan ID korelasi di Queue Inspector.

```js
const failureRate = failCount / totalAttempted;
```
```js
status: failureRate >= 0.50 ? 'CRITICAL'
      : failureRate >= 0.10 ? 'WARNING'
      : 'NORMAL'
```
```tsx
CRITICAL SYSTEM HARD FAILURE: {hardFailure.reason || hardFailure.message || 'System corruption or queue overflow detected. Operations frozen.'}
```
[syncEngine.js:954](../src/utils/syncEngine.js#L954) · [syncEngine.js:962](../src/utils/syncEngine.js#L962-L964) · [App.tsx:1380](../src/App.tsx#L1380)

## Menjalankan proyek dan menguji perubahan

### 63. Container memakai build dua tahap dan layanan lokal dibatasi ke loopback

Node memasang dependensi dari lockfile dan membangun file statis. Image Nginx hanya membawa hasil build dan konfigurasi penyajian. Compose membuka port ke loopback, sementara Postgres, Auth, Storage, REST, dan fungsi berkomunikasi di jaringan Compose. Konfigurasi produksi bisa berbeda dari topologi lokal ini.
```
FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
```
```
FROM nginx:1.31.6-alpine3.24
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
```
```yaml
ports:
  - "127.0.0.1:${POS_PORT:-8080}:80"
volumes:
```
[Dockerfile:1](../Dockerfile#L1-L5) · [Dockerfile:15](../Dockerfile#L15-L17) · [compose.yaml:20](../compose.yaml#L20-L22)

### 64. Aplikasi menerima URL dan anon key saat build

Build frontend membaca `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Compose menyetel URL publik untuk Nginx dan memberi konfigurasi tersebut ke build. Kredensial akun terminal dan service-role berada pada konfigurasi server. Jika URL build berubah, bundle frontend perlu dibangun ulang.
```
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
RUN npm run build
```
```ts
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
```
[Dockerfile:11](../Dockerfile#L11-L13) · [supabaseClient.ts:4](../src/lib/supabaseClient.ts#L4-L5) · [Penggunaan konfigurasi server](../supabase/functions/authenticate/index.ts)

### 65. Migrasi dicatat per file dan REST menunggu migrasi selesai

Runner lokal menerapkan skema dasar lalu file migrasi bertanggal sesuai urutan nama. PostgreSQL mengambil kunci migrasi agar dua runner tidak menulis bersamaan. Setiap file dan catatan penerapannya disimpan dalam satu transaksi. Setelah selesai, runner meminta PostgREST memuat ulang skema, sehingga API mengenal kolom dan fungsi baru.

```sh
SELECT pg_advisory_lock(hashtext('system-pos compose migrations'));
CREATE SCHEMA IF NOT EXISTS pos_local;
CREATE TABLE IF NOT EXISTS pos_local.migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
```
```sh
printf "\nINSERT INTO pos_local.migrations (name) VALUES ('%s');\n" "$name"
printf '%s\n' 'COMMIT;' '\endif'
```
```sh
printf '%s\n' "NOTIFY pgrst, 'reload schema';"
```
```yaml
migrate:
  condition: service_completed_successfully
```
[migrate.sh:31](../supabase/docker/migrate.sh#L31-L35) · [migrate.sh:25](../supabase/docker/migrate.sh#L25-L26) · [migrate.sh:50](../supabase/docker/migrate.sh#L50) · [compose.yaml:125](../compose.yaml#L125-L126)

### 66. Data demo dijalankan terpisah setelah migrasi

Compose lokal menyiapkan akun uji, katalog, pesanan, dan riwayat dengan file seed. Demo memakai tanggal WIB saat dijalankan. `docker compose up` menggunakan ulang volume dan riwayat migrasi. `fresh-run.sh` menghapus volume lokal database dan Storage sebelum menjalankan build, migrasi, serta seed dari awal.

```sh
append_migration demo-barbershop.sql docker/demo-barbershop.sql
append_migration demo-dashboard-history.sql docker/demo-dashboard-history.sql
append_migration demo-products.sql docker/demo-products.sql
```
```sql
seeded_at timestamptz := now();
today date := (seeded_at AT TIME ZONE 'Asia/Jakarta')::date;
month_start date := date_trunc('month', today::timestamp)::date;
```
```sh
compose down --volumes --remove-orphans

printf '%s\n' 'Building System POS and applying migrations and demo seeds...'
compose up --build --detach --wait --wait-timeout 180
```
[migrate.sh:47](../supabase/docker/migrate.sh#L47-L49) · [demo-dashboard-history.sql:4](../supabase/docker/demo-dashboard-history.sql#L4-L6) · [fresh-run.sh:15](../scripts/fresh-run.sh#L15-L18) · [Akun untuk pengujian lokal](ACCOUNTS.md)

### 67. Server menetapkan kebijakan browser dan pengambilan versi worker

Nginx, Vercel, dan Netlify punya konfigurasi header. `Content-Security-Policy` menentukan asal yang boleh dipakai untuk script, koneksi, gambar, font, dan embedding. Nginx lokal memberi batas ukuran request Storage yang cukup untuk lampiran lama dan overhead upload. Worker dan manifest punya aturan agar browser memeriksa perubahan tiap kali diambil.

```nginx
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
```
```nginx
# Allow legacy receipt photos plus multipart form overhead.
client_max_body_size 6m;
set $storage http://storage:5000;
```
```json
"key": "Cache-Control",
"value": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"
```
[nginx.conf:21](../nginx.conf#L21-L23) · [proxy.conf:25](../supabase/docker/proxy.conf#L25-L27) · [vercel.json:7](../vercel.json#L7-L8) · [Header pada Netlify](../netlify.toml)

### 68. Lint dan pemeriksaan tipe masuk alur CI

`npm run lint` menjalankan Oxlint dan `tsc --noEmit`. Oxlint menolak `any` eksplisit, TypeScript menolak `any` implisit dan memerlukan pengecekan tipe pada nilai dari `catch`. `npm run lint:fix` merapikan baris kosong dengan ESLint Stylistic. Peringatan React tetap ditampilkan dan pemeriksaan gagal jika ada kesalahan. Workflow CI juga menjalankan unit test Vitest dan build produksi. Fungsi Edge dieksekusi di lingkungan Deno dan dikecualikan dari `tsconfig` aplikasi.

```json
"lint": "oxlint && npm run typecheck",
"lint:fix": "oxlint --fix",
"typecheck": "tsc --noEmit",
```
```json
"typescript/no-explicit-any": "error",
"@stylistic/padded-blocks": ["error", "never"],
"@stylistic/no-multiple-empty-lines": ["error", { "max": 1, "maxBOF": 0, "maxEOF": 0 }],
```
```json
"noImplicitAny": true,
"useUnknownInCatchVariables": true
```
```yaml
  run: npx vitest run

- name: Build Production Application
  run: npm run build
```
[package.json:10](../package.json#L10-L12) · [.oxlintrc.json:17](../.oxlintrc.json#L17-L19) · [tsconfig.json:26](../tsconfig.json#L26-L27) · [ci.yml:30](../.github/workflows/ci.yml#L30-L33)

### 69. Tes memakai lapisan yang sesuai dengan aturan yang diperiksa

Vitest memeriksa fungsi dan sinkronisasi dengan IndexedDB simulasi. Playwright memeriksa alur browser, seperti checkout dan ukuran layar. Konfigurasi browser standar memblokir worker agar permintaan tetap bisa ditangkap oleh mock. Untuk aturan database, tes SQL memakai role pengguna dan `ROLLBACK`, sehingga cocok untuk mengecek harga, stok, refund, serta PIN pada database lokal yang sudah dimigrasikan.

```ts
import 'fake-indexeddb/auto';
import { afterEach, assert, beforeEach, expect, it, vi } from 'vitest';
```
```ts
/* Block service workers to prevent background requests bypassing mocks and causing timeouts */
serviceWorkers: 'block',
```
```sql
SET LOCAL ROLE authenticated;
```
```sql
ROLLBACK;
```
[syncEngine.receipt.test.ts:1](../src/utils/syncEngine.receipt.test.ts#L1-L2) · [playwright.config.ts:28](../playwright.config.ts#L28-L29) · [complete_pos_sale.sql:29](../supabase/tests/complete_pos_sale.sql#L29) · [complete_pos_sale.sql:75](../supabase/tests/complete_pos_sale.sql#L75) · [Cara menjalankan pengujian](../README.md)
