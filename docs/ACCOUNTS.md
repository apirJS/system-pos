# Fenina Barbershop demo accounts

Open the local [AuraDesk](http://localhost:8080) and sign in with one of these seeded development accounts.

| Role    | Email              | Password        |
| ------- | ------------------ | --------------- |
| Owner   | `owner@fenina.com` | `ownerpassword` |
| Cashier | `kasir@fenina.com` | `kasirpassword` |

The owner account provides administration and reporting access. The cashier account is available for daily POS workflows.

## Test the terminal PIN and cashier switch

Sign in with each demo account once. In **Pengaturan & Sinkronisasi → PIN Layar Kasir**, set a PIN using that account's password. Use the same browser for both accounts. Select the lock icon, choose the next cashier, and enter their PIN. Switching requires an internet connection, a closed shift, and an empty sync queue and quarantine.

To test a prior-day refund, sign in as Owner, set the approval PIN in **Pengaturan & Sinkronisasi**, and open a shift. In **Riwayat Transaksi**, select yesterday and open a completed receipt. The approval PIN is separate from the screen PIN.

## Fresh local run

With Docker running, execute this from the project root in a shell such as Git Bash.

```sh
sh ./scripts/fresh-run.sh
```

To launch the same script from PowerShell on this machine, use the installed Git Bash executable.

```powershell
& 'C:\Program Files (x86)\Git\bin\bash.exe' ./scripts/fresh-run.sh
```

This removes the project's Docker containers and volumes, including the database, stored receipts, and any test data you added. It rebuilds the stack and loads the barbershop demo using Jakarta time (WIB).

Sign in as Owner and open **Dashboard** to explore the revenue chart. The demo includes varied recent sales and monthly samples from the current calendar year and the previous three.

For a completely clean browser session, clear the site data for `localhost:8080` before signing in again.
