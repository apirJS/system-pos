# AuraDesk — Offline-First POS & Barbershop Management System (PWA)

<div align="center">

![React 19](https://img.shields.io/badge/React-19.0.1-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.0-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Database_%26_Auth-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![PWA Ready](https://img.shields.io/badge/PWA-Standalone_App-D98897?style=for-the-badge&logo=pwa&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-Unit_Tested-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)

<p align="center">
  <b>AuraDesk</b> is an offline-first Point of Sale (POS) and appointment scheduling PWA for <i>Fenina Barbershop</i>.
</p>

</div>

---

## 🌟 Key Features

### 🛒 1. Smart POS Terminal

- Build a service cart, assign a barber to each service, apply customer and manual discounts, and record a tip for a barber on the receipt.
- Split payment across cash, QRIS, and bank transfer. Hold an open bill and resume it on the same browser and cashier account.
- Record cash expenses during an open shift. Owners can record full refunds for earlier receipts with their approval PIN.
- Sell retail products alongside services in one receipt. Retail checkout needs an internet connection so stock can be checked before the sale is saved.
- Open **Produk Ritel** to search by name, SKU, or category. Owners can add, edit, and remove products from the catalog. Checkout deducts stock, and a PIN-approved void restores it.
- Checkout validates each service price against the server catalog. An offline receipt with an outdated price goes to Quarantine with its original amount.
- Open and close shifts with validated cash amounts. The POS and Dashboard use the same close-shift dialog.
- Save transfer and QRIS proof images while offline.
- Choose a Jakarta date in **Riwayat Transaksi** to see separate tables for receipts and refunds. Open a receipt's three-dot menu and select **Lihat / Cetak** to print a 58 mm or 80 mm receipt, open a WhatsApp draft, or view a synced payment photo with an active session.
- Choose **Void** from the menu on an eligible same-day sale and enter the reason and owner PIN. Owners can choose **Refund** on eligible earlier receipts.

### 📶 2. Reliable Offline-First Architecture

- IndexedDB caches app data and stores queued changes with AES-GCM encryption.
- Pending changes sync to Supabase when the connection and server session are active. If the session expires during a sale or proof upload, sign in again to resume the queue.

### 📱 3. Native Progressive Web App (PWA)

- Install AuraDesk from a supported desktop or mobile browser. Settings shows the install prompt or instructions for iOS Safari.
- The service worker caches app assets for offline use.

### 📅 4. Booking & Appointment Matrix

- View the daily schedule by barber, move between dates, or see the Monday–Sunday agenda. The calendar uses Jakarta time (WIB), and new bookings use the selected date.
- When online, open a scheduled booking and choose **Ubah Jadwal** to change its date, time, or barber. The app checks for overlaps before saving.
- In **Antrean Walk-in**, check chair availability and choose a barber in the queue table. Open a guest's three-dot menu to start service, open POS for payment once service starts, or cancel the visit.
- Track booking status and send an appointment to POS for payment.

### 👥 5. Customer Database & Staff RBAC

- Track customer contact details, visit counts, spending, and loyalty tiers.
- Browse long lists a page at a time across customer and staff records, catalogs, bookings, receipts, and sync queues.
- Owners manage services, staff, and barber commission rates. Cashiers handle day-to-day checkout.
- Set a screen PIN for each account on a shared browser. Close the current shift and finish syncing before switching cashiers. [Try the demo workflow](docs/ACCOUNTS.md#test-the-terminal-pin-and-cashier-switch)
- Forms show what to correct before invalid entries reach the server or offline queue.

### 📊 6. Owner dashboard

- Review today's bookings and hourly revenue for the full Jakarta day. In **Grafik Pendapatan**, choose a period and use **CSV** to export it. The chart adjusts its date labels to fit the available space.
- Export transactions, commissions, and closed shifts as CSV files that open in Excel. The commission report follows the date selected in **Riwayat Transaksi**. Exports include all records for the selected date or range across pages.
- Review closed shifts by their Jakarta closing dates in **Riwayat Transaksi → Rekap Shift Lama**.

---

## 🏗️ System Architecture

```
                               ┌────────────────────────────────┐
                               │     AuraDesk React 19 PWA      │
                               └───────────────┬────────────────┘
                                               │
                                 ┌─────────────┴─────────────┐
                                 ▼                           ▼
                     ┌───────────────────────┐   ┌───────────────────────┐
                     │ IndexedDB Local Queue │   │   React Query Cache   │
                     │  (AES-GCM Encrypted)  │   │  (Offline-First Store)│
                     └───────────┬───────────┘   └───────────┬───────────┘
                                 │                           │
                                 │ (Network Status Check)    │
                                 ├─────────── Offline ───────┤ (Reads from local DB)
                                 │                           │
                                 ▼ (Sync with active login)  │
                     ┌───────────────────────────────────────▼───┐
                     │                 Supabase Backend            │
                     │    (PostgreSQL, Row-Level Security, Auth)   │
                     └───────────────────────────────────────────┘
```

---

## 🛠️ Tech Stack & Dependencies

- **Frontend Core**: React 19, TypeScript ~5.8, Vite 6.2
- **Styling**: Tailwind CSS v4, Lucide React Icons, Motion (Framer Motion)
- **Database & Sync**: Supabase JS SDK, `idb` (IndexedDB Wrapper), TanStack Query v5
- **Testing**: Vitest (Unit Tests), Playwright (E2E Tests)
- **Deployment**: Vercel / Netlify / Nginx PWA Ready

---

## 🚀 Getting Started

### Local Docker Setup

Start Docker, then run this from the repository root.

```sh
docker compose up --build -d --wait --remove-orphans
```

Open AuraDesk and sign in with a demo Owner or Cashier account. Nginx serves the app and forwards API requests to local Supabase. On a fresh database, Compose applies migrations and loads the Barbershop demo using the current Jakarta date and time (WIB). Set `POS_PORT` to use a different host port. [AuraDesk](http://localhost:8080) · [Demo accounts](docs/ACCOUNTS.md)

Sign in as Owner and open **Dashboard → Grafik Pendapatan** to explore six weeks of recent activity and monthly sales samples from the current year and the previous three. [C23 · Sales history demo](docs/changes/23-riwayat-penjualan-demo.md)

The local demo includes six retail products, including one out-of-stock item. Open **Produk Ritel** to view them or select **Produk** in Terminal POS to sell them. [C30 · Retail products](docs/changes/30-produk-ritel-dan-stok.md)

| Task                                                | Command                                                                                                                                                                           |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check migration logs                                | `docker compose logs migrate`                                                                                                                                                     |
| Check app and proxy logs                            | `docker compose logs nginx`                                                                                                                                                       |
| Stop and keep local data                            | `docker compose down`                                                                                                                                                             |
| Apply pending demo updates to a running local stack | `docker compose run --rm --no-deps migrate`                                                                                                                                       |
| Reset the demo                                      | `sh scripts/fresh-run.sh` rebuilds the local database with fresh demo data. Reload any open demo tabs. On the first visit after reset, the browser clears the old local session and offline queue, then opens the sign-in page. [Windows instructions](docs/ACCOUNTS.md#fresh-local-run) · [Reset behavior](docs/changes/46-reset-sesi-demo-lokal.md) |

### Vite Development

Use Node.js 20.19+ on the 20.x line, 22.13+ on the 22.x line, or 24+. Create `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for a configured Supabase backend. Then run the following commands from the repository root.

```sh
npm ci
npm run dev
```

Open the Vite app at [http://localhost:3000](http://localhost:3000).

---

## 📦 Available Scripts

| Script              | Description                                        |
| :------------------ | :------------------------------------------------- |
| `npm run dev`       | Runs the development server with HMR on port 3000  |
| `npm run build`     | Builds the production bundle & PWA service worker  |
| `npm run preview`   | Previews the production build locally              |
| `npm run lint`      | Runs Oxlint and then checks TypeScript types       |
| `npm run lint:fix`  | Applies Oxlint fixes, including blank-line spacing |
| `npm run typecheck` | Checks TypeScript types only                       |
| `npx vitest run`    | Executes all unit test suites using Vitest         |
| `npm run test:e2e`  | Runs Playwright end-to-end tests in Microsoft Edge |

### Verification

To run the responsive layout, checkout, calendar, pagination, and action menu tests against Docker, set `POS_TEST_BASE_URL` to `http://localhost:8080` and run `npm run test:e2e -- tests/responsive-layout.spec.ts tests/pagination.spec.ts`.

To verify catalog prices, apply the latest migrations with `docker compose run --rm --no-deps migrate`. In PowerShell, run the SQL regression test against the local demo database. It rolls back its test data.

```powershell
Get-Content -Raw .\supabase\tests\complete_pos_sale.sql |
  docker compose exec -T db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1
```

Run the same command with `retail_products.sql`, `checkout_options.sql`, `cash_out_and_refunds.sql`, and `terminal_pin.sql` in `supabase/tests/` to verify inventory, checkout, drawer operations, refunds, and PIN limits.

For a manual sync check, sign in as cashier, open a shift, go offline, then complete a transfer or QRIS sale with a proof image. Reconnect and sign in again if prompted. Open the receipt in **Riwayat Transaksi** and select **Lihat foto bukti pembayaran**. Check **Queue Inspector** under **Pengaturan & Sinkronisasi** to confirm the sale left the queue.

---

## Upgrade Notes

Apply the Supabase migrations and redeploy the `authenticate` Edge Function when upgrading. The database renames `therapists` to `barbers` and related fields to `barber_id` and `barber_name`. Update integrations that use the old names. Sync pending work on older builds before deploying the update. The current app clears outdated browser caches and no longer reads legacy mutation formats.

## Project docs

- [Compare the original and current workflows](docs/BEFORE_AFTER.md)
- [Track recommendations and physical-device checks](docs/PROGRESS_CHECKLIST.md)
- [Explore the technical decisions and source code](docs/TECHNICAL_DECISIONS.md)
- [Project references and source materials](docs/references/)
- [How AI was used on this project](docs/REASON_TO_USE_AI.md)

## Change summary

| Code  | Change                                                                                 | Summary                                                                                              | Commits                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `C01` | [POS and cash shift sync](docs/changes/01-sinkronisasi-pos.md)                              | Share the authenticated session across the app and worker and replay shift changes safely.           | [`9cf1b10`](https://github.com/apirJS/system-pos/commit/9cf1b102b44b82349f17948c56790102ccd7420f)                                                                                                                                                                                                                                                                                                          |
| `C02` | [Service catalog](docs/changes/02-katalog-layanan.md)                                       | Restrict catalog writes to owners and save service duration online and offline.                      | [`245810c`](https://github.com/apirJS/system-pos/commit/245810ce0cfc5c3c5f33c5b93f5dac44ccc04e4b)                                                                                                                                                                                                                                                                                                          |
| `C03` | [PWA installation](docs/changes/03-instalasi-pwa.md)                                        | Restore the install prompt and manifest icons.                                                       | [`d1c5705`](https://github.com/apirJS/system-pos/commit/d1c5705950ad835ee33e0763e3e563cb7936da10)                                                                                                                                                                                                                                                                                                          |
| `C04` | [Connection policy](docs/changes/04-kebijakan-koneksi.md)                                   | Remove the invalid telemetry source from the CSP.                                                    | [`830ab31`](https://github.com/apirJS/system-pos/commit/830ab31e7d141f027bbe0c86c61cdbdc636aef93)                                                                                                                                                                                                                                                                                                          |
| `C05` | [Local Docker and demo data](docs/changes/05-docker-dan-data-demo.md)                       | Run AuraDesk and Supabase with migrations, test accounts, and a reset script.                        | [`ba4452d`](https://github.com/apirJS/system-pos/commit/ba4452dd24ecee4e9df095ee4d6d99a171dad12c)                                                                                                                                                                                                                                                                                                          |
| `C06` | [Nginx service](docs/changes/06-layanan-nginx.md)                                           | Serve the frontend and proxy Supabase through `nginx` on port 8080.                                  | [`1fddd80`](https://github.com/apirJS/system-pos/commit/1fddd8000f89229dbeb199c0c4be660ebd49e7e6)                                                                                                                                                                                                                                                                                                          |
| `C07` | [Responsive layout](docs/changes/07-layout-responsif.md)                                    | Fit navigation, forms, the POS cart, and receipts to smaller screens.                                | [`71a8ece`](https://github.com/apirJS/system-pos/commit/71a8ece4dce1d6d6ca6f477d4abc1f3a0b0614c5)                                                                                                                                                                                                                                                                                                          |
| `C08` | [Design tokens](docs/changes/08-design-tokens.md)                                           | Use semantic color and shadow tokens across React components.                                        | [`8eaf6d9`](https://github.com/apirJS/system-pos/commit/8eaf6d9d0815962b31c5d602b678324e3d71ce19)                                                                                                                                                                                                                                                                                                          |
| `C09` | [Tailwind classes](docs/changes/09-kelas-tailwind-native.md) | Use canonical Tailwind v4 utilities. | [`8eaf6d9`](https://github.com/apirJS/system-pos/commit/8eaf6d9d0815962b31c5d602b678324e3d71ce19), [`8dc7265`](https://github.com/apirJS/system-pos/commit/8dc72655eadaafd80aa952d66c4ef72936119453) |
| `C10` | [Offline payment proof](docs/changes/10-sinkronisasi-bukti-pembayaran.md)                   | Compress and upload payment images on reconnect, then save the file path with the sale.              | [`0106375`](https://github.com/apirJS/system-pos/commit/0106375f77c5d4efb4477c3ed232137565613f6c)                                                                                                                                                                                                                                                                                                          |
| `C11` | [Fenina Barbershop branding](docs/changes/11-rebranding-barbershop.md)                      | Update the theme, assets, receipts, and demo data.                                                   | [`8c6a117`](https://github.com/apirJS/system-pos/commit/8c6a1173f4eef3e40c1c1a39269d5bc127134be0)                                                                                                                                                                                                                                                                                                          |
| `C12` | [Cash shift recovery](docs/changes/12-sinkronisasi-shift-kasir.md)                          | Restore the original cash shift before replaying a sale.                                             | [`073d081`](https://github.com/apirJS/system-pos/commit/073d08150e3221329a43ad087c9a9e3b4902eb7d)                                                                                                                                                                                                                                                                                                          |
| `C13` | [Barbershop POS workflow](docs/changes/13-mvp-barbershop-tahap-1.md)                        | Add walk-ins, barber assignment and commission, sales history, voids, and receipt options.           | [`5e20831`](https://github.com/apirJS/system-pos/commit/5e208314abc53b14a97f8a66c9819675fa2732a1), [`7230f70`](https://github.com/apirJS/system-pos/commit/7230f7083c1ea1b571ad55849ce78c9ff16a8ac4), [`5b377c9`](https://github.com/apirJS/system-pos/commit/5b377c9d23c7b833ff717e3703d5708b0c41ca88)                                                                                                    |
| `C14` | [Barber database naming](docs/changes/14-penamaan-skema-barbershop.md)                      | Rename barber tables and fields while preserving existing records.                                   | [`157c47d`](https://github.com/apirJS/system-pos/commit/157c47dcf55716deb5f2d501bb44853dd35ca855)                                                                                                                                                                                                                                                                                                          |
| `C15` | [Session expiry and customer sync](docs/changes/15-sesi-sinkronisasi-dan-data-pelanggan.md) | Preserve queued work through re-login, save customer details, and retire legacy caches.              | [`d5bf715`](https://github.com/apirJS/system-pos/commit/d5bf7153bcde1938e3eca77725ab2b77eec0b214), [`7591e33`](https://github.com/apirJS/system-pos/commit/7591e33a686d230479862625f1318db7289ab92b), [`c141865`](https://github.com/apirJS/system-pos/commit/c141865763b82c86f875722fd208c96f41eade33), [`70e5f1e`](https://github.com/apirJS/system-pos/commit/70e5f1e5b25ae4155149f042f9552f9014ac0772) |
| `C16` | [Appointment cards](docs/changes/16-layout-jadwal-barber.md)                                | Let cards expand so service and customer names stay readable.                                        | [`6de70d3`](https://github.com/apirJS/system-pos/commit/6de70d3ee4a3b7a0f6fbf69eb562dae6744bb5ea)                                                                                                                                                                                                                                                                                                          |
| `C17` | [Oxlint](docs/changes/17-oxlint.md)                                                         | Check JavaScript, TypeScript, and JSX in local development and CI.                                   | [`debd6af`](https://github.com/apirJS/system-pos/commit/debd6af6c42f30daa15f68d91dd9dcf0ca67a31e)                                                                                                                                                                                                                                                                                                          |
| `C18` | [Baseline comparison and checklist](docs/changes/18-checklist-dan-perbandingan.md)          | Compare upstream with development and track progress against the recommendations.                    | [`31f1717`](https://github.com/apirJS/system-pos/commit/31f171732e49922c1e756f90e4dffce0ac0fad15)                                                                                                                                                                                                                                                                                                          |
| `C19` | [Cash shift form validation](docs/changes/19-validasi-shift-kasir.md)                       | Validate opening and closing balances and share the close-shift dialog across the POS and Dashboard. | [`e12b38d`](https://github.com/apirJS/system-pos/commit/e12b38d7d264c54ed9298ec80c082cca2cab630b)                                                                                                                                                                                                                                                                                                          |
| `C20` | [Form validation](docs/changes/20-validasi-formulir.md)                                     | Check account, customer, service, booking, checkout, proof, and void inputs before submission.       | [`c5359a4`](https://github.com/apirJS/system-pos/commit/c5359a47fd08bb71f62485683f34a38d6eda444c)                                                                                                                                                                                                                                                                                                          |
| `C21` | [Fresh demo data](docs/changes/21-waktu-data-demo-lokal.md)                                 | Load the current Barbershop fixtures with Jakarta timestamps on each fresh run.                      | [`bbc99ab`](https://github.com/apirJS/system-pos/commit/bbc99ab76e73716f54aa1f28ffb5472369ad5e69)                                                                                                                                                                                                                                                                                                          |
| `C22` | [Appointment calendar dates](docs/changes/22-tanggal-jadwal-barber.md)                      | Show bookings by Jakarta date and save new bookings on the selected day.                             | [`e97d012`](https://github.com/apirJS/system-pos/commit/e97d0123592c96294b851b93e989f9f8e77c486d)                                                                                                                                                                                                                                                                                                          |
| `C23` | [Sales history demo](docs/changes/23-riwayat-penjualan-demo.md)                             | Add varied recent sales and monthly samples across four calendar years for the Dashboard.            | [`0f2baf3`](https://github.com/apirJS/system-pos/commit/0f2baf3d581a46997b92ef067030b3f06cdb6281)                                                                                                                                                                                                                                                                                                          |
| `C24` | [Dashboard and customer spending](docs/changes/24-ringkasan-dashboard-wib.md)               | Show spending from Supabase and count today's bookings and hourly sales in WIB.                      | [`5bcd046`](https://github.com/apirJS/system-pos/commit/5bcd0465a09df25a8773b9b600f5aa6e94604df4)                                                                                                                                                                                                                                                                                                          |
| `C25` | [Past receipts and payment proof](docs/changes/25-riwayat-nota-dan-bukti-bayar.md)          | Browse receipts by date, reprint them, and open private payment photos.                              | [`942a51e`](https://github.com/apirJS/system-pos/commit/942a51e352bdfbb32c585d7ac5d9d351e62ae8d3)                                                                                                                                                                                                                                                                                                          |
| `C26` | [Reschedule appointments](docs/changes/26-ubah-jadwal-janji-temu.md)                        | Change the date, time, or barber on a scheduled appointment.                                         | [`4557602`](https://github.com/apirJS/system-pos/commit/45576029816ef4757212f7dce74213f3b98dd08c)                                                                                                                                                                                                                                                                                                          |
| `C27` | [Payment proof session recovery](docs/changes/27-sesi-unggah-bukti.md)                      | Preserve queued sales when a proof upload returns 401 and resume after sign-in.                      | [`7cb7ecd`](https://github.com/apirJS/system-pos/commit/7cb7ecdf20e17bb062570deb1e1335938c2669cd)                                                                                                                                                                                                                                                                                                          |
| `C28` | [Server-side catalog prices](docs/changes/28-validasi-harga-layanan.md)                     | Validate service prices at checkout and quarantine offline receipts with stale prices.               | [`6ca9f32`](https://github.com/apirJS/system-pos/commit/6ca9f3241148a510c946c104ae7105b9bc80348d)                                                                                                                                                                                                                                                                                                                                                                                                    |
| `C29` | [Readable 58 mm and 80 mm receipts](docs/changes/29-tampilan-struk.md) | Keep service details and amounts readable on screen, in print, and on WhatsApp. | [`4e7bd7c`](https://github.com/apirJS/system-pos/commit/4e7bd7c7e0de52e797fe60936ac831e319704433) |
| `C30` | [Retail products and stock](docs/changes/30-produk-ritel-dan-stok.md) | Manage retail products and sell them alongside services with automatic stock updates. | [`2fca346`](https://github.com/apirJS/system-pos/commit/2fca3469d8d2d29351b5d0a602d800995aabf303), [`5586cdc`](https://github.com/apirJS/system-pos/commit/5586cdcbafa35f7445b2b2cac7885f03f261cebb) |
| `C31` | [Grouped navigation](docs/changes/31-kelompok-menu-samping.md) | Group the sidebar and mobile menu by work area for owners and cashiers. | [`a6a8332`](https://github.com/apirJS/system-pos/commit/a6a8332359141bea02da25bf53ec6a0564d619f8) |
| `C32` | [Service editing](docs/changes/32-edit-layanan.md) | Owners can update catalog service details and prices. | [`0214c76`](https://github.com/apirJS/system-pos/commit/0214c76cba11d811d9da5d61b2cc3e30b15f2e74) |
| `C33` | [Checkout and open bills](docs/changes/33-pembayaran-dan-pesanan-terbuka.md) | Split payments, apply manual discounts, add barber tips, and hold orders. | [`00271d8`](https://github.com/apirJS/system-pos/commit/00271d8f0a2c057a743698f0a4eb6e10c15c2eed), [`2e52443`](https://github.com/apirJS/system-pos/commit/2e524430a5d175cc03d4276d62172c04561b8b84) |
| `C34` | [Cash expenses and prior-day refunds](docs/changes/34-kas-keluar-dan-refund.md) | Track drawer expenses and record full refunds on earlier receipts. | [`b675ff1`](https://github.com/apirJS/system-pos/commit/b675ff17889cb59eea789c1cf185d1522886b0fb) |
| `C35` | [CSV reports and shift history](docs/changes/35-ekspor-laporan-dan-rekap-shift.md) | Export owner reports and review closed shifts by date. | [`48529e5`](https://github.com/apirJS/system-pos/commit/48529e5baf0480f062e01c8ec4a1648b2b160504) |
| `C36` | [Terminal PIN and quick cashier switch](docs/changes/36-pin-layar-dan-ganti-kasir.md) | Lock the terminal and switch enrolled users without retyping a password. | [`8c0e3f0`](https://github.com/apirJS/system-pos/commit/8c0e3f073288c083941d2bca67d7fc7da70eab06) |
| `C37` | [TypeScript checks](docs/changes/37-pemeriksaan-tipe-typescript.md) | Reject implicit and explicit `any` in the app and tests. | [`1e91936`](https://github.com/apirJS/system-pos/commit/1e919368b91f45bd8b17eebc1a9f53c6fbc38657) |
| `C38` | [Dashboard cache upgrade](docs/changes/38-cache-dashboard.md) | Open the app safely when sales reports were cached by an older version. | [`7cb7a16`](https://github.com/apirJS/system-pos/commit/7cb7a163296fd85f7e43d75ac528115895e7ad8c) |
| `C39` | [Oxlint formatting](docs/changes/39-format-kode-oxlint.md) | Apply consistent blank-line spacing with `npm run lint:fix` and report React Hook dependency warnings. | [`f101a44`](https://github.com/apirJS/system-pos/commit/f101a4401beebe6fa6df5e4bb8e4345d169b95bf) |
| `C40` | [Frontend structure](docs/changes/40-struktur-frontend.md) | Separate views, feature components, and hooks so each part of a screen has a clear place. | [`4fd7417`](https://github.com/apirJS/system-pos/commit/4fd74171e8d27aa65cbc7e0234d65edb4363be7e) |
| `C41` | [Pagination](docs/changes/41-paginasi-daftar.md)                                            | Page through long lists and keep complete totals and CSV exports.                                      | [`9c2196c`](https://github.com/apirJS/system-pos/commit/9c2196cb182ff28bdbddfd11549688ef11843700)                                                                                                                                                                                                                                                                                                          |
| `C42` | [Responsive revenue chart](docs/changes/42-tata-letak-grafik-pendapatan.md)                 | Fit date labels to the chart width and export the selected period.                                     | [`f3e219a`](https://github.com/apirJS/system-pos/commit/f3e219ab6ea1041e58bdd6f526a69c6284af08ff)                                                                                                                                                                                                                                                                                                          |
| `C43` | [Transaction and walk-in tables](docs/changes/43-tabel-transaksi-dan-walk-in.md)            | Show receipts, refunds, and walk-in queues in responsive tables.                                       | [`40aa07b`](https://github.com/apirJS/system-pos/commit/40aa07b8cf4143c062c4bac7f01310c9ec77e144)                                                                                                                                                                                                                                                                                                          |
| `C44` | [Workspace scrolling](docs/changes/44-gulir-tampilan-aplikasi.md)                           | Keep the header and navigation visible while scrolling and open each screen at the top.                | [`61b815e`](https://github.com/apirJS/system-pos/commit/61b815ed6dba78c56fb806515ccb194530afae52)                                                                                                                                                                                                                                                                                                          |
| `C45` | [Three-dot action menus](docs/changes/45-menu-aksi-tiga-titik.md)                           | Open receipt and walk-in actions from each row's menu.                                                 | [`03290cf`](https://github.com/apirJS/system-pos/commit/03290cf3b26deaba58f9ca2ac87289050777a3fa)                                                                                                                                                                                                                                                                                                          |
| `C46` | [Local demo browser reset](docs/changes/46-reset-sesi-demo-lokal.md)                        | Clear the previous demo session and offline queue, then open sign-in automatically.                    | [`f7c8776`](https://github.com/apirJS/system-pos/commit/f7c8776b4249694e85d15e22ec8464fab4787863), [`85bfeb7`](https://github.com/apirJS/system-pos/commit/85bfeb7cfb23d0635090597c467c04857a24f2c4)                                                                                                                                                                                                       |

---

## 📄 License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
