# Internal project: dl-quest

Mobile-first museum quest platform for Museum de Locht. The internal repository identifier is for development only and is not a public-facing product name. Phases 1–9 cover the foundation, database security, administration, gamification, the visitor quest flow, the final family experience, media/QR workflows, privacy-preserving statistics, and production deployment.

## Prerequisites

- Node.js 20 or newer and npm
- Docker Desktop running

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Start Supabase with `npm run supabase:start`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` to the local `API URL` and `anon key` reported by `npm run supabase:status`.
5. Run `docker compose up` and open <http://127.0.0.1:5173>. Compose installs the locked npm dependencies in its container and serves the app with hot reload; the Supabase backend remains managed by the Supabase CLI.

The public experience is presented under Museum de Locht branding. Administrators manage quests, private image/audio media, Vimeo videos, QR codes, and date-filtered aggregate analytics. Visitors can enter a quest code, start or resume a family session, discover locations, answer unlocked challenges, and receive earned badges and a final profile character. Completed families can download a personalized PDF diploma and optionally email it through a configured Microsoft 365 mailbox.

To sign into the local admin, create a user in Supabase Studio and grant that user the initial `owner` role. Follow the steps in [docs/development.md](docs/development.md#local-admin-account). Do not use a production account or password in local development.

## Database schema

The initial schema, RLS rules, sample starter content, and relationship notes are in [docs/data-model.md](docs/data-model.md). After changing migrations, regenerate `src/lib/database.types.ts` from the local schema with `npx supabase gen types typescript --local --schema public` and save the output to that file.

Stop the app with `docker compose down` and the local backend with `npm run supabase:stop`.

## Configuration and security

Only the local Supabase URL and public anon key belong in `VITE_` variables. Never put a Supabase service-role key, Microsoft Graph credential, or other server secret in frontend environment variables. Visitor content and writes go through the authenticated `visitor` Edge Function; database session mutations and scoring are restricted to trusted server functions.

See [docs/architecture.md](docs/architecture.md) for the approved architecture and [docs/development.md](docs/development.md) for phase boundaries and local Microsoft Graph setup.

For the self-hosted production setup, see [docs/production.md](docs/production.md) and the Compose files in `deploy/`.
