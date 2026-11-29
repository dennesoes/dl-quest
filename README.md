# Internal project: dl-quest

Mobile-first museum quest platform for Museum de Locht. The internal repository identifier is for development only and is not a public-facing product name. Phases 1–9 cover the foundation, database security, administration, gamification, the visitor quest flow, the final family experience, media/QR workflows, privacy-preserving statistics, and production deployment.

## Install for local development

The local setup runs the web app with Vite and the database, authentication, storage, and Edge Functions with the Supabase CLI in Docker. You do not need a Supabase account or a separately installed Supabase CLI: the CLI is installed with this project's npm dependencies. Docker Desktop must be running.

### Requirements

- Node.js 20 or newer and npm
- Docker Desktop, started and ready to run containers
- The ports in `supabase/config.toml` available on your machine

### Start the app and local Supabase

Run these commands from the repository root:

1. Install the project dependencies:

   ```sh
   npm install
   ```

2. Create the local app configuration. In PowerShell, run `Copy-Item .env.example .env`; in macOS/Linux, run `cp .env.example .env`.

3. Start the local Supabase stack:

   ```sh
   npm run supabase:start
   ```

   This starts the local Supabase services in Docker, including the Edge Functions runtime.

4. Apply the database migrations and starter seed data:

   ```sh
   npx supabase db reset
   ```

   This resets the local database, applies every migration, and loads `supabase/seed.sql`. It erases existing local database data, so use it when setting up a fresh environment or when you intentionally want to rebuild the local database. The `visitor` Edge Function in `supabase/functions/visitor` is served by the local Edge Functions runtime.

5. Get the local API URL and public anon key:

   ```sh
   npm run supabase:status
   ```

   Set `VITE_SUPABASE_URL` to the reported API URL and `VITE_SUPABASE_ANON_KEY` to the reported anon key in `.env`. These usually match `.env.example`; do not put a service-role key in `.env`.

6. Start the web app:

   ```sh
   npm run dev
   ```

   Open the local URL printed by Vite. The seeded database contains starter quest content. To exercise the visitor journey, use a quest entry code from the seed data; to use the admin screens, first create a local admin account as described in [Local admin account](docs/development.md#local-admin-account).

To run the database tests, use `npm run supabase:test`. Stop the local Supabase services with `npm run supabase:stop`; this does not remove your local database volume.

The shared Docker network and manual Edge Function copy described below are **not** needed for this local workflow. The Supabase CLI manages its local containers and network.

## Install a self-hosted deployment

For a server deployment, this repository's app and Caddy proxy run alongside the official self-hosted Supabase Docker stack. Unlike local development, this setup requires a shared Docker network and an explicit install of the `visitor` Edge Function into the Supabase function volume:

1. Create the shared network with `docker network create museum-edge`.
2. Install the official Supabase self-hosted Compose stack, then start it with this repository's `deploy/supabase-network.override.yaml`. This attaches the Supabase API gateway to `museum-edge` while keeping the database and other internal services private.
3. Copy `supabase/functions/visitor` into the Supabase stack's `volumes/functions/visitor` directory and restart its `functions` service. This function is required for visitor quest actions; the web app alone cannot perform them.
4. Apply the database migrations to the self-hosted database.
5. Configure `deploy/.env` with the app/API hostnames, public Supabase URL, and anon key; then build and start the web app and Caddy with Docker Compose.

Follow [the production deployment guide](docs/production.md) for the full procedure: [install Supabase](docs/production.md#2-install-self-hosted-supabase), [connect the network and Edge Function](docs/production.md#3-connect-the-api-gateway-and-edge-function), [apply migrations](docs/production.md#4-apply-database-migrations), and [build and start the app](docs/production.md#5-build-and-start-the-app-and-https-proxy). It also covers secrets, the supported Compose version, TLS, backups, and operations. Do not copy production secrets into the app's frontend `.env` or `deploy/.env`.

The public experience is presented under Museum de Locht branding. Administrators manage quests, private image/audio media, Vimeo videos, QR codes, and date-filtered aggregate analytics. Visitors can enter a quest code, start or resume a family session, discover locations, answer unlocked challenges, and receive earned badges and a final profile character. Completed families can download a personalized PDF diploma and optionally email it through a configured Microsoft 365 mailbox.

## Database schema

The initial schema, RLS rules, sample starter content, and relationship notes are in [docs/data-model.md](docs/data-model.md). After changing migrations, regenerate `src/lib/database.types.ts` from the local schema with `npx supabase gen types typescript --local --schema public` and save the output to that file.

## Configuration and security

Only the local Supabase URL and public anon key belong in `VITE_` variables. Never put a Supabase service-role key, Microsoft Graph credential, or other server secret in frontend environment variables. Visitor content and writes go through the authenticated `visitor` Edge Function; database session mutations and scoring are restricted to trusted server functions.

See [docs/architecture.md](docs/architecture.md) for the approved architecture and [docs/development.md](docs/development.md) for phase boundaries and local Microsoft Graph setup.

The self-hosted Compose files are in `deploy/`.
