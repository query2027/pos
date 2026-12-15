# Running pOS on Termux

The packaged Node.js build runs pOS without a separate frontend build or
database service. It requires Node.js 24 or newer.

## Install the package

```sh
pkg update
pkg install nodejs unzip
unzip pos-v1.0.0-termux.zip
cd pos-v1.0.0-termux
```

## Local demo

```sh
./start.sh --local
```

Local mode creates its own PGlite database and development authentication under
`data/`. It never connects to Supabase or a production database. Use it only for
testing and sample data.

Open `http://localhost:8787` on the device. To open it from another device on
the same network, use the address printed by the server. Browser camera,
installation, and offline features require HTTPS or localhost.

To reset all demo data:

```sh
./start.sh --reset
```

The command asks for confirmation before deleting `data/`.

## Production configuration

For a real Supabase-backed deployment:

```sh
./start.sh
```

The first run creates `.env` from `.env.example` and exits. Configure the
database, Supabase, application URL, signing, cron, and optional integrations,
then initialize the database:

```sh
./start.sh --migrate
```

Start normally after migrations:

```sh
./start.sh
```

Never use local demo data as a production backup. Keep `.env` private and do not
copy service role keys or database credentials into the package archive.

## Network and process settings

Supported environment variables include:

- `PORT`, `HOST`, and `TRUST_PROXY`
- `TLS_KEY` and `TLS_CERT`
- `DATA_DIR` and `LOCAL_MODE`
- `MIGRATE` and `DAILY_CRON`

Use a reverse proxy or TLS certificate when clients connect over a network.
Run only one daily scheduler for a shared database.
