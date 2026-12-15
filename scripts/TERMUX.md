# Running pOS on Termux (or any device with Node.js)

This folder is a ready-built copy of pOS v1.0.0. It needs only Node.js 24 or newer. There is nothing to compile and no `npm install`.

## 1. Install Node.js

In Termux:

```sh
pkg update && pkg upgrade
pkg install nodejs unzip
node -v   # must print v24 or higher
```

## 2. Unzip

```sh
cd ~
unzip pos-v1.0.0-termux.zip
cd pos-v1.0.0-termux
```

## 3. Start in local demo mode (no Supabase)

```sh
./start.sh --local
```

Local mode gives the app its own private database and its own sign-in, stored in the `data/` folder next to `start.sh`. It never connects to Supabase or any real database, even if a `.env` file exists, so you can try anything safely.

- Create an account on the sign-in screen. Accounts are confirmed immediately and no email is sent.
- "Forgot password" does nothing in local mode, because there is no email. An owner can still make a reset link for a tenant or staff member from the app (it appears on screen).
- Photos are kept in the local database.
- Press Ctrl+C to stop. Stop it this way, not by closing Termux, so the database is saved cleanly.

The server prints the addresses it listens on (port 8787 by default; change it with `PORT`). Open one in a browser:

- This phone: `http://localhost:8787`
- Another device on the same Wi-Fi: `http://<phone-ip>:8787` (the server prints it as "on your network")

## Starting over (delete the demo data)

```sh
./start.sh --reset
```

It asks you to type `yes` first, then deletes the `data/` folder: accounts, tenants, payments and photos. The next `./start.sh --local` starts completely empty.

To back the demo data up, stop the server and copy the `data/` folder.

If you also have an older copy of pOS on the phone, delete that folder yourself, for example `rm -rf ~/old-folder-name` (run `ls ~` to see what is there). Nothing in this build reads it.

## Using it from other devices

- **Same device:** `http://localhost:8787`. Install to home screen, camera scanning and offline mode all work here.
- **Other devices on your Wi-Fi:** plain `http://<phone-ip>:8787` loads the app, but browsers only allow install, camera and offline mode over HTTPS.
- **Full features on other devices:** put HTTPS in front. Either run a tunnel (for example `cloudflared tunnel --url http://localhost:8787`) and set `TRUST_PROXY=1`, or give the server a certificate with `TLS_KEY` and `TLS_CERT` (file paths).

To keep it running with the screen off, install Termux:API (`pkg install termux-api`); `start.sh` then holds a wake lock for you.

## Real mode (your own Supabase project)

Use this only when you want real data shared across devices. pOS stores data in Postgres and signs people in with Supabase Auth.

```sh
./start.sh          # first run creates .env from .env.example and stops
nano .env           # fill in the Supabase details
./start.sh --migrate   # first time: creates the tables, then starts
./start.sh             # after that
```

Fill in at least `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SIGNING_SECRET`, `CRON_SECRET` and `APP_URL`. The daily job (rent reminders, recurring charges) runs by itself at 00:30 UTC while the server is up. Set `DAILY_CRON=off` if another instance, such as the Cloudflare deployment, already runs it against the same database.
