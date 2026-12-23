# AuraDesk

AuraDesk is an offline-first POS and booking app for Fenina Barbershop. Cashiers manage shifts, walk-ins, appointments, sales, and receipts. Owners manage the service catalog, staff, and commissions, and review sales history.

## Run locally

Start Docker, then run this from the repository root.

```sh
docker compose up --build -d --wait --remove-orphans
```

Open [AuraDesk](http://localhost:8080) and sign in with an owner or cashier account from [ACCOUNTS.md](ACCOUNTS.md). Nginx serves the PWA and forwards API requests to local Supabase. Compose applies migrations and loads demo data. Set `POS_PORT` to use a different host port.

| Task | Command |
| --- | --- |
| Check migration logs | `docker compose logs migrate` |
| Check app and proxy logs | `docker compose logs nginx` |
| Stop and keep local data | `docker compose down` |
| Reset the demo | `sh scripts/fresh-run.sh` deletes the local database and uploaded receipts before reseeding. See [ACCOUNTS.md](ACCOUNTS.md) for Windows instructions. |

## Develop and test

Use Node.js 20.19+ on the 20.x line, or Node.js 22.12+. For Vite hot reload, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` to point to a configured Supabase backend, then run `npm ci` and `npm run dev`. Vite defaults to port 3000.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Runs Oxlint and then checks TypeScript types |
| `npm run typecheck` | Checks TypeScript types only |
| `npx vitest run` | Unit and sync replay tests |
| `npm run build` | Production PWA and service worker |
| `npm run test:e2e` | Playwright tests with Microsoft Edge |

To run the responsive checks against Docker, set `POS_TEST_BASE_URL` to `http://localhost:8080` in your shell and run `npm run test:e2e -- tests/responsive-layout.spec.ts`.

For a manual sync check, sign in as cashier, open a shift, go offline, then complete a transfer or QRIS sale with a proof image. Reconnect, sign in again if prompted, and check **Queue Inspector** under **Pengaturan & Sinkronisasi** for any remaining entries.

## Upgrade notes

Apply the Supabase migrations when upgrading. The database renames `therapists` to `barbers` and related fields to `barber_id` and `barber_name`. Update integrations that use the old names. Sync pending work on older builds before deploying the update. The current app clears outdated browser caches and no longer reads legacy mutation formats.

## Change summary

| Change | Summary | Commits |
| --- | --- | --- |
| [POS and cash shift sync](changes/01-sinkronisasi-pos.md) | Share the authenticated session across the app and worker and replay shift changes safely. | [`9cf1b10`](https://github.com/apirJS/system-pos/commit/9cf1b102b44b82349f17948c56790102ccd7420f) |
| [Service catalog](changes/02-katalog-layanan.md) | Restrict catalog writes to owners and save service duration online and offline. | [`245810c`](https://github.com/apirJS/system-pos/commit/245810ce0cfc5c3c5f33c5b93f5dac44ccc04e4b) |
| [PWA installation](changes/03-instalasi-pwa.md) | Restore the install prompt and manifest icons. | [`d1c5705`](https://github.com/apirJS/system-pos/commit/d1c5705950ad835ee33e0763e3e563cb7936da10) |
| [Connection policy](changes/04-kebijakan-koneksi.md) | Remove the invalid telemetry source from the CSP. | [`830ab31`](https://github.com/apirJS/system-pos/commit/830ab31e7d141f027bbe0c86c61cdbdc636aef93) |
| [Local Docker and demo data](changes/05-docker-dan-data-demo.md) | Run AuraDesk and Supabase with migrations, test accounts, and a reset script. | [`ba4452d`](https://github.com/apirJS/system-pos/commit/ba4452dd24ecee4e9df095ee4d6d99a171dad12c) |
| [Nginx service](changes/06-layanan-nginx.md) | Serve the frontend and proxy Supabase through `nginx` on port 8080. | [`1fddd80`](https://github.com/apirJS/system-pos/commit/1fddd8000f89229dbeb199c0c4be660ebd49e7e6) |
| [Responsive layout](changes/07-layout-responsif.md) | Fit navigation, forms, the POS cart, and receipts to smaller screens. | [`71a8ece`](https://github.com/apirJS/system-pos/commit/71a8ece4dce1d6d6ca6f477d4abc1f3a0b0614c5) |
| [Design tokens](changes/08-design-tokens.md) | Use semantic color and shadow tokens across React components. | [`8eaf6d9`](https://github.com/apirJS/system-pos/commit/8eaf6d9d0815962b31c5d602b678324e3d71ce19) |
| [Tailwind classes](changes/09-kelas-tailwind-native.md) | Use canonical Tailwind v4 utilities. | [`8eaf6d9`](https://github.com/apirJS/system-pos/commit/8eaf6d9d0815962b31c5d602b678324e3d71ce19) |
| [Offline payment proof](changes/10-sinkronisasi-bukti-pembayaran.md) | Compress and upload payment images on reconnect, then save the file path with the sale. | [`0106375`](https://github.com/apirJS/system-pos/commit/0106375f77c5d4efb4477c3ed232137565613f6c) |
| [Fenina Barbershop branding](changes/11-rebranding-barbershop.md) | Update the theme, assets, receipts, and demo data. | [`8c6a117`](https://github.com/apirJS/system-pos/commit/8c6a1173f4eef3e40c1c1a39269d5bc127134be0) |
| [Cash shift recovery](changes/12-sinkronisasi-shift-kasir.md) | Restore the original cash shift before replaying a sale. | [`073d081`](https://github.com/apirJS/system-pos/commit/073d08150e3221329a43ad087c9a9e3b4902eb7d) |
| [Barbershop POS workflow](changes/13-mvp-barbershop-tahap-1.md) | Add walk-ins, barber assignment and commission, sales history, voids, and receipt options. | [`5e20831`](https://github.com/apirJS/system-pos/commit/5e208314abc53b14a97f8a66c9819675fa2732a1), [`7230f70`](https://github.com/apirJS/system-pos/commit/7230f7083c1ea1b571ad55849ce78c9ff16a8ac4), [`5b377c9`](https://github.com/apirJS/system-pos/commit/5b377c9d23c7b833ff717e3703d5708b0c41ca88) |
| [Barber database naming](changes/14-penamaan-skema-barbershop.md) | Rename barber tables and fields while preserving existing records. | [`157c47d`](https://github.com/apirJS/system-pos/commit/157c47dcf55716deb5f2d501bb44853dd35ca855) |
| [Session expiry and customer sync](changes/15-sesi-sinkronisasi-dan-data-pelanggan.md) | Preserve queued work through re-login, save customer details, and retire legacy caches. | [`d5bf715`](https://github.com/apirJS/system-pos/commit/d5bf7153bcde1938e3eca77725ab2b77eec0b214), [`7591e33`](https://github.com/apirJS/system-pos/commit/7591e33a686d230479862625f1318db7289ab92b), [`c141865`](https://github.com/apirJS/system-pos/commit/c141865763b82c86f875722fd208c96f41eade33), [`70e5f1e`](https://github.com/apirJS/system-pos/commit/70e5f1e5b25ae4155149f042f9552f9014ac0772) |
| [Appointment cards](changes/16-layout-jadwal-barber.md) | Let cards expand so service and customer names stay readable. | [`6de70d3`](https://github.com/apirJS/system-pos/commit/6de70d3ee4a3b7a0f6fbf69eb562dae6744bb5ea) |
| [Oxlint](changes/17-oxlint.md) | Check JavaScript, TypeScript, and JSX in local development and CI. | [`debd6af`](https://github.com/apirJS/system-pos/commit/debd6af6c42f30daa15f68d91dd9dcf0ca67a31e) |

## License

[MIT](LICENSE)
