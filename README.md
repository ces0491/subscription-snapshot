# Subscription Snapshot

A private, multi-user subscription tracker built with React, TypeScript, esbuild and Supabase. It supports email/password accounts, subscription management, integer-cent calculations, and CSV import/export. Cloudflare Workers serves the bundled build as static assets.

## Run locally

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using your Supabase project values. Never use a Supabase secret or service-role key in the browser app.
3. Install dependencies with `npm install`.
4. Apply the migration in `supabase/migrations/` to the project.
5. Run `npm run dev`.

Run checks with `npm test` and `npm run build`.

## Database and account setup

The migration creates the subscriptions table, its constraints, and owner-only Row Level Security policies. Email confirmation is disabled by design, so no SMTP service or sending domain is needed. Supabase will treat any email entered at sign-up as confirmed; it does not verify ownership.

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md) for the manual GitHub, Supabase and Cloudflare Workers setup steps. The project is configured for `npm run build` with output in `dist/`; `wrangler.jsonc` publishes that directory with SPA fallback routing.
