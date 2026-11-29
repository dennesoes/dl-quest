# Production deployment

This deployment uses the official Supabase self-hosted Compose stack for PostgreSQL, Auth, Storage, and Edge Functions, and this repository's Compose stack for the Museum de Locht web app and Caddy HTTPS proxy. The app and API use separate hostnames, for example `app.example.nl` and `api.example.nl`.

## 1. Prepare the host

Use a Linux server with Docker Engine and Docker Compose v2.24 or newer, a DNS A/AAAA record for each hostname pointing at the server, and firewall rules that allow inbound TCP 80/443 and UDP 443 only. Keep Postgres and Supavisor bound to loopback. Supabase's current Docker guide recommends at least 4 GB RAM and 40 GB SSD for a small deployment; 8 GB RAM and 80 GB SSD give more room for database and media growth. See the [official self-hosting requirements and setup](https://supabase.com/docs/guides/self-hosting/docker).

Create the shared internal network:

```sh
docker network create museum-edge
```

Clone this repository on the host. The Compose build creates the app image locally from this checkout:

```sh
sudo git clone --branch main https://github.com/dennesoes/dl-quest.git /srv/dl-quest
```

The commands below use `/srv/dl-quest` as the repository path. To deploy a different branch, replace `main` with its branch name.

## 2. Install self-hosted Supabase

