# Initial architecture

## Application

One React, TypeScript, and Vite application serves separate visitor and admin route areas. Tailwind CSS is configured through its Vite plugin. shadcn/ui is configured for Tailwind v4 and React 19 with the `new-york` style; generated components will be added as the interfaces grow. Shared Supabase client setup lives in `src/lib`.

## Backend

Self-hostable Supabase provides PostgreSQL, Auth, Storage, and Edge Functions. The CLI configuration lives in `supabase/`; database migrations are the source of truth. Public client configuration is read from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Privileged keys remain server-side.

## Quest access

Quest entry is configured per quest. A quest may accept a QR link, a manually entered number or word, or both. A quest QR link carries the same access code accepted by manual entry, so both methods resolve to the same quest. Codes are identifiers, not credentials; lookup validates publication and availability and is rate-limited. Optional location and challenge QR codes use separate random tokens. Only a SHA-256 token hash is stored, tokens are generated against draft quest versions, and published targets can be deactivated without changing their target. A successful scan is handled by the `visitor` Edge Function and a trusted database transaction; it discovers a location or unlocks an eligible challenge without recording an answer.

## Media

Image and audio objects live in the private `museum-media` Supabase Storage bucket. Admins upload through the authenticated admin app; visitors receive short-lived signed URLs only through the `visitor` Edge Function. The database validates that image slots reference image assets. Vimeo videos are embedded from validated Vimeo URLs with Do Not Track enabled and optional privacy hashes. Media attached to locked challenges is withheld until the challenge unlocks.

## Published content and visitor sessions

Publishing creates an immutable quest version with the exact location, challenge, prerequisite, badge, scoring, and profile rules for that release. Visitor sessions bind to one quest version and an anonymous Auth identity, and expire after 24 hours. The `visitor` Edge Function verifies the identity and serves published content; server-only database functions validate and record answers, unlock progression, discover locations, award badges, and complete sessions with a profile result. Completed-session diplomas are generated server-side as PDFs. Optional email delivery uses Microsoft Graph with server-only credentials and a per-session retry limit; recipient addresses are not stored.

Expired visitor data is aggregated and deleted in a single trusted database transaction every five minutes. The daily aggregate tables contain date and content-version dimensions only. They exclude preview sessions, use Museum de Locht's `Europe/Amsterdam` timezone, and apply a five-response threshold before admins can read a daily dilemma answer distribution. Session, answer, family-name, email-status, and anonymous Auth records are removed after the 24-hour session window; aggregate counts remain.

## Database model

The normalized schema, relationships, versioning rules, and RLS boundaries are documented in [data-model.md](data-model.md) and implemented through Supabase migrations. Visitor clients do not query quest content or write activity directly; the Edge Function uses a server-only service role and calls transaction-safe database functions. Access-code attempts are rate-limited per anonymous identity.
