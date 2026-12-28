# Fenina Barbershop demo accounts

Open the local [AuraDesk](http://localhost:8080) and sign in with one of these seeded development accounts.

| Role    | Email              | Password        |
| ------- | ------------------ | --------------- |
| Owner   | `owner@fenina.com` | `ownerpassword` |
| Cashier | `kasir@fenina.com` | `kasirpassword` |

The owner account provides administration and reporting access. The cashier account is available for daily POS workflows.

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