Use the official release tag and installation files; do not build a private fork of the Supabase stack in this repository. The current guide shows `self-hosted/v0.8.5`; check the [official Docker guide](https://supabase.com/docs/guides/self-hosting/docker) for the latest compatible release before installing or upgrading.

```sh
git clone --depth 1 --branch self-hosted/v0.8.5 https://github.com/supabase/supabase /tmp/supabase-upstream
sudo mkdir -p /srv/museum-supabase
sudo cp -a /tmp/supabase-upstream/docker/. /srv/museum-supabase/
cd /srv/museum-supabase
cp .env.example .env
sh utils/generate-keys.sh
sh utils/add-new-auth-keys.sh
```

Set restrictive permissions on `/srv/museum-supabase/.env`. Change the generated Studio username/password and configure:

- `SUPABASE_PUBLIC_URL=https://api.example.nl`
- `API_EXTERNAL_URL=https://api.example.nl/auth/v1`
- `SITE_URL=https://app.example.nl`
- `ADDITIONAL_REDIRECT_URLS=https://app.example.nl/**`
- `FUNCTIONS_VERIFY_JWT=true`
- `MICROSOFT_TENANT_ID`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and `MICROSOFT_SENDER_EMAIL` if diploma email delivery is enabled.

Keep the database password, JWT signing keys, `SERVICE_ROLE_KEY`, Studio password, and Microsoft credentials outside this repository. Only the anon/publishable key is passed into the browser build. Supabase's self-hosting guide documents URL and secret setup, Studio authentication, and updates.

## 3. Connect the API gateway and Edge Function

From `/srv/museum-supabase`, start the official Compose project with this repository's network override:

```sh
docker compose \
  -f docker-compose.yml \
  -f /srv/dl-quest/deploy/supabase-network.override.yaml \
  up -d --wait
```

The override attaches only `api-gw` to the shared proxy network, removes its public host port, and binds Supavisor ports to `127.0.0.1`. It also passes optional Microsoft Graph values to the Edge Runtime. The override uses Compose `!reset`/`!override` merge tags, which require Compose v2.24 or newer.

Copy the visitor function into the official function volume and restart the Edge Runtime:

```sh
sudo mkdir -p /srv/museum-supabase/volumes/functions/visitor
sudo cp -a /srv/dl-quest/supabase/functions/visitor/. /srv/museum-supabase/volumes/functions/visitor/
cd /srv/museum-supabase
docker compose \
  -f docker-compose.yml \
  -f /srv/dl-quest/deploy/supabase-network.override.yaml \
  restart functions
```

The official stack supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Runtime. The Microsoft values are optional and remain server-side.

## 4. Apply database migrations

Use a private admin shell on the host. The Supabase override maps the database pooler to loopback so the CLI can connect without publishing Postgres to the Internet. Set `SUPABASE_DB_URL` in the shell or a protected environment file using the generated database password, then preview and apply migrations:

```sh
export SUPABASE_DB_URL='postgresql://postgres:ENCODED_PASSWORD@127.0.0.1:5432/postgres'
npx supabase db push --db-url "$SUPABASE_DB_URL" --dry-run
npx supabase db push --db-url "$SUPABASE_DB_URL"
unset SUPABASE_DB_URL
```

The CLI supports `db push --db-url` for self-hosted databases and records applied migrations in its migration history table. Do not include seed data when pushing to production. Review the output and take a fresh backup before applying later schema changes.

## 5. Build and start the app and HTTPS proxy

Create the app's environment file from the checked-in template:

```sh
cd /srv/dl-quest
cp deploy/.env.example deploy/.env
```

Set `APP_DOMAIN`, `API_DOMAIN`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` in `deploy/.env`. Use the hostnames configured for Supabase above, and provide the project's anon/publishable key. This key is public browser configuration; never set `SERVICE_ROLE_KEY` or Microsoft credentials here.

Start the web app and Caddy:

```sh
cd deploy
docker compose config --quiet
docker compose up -d --build
```

Caddy obtains and renews TLS certificates automatically after both DNS records resolve and ports 80/443 are reachable. Only Caddy publishes host ports. Nginx serves the Vite SPA, uses a health endpoint, applies security headers and caches fingerprinted assets. Studio is on the Supabase hostname and protected by the generated Studio credentials; additionally restrict administrative access at the network or identity-proxy layer before launch.

To deploy a reviewed update, fetch the intended revision and rebuild the app:

```sh
cd /srv/dl-quest
sudo git -C /srv/dl-quest pull --ff-only
cd deploy
docker compose up -d --build
```

Review and apply any new database migrations and update the visitor Edge Function as described above before directing visitors to a release that depends on them.

## Backups and recovery

Self-hosted Supabase does not include managed database backups or point-in-time recovery. The [official self-hosting overview](https://supabase.com/docs/guides/self-hosting) describes these differences from the hosted platform.

Install Restic on the host, initialize a repository on encrypted offsite storage, and keep its password in a root-readable secret file. The [backup script](../deploy/backup.sh) writes a custom-format Postgres dump, cluster globals, and the local Storage files to Restic, then prunes to 14 daily, 8 weekly, and 12 monthly snapshots.

Create a protected `/etc/museum-backup/environment` for the root-owned timer:

```ini
SUPABASE_DIR=/srv/museum-supabase
RESTIC_REPOSITORY=s3:https://backup.example.invalid/museum-de-locht
RESTIC_PASSWORD_FILE=/etc/museum-backup/restic-password
STORAGE_BACKEND=file
```

Run `restic init` once, install `deploy/museum-backup.service` and `deploy/museum-backup.timer` under `/etc/systemd/system/`, then enable the timer with `systemctl daemon-reload && systemctl enable --now museum-backup.timer`. Alert on nonzero service exit or stale snapshots. If Supabase Storage is switched to S3, back up/version that bucket separately; the script covers the default local `volumes/storage` directory. Keep signing keys and the Supabase `.env` in a separate encrypted secret backup. Perform and document a restore drill at least quarterly: restore the database and Storage into an isolated environment, then validate auth, media reads, migrations, and one full visitor journey.

## Monitoring and updates

- Use Docker health checks and `docker compose ps` for service state. The [health check script](../deploy/healthcheck.sh) probes the app and Supabase Auth endpoints; call it from the host's monitoring agent or an external uptime monitor with `APP_URL` and `API_URL` set.
- Alert on failed health probes, unhealthy/restarting containers, low disk space, Postgres volume growth, certificate/backup age, and backup failures.
- For centralized container logs and the Studio Log Explorer, enable the official optional Logs & Analytics Compose override (`sh run.sh config add logs`) and monitor its disk usage.
- Pin and review the official Supabase self-hosted release before updates. Back up first, apply migrations, update the function volume, and perform a restore/visitor smoke check after rollout.

## Deployment status

The repository includes a production web image, Docker Compose proxy/app configuration, Supabase network override, backup and health scripts, and operator documentation. A live deployment still requires Museum de Locht's server, DNS names, Microsoft 365 app credentials (if email delivery is enabled), and protected backup storage. Those external systems are not configured by this repository.
