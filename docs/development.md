# Development phases

## Phase 1: foundation

- React, TypeScript, Vite, Tailwind, and routing are configured.
- Visitor, admin, and not-found route shells are present.
- Supabase CLI configuration and public client setup are present.
- Environment and local setup instructions are documented.

## Phase 2: database and security

- Finalize the relational schema, including per-quest access configuration and optional access methods. **Done.**
- Add migrations, constraints, indexes, RLS, and local seed content. **Done.**
- Verify local migration replay and seed data. **Done.**
- Add focused pgTAP checks for RLS, seeded schema invariants, and published-version immutability. **Done.**
- Generate TypeScript database types from the local schema. **Done.**

Phases 9–10 cover production operations and quality assurance. Each phase should update this document and the relevant architecture notes.

## Phase 3: administration

- Supabase password sign-in, session handling, and database-backed admin role checks. **Done.**
- Admin dashboard backed by daily aggregate tables and published quest records. **Done.**
- Create and edit draft museum location versions, duplicate published versions, and publish. **Done.**
- Create and edit reusable challenge drafts, copy published versions, configure answer options and dilemma characteristic scores, and publish. **Done.**
- Create and edit quest drafts, configure manual and QR entry methods, locations, challenge ordering/progression, and fallback profile; duplicate, preview, publish, and unpublish. **Done.**
- Add transaction-safe database functions for quest duplication/publication and location/challenge version copying. **Done.**
- Provision a first local administrator using the steps below. **Operator step.**

### Local admin account

The application intentionally has no public signup screen and no default administrator credentials. For local development:

1. Start Supabase and open the Studio URL reported by `npm run supabase:status`.
2. In Studio, open **Authentication → Users** and create a local user with an email and password you control.
3. Open **SQL Editor** and run the following after replacing the display name and email with that local user's values:

```sql
insert into public.admin_profiles (user_id, display_name)
select id, 'Local administrator'
from auth.users
where email = 'replace-with-local-email@example.test'
on conflict (user_id) do update set display_name = excluded.display_name;

insert into public.admin_roles (user_id, role)
select id, 'owner'
from auth.users
where email = 'replace-with-local-email@example.test'
on conflict (user_id) do update set role = excluded.role;
```

4. Open `/admin` in the Vite app and sign in with that local account.

Use the same controlled process for production provisioning. Never place a password, service-role key, or other secret in source control or frontend configuration. The admin UI does not expose account creation or role assignment.

## Phase 4: gamification

- Manage family characteristics, Dutch descriptions, active status, and display order. **Done.**
- Manage versioned profile characters and per-character weights/minimum normalized scores. **Done.**
- Match completed sessions against normalized characteristic scores with deterministic priority ordering and a configured fallback. **Done.**
- Manage versioned badges and configure quest-specific earning conditions. **Done.**
- Configure mandatory and optional quest challenges, prerequisites, profile candidates, and their per-quest scoring snapshots. **Done.**
- Add trusted server-only functions for score recalculation, prerequisite unlocks, completion checks, profile matching, badge eligibility, and idempotent badge awards. **Done.**
- Verify database access controls and gamification behavior with pgTAP. **Done.**

## Phase 5: visitor quest flow

- Resolve configured manual or QR quest entry codes to currently published quest versions, with normalized input and per-identity rate limiting. **Done.**
- Use anonymous Supabase Auth identities and server-validated session ownership; support start, resume, restart, expiry, and optional family name. **Done.**
- Serve only the published quest content and currently unlocked challenge answers. **Done.**
- Record answer submissions, completion, score updates, prerequisite unlocks, location discovery, and idempotent badge awards in trusted database transactions. **Done.**
- Complete the quest and return the matched profile character. **Done.**
- Add mobile-first Dutch visitor screens for entry, introduction, play, progress, badges, and completion. **Done.**
- Verify transactional flows, rate limiting, and client privilege boundaries with pgTAP. **Done (42 checks).**

The visitor Edge Function requires an authenticated anonymous user and holds the service-role key server-side. Browser sessions cannot invoke the privileged RPCs or directly write session activity. Preview sessions are excluded from badge awards and analytics.

## Phase 6: final experience

- Calculate and reveal the completed family's profile character. **Done in Phases 4–5.**
- Generate a personalized, storybook-style PDF diploma for the owner of a completed session. **Done.**
- Offer direct PDF download. **Done.**
- Optionally send the PDF through Microsoft Graph without retaining the recipient address. **Integration done; museum credentials required to send.**
- Restrict email delivery to three attempts per completed session in 24 hours, with status-only logs. **Done.**

### Microsoft Graph email setup

The visitor Edge Function reads `MICROSOFT_TENANT_ID`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, and `MICROSOFT_SENDER_EMAIL`. For local development, copy `supabase/functions/.env.example` to the ignored file `supabase/functions/.env.local`, replace the placeholders with the museum's authorized app registration and dedicated mailbox values, then run:

```powershell
npx supabase functions serve visitor --env-file supabase/functions/.env.local
```

The Entra application must have Microsoft Graph **application** permission `Mail.Send` with admin consent. The sender mailbox must be authorized for that application. For production, configure these values as Edge Function secrets; never put them in the frontend `.env` or source control. Without these values, visitors can still download diplomas and the email option reports that sending is not configured.

The repository does not include the museum's official logo or profile-character illustration files. The PDF uses a Museum de Locht text wordmark and embeds a character image when a published profile version references an available PNG or JPEG media asset. Supply the actual brand and character assets before treating the diploma artwork as final.

## Phase 7: media and QR workflows

- Upload private image and audio assets from content editors, with MIME type and size checks. **Done.**
- Attach images to quests, locations, challenges, profile characters, and badges; attach audio to challenges. **Done.**
- Embed validated Vimeo videos with optional privacy hashes and Do Not Track. **Done.**
- Serve private media to visitors through one-hour signed URLs; withhold locked challenge media. **Done.**
- Generate quest-start QR codes using the configured quest access code. **Done.**
- Generate location and challenge QR tokens for draft versions, store only token hashes, and allow published codes to be revoked. **Done.**
- Process scans through the trusted visitor Edge Function, preserving challenge prerequisites and session/version ownership. **Done.**
- Cover media type validation, private bucket configuration, anonymous QR table access, prerequisite-safe QR unlocking, and idempotence in pgTAP. **Done; included in the 64-check database suite.**

### Media and QR operations

Start the local Supabase stack and replay migrations before testing uploads or scans. The `museum-media` bucket is private and accepts JPEG, PNG, WebP, MPEG, MP4, OGG, WAV, and WebM up to 25 MB; image upload controls apply a 10 MB limit. Admins upload through the content editors. Location/challenge QR tokens must be generated while their quest version is still a draft; download or print the PNG at generation time because the raw secret is shown only once. Quest-start QR codes carry the configured quest access code and can be generated for published quests where QR entry is enabled.

## Phase 8: statistics and retention

- Aggregate quest starts and completion cohorts by local museum date. **Done.**
- Aggregate challenge responses, historical dilemma answer distributions, and badge awards without visitor identifiers. **Done.**
- Add an admin dashboard with date, quest, challenge, and badge-category filters, plus daily activity, dilemma distribution, and badge charts. **Done.**
- Suppress answer distributions for daily challenge cohorts with fewer than five responses. **Done.**
- Every five minutes, aggregate eligible sessions that have passed 24 hours, then delete their session records, raw answers, delivery status logs, and unused anonymous Auth identities. **Done; included in the 64-check database suite.**

The cleanup transaction holds temporary session identifiers only while it aggregates and deletes their rows; identifiers and family names are not written to aggregate tables. Preview sessions are deleted but excluded from all analytics. A completion is attributed to the session's local start date so daily completion rates compare completions against the same start cohort. Answer and badge event dates use the `Europe/Amsterdam` timezone. Aggregate data is retained without session, family, email, or Auth identifiers.

The migration installs `pg_cron` and schedules `museum-expired-session-cleanup` every five minutes. Keep `pg_cron` enabled in each Supabase environment. The database function is executable only by `service_role` and the trusted database owner; client roles cannot call it.

## Phase 9: production deployment

- Build the visitor/admin app as a multi-stage Docker image and serve the SPA through hardened Nginx. **Done.**
- Run Caddy for automatic HTTPS and keep the API gateway and Supavisor behind the proxy/loopback bindings. **Done.**
- Use the official self-hosted Supabase Compose stack with a documented network override and Edge Function deployment path. **Done.**
- Add encrypted database/Storage backup and external health probe scripts. **Done.**
- Document setup, migrations, secrets, TLS, monitoring, updates, backups, and restore drills. **Done.**

See [production deployment](production.md). A live museum deployment still needs a server, DNS, TLS reachability, and protected backup credentials.
