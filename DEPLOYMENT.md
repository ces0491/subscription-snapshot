# Deploy Subscription Snapshot on Cloudflare Workers

The app is a static React single-page application bundled with esbuild. Cloudflare serves the built `dist/` files as Worker static assets; there is no server-side Worker code. `wrangler.jsonc` configures the asset directory and SPA fallback. The Worker name is `subscription-snapshot` and must match the Cloudflare project name.

## 1. Confirm the Supabase project

Use the Supabase project already configured in your ignored `.env.local`, if it is the intended production project. Otherwise create a Supabase project on the Free plan and use its URL and publishable key instead.

In Supabase:

1. Confirm the project is on the **Free** plan.
2. Open **Authentication → Sign In / Providers → Email**. Enable email/password sign-ups and leave **Confirm email** disabled, as requested. Users can register without proving they own the email address; no SMTP or sending domain is involved.
3. In **Project Settings → API** (or **API Keys**), locate the Project URL and publishable key. The browser app only uses these public values. Do not use the `service_role` or secret key.
4. The SQL migration has already been run in the SQL Editor. Verify the `subscriptions` table exists and RLS is enabled.

## 2. Confirm the GitHub branch

The Worker configuration is on the GitHub `main` branch; you do not need to push this initial setup yourself. In GitHub, confirm the repository is private and contains `wrangler.jsonc`. For later local changes, check that `origin` still points to this repository, then push them from the project root:

```powershell
git status
git add -A
git commit -m "Configure Cloudflare Worker deployment"
git push origin main
```

Keep the GitHub repository private. `.env.local` is git-ignored; never commit it.

## 3. Connect the repository to Workers Builds

1. Sign in to Cloudflare and keep the account on the **Free** plan.
2. Open **Workers & Pages → Create application** and connect to GitHub. Choose the private `subscription-snapshot` repository and grant Cloudflare repository access only to this project.
3. Create the Worker using the name **`subscription-snapshot`**, matching `wrangler.jsonc`. Cloudflare deploys static assets using the config in that file; the single-page-app setting routes browser navigation back to `index.html`.
4. In the build setup, select branch `main` and repository root `/`. Set:

   | Setting | Value |
   | --- | --- |
   | Build command | `npm run build` |
   | Deploy command | `npm run deploy:worker` |
   | Preview command | Leave the default or disable previews |

   Workers Builds runs the build command first, then the deploy command. The deploy script calls `wrangler deploy`, using the version pinned in this repository's lockfile.

## 4. Set the Supabase build variables

In the Worker dashboard, open **Settings → Builds** and add these under **Build variables and secrets** for the production build:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL from Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key from Supabase |

The esbuild build reads these and embeds them in the browser app. They are public app configuration, not secrets. Copy them from `.env.local` directly into Cloudflare if that file points to your production project. Never add a Supabase secret/service-role key. Do not put these under **runtime Variables & Secrets**; this app has no server-side code that reads runtime bindings.

After saving build variables, trigger/retry the production build so the generated assets include them. If you enabled previews, provide the same two build variables for previews too; preview builds will then use the same Supabase project.

## 5. Configure the production URL in Supabase

After a successful deployment, Cloudflare provides a `workers.dev` URL. In Supabase, open **Authentication → URL Configuration**:

- Set **Site URL** to the exact `workers.dev` URL Cloudflare assigned.
- Add that production URL and `http://localhost:5173/**` under **Redirect URLs**.

## 6. Check the live app

1. Open the `workers.dev` address.
2. Create an account and sign in. Since email confirmation is disabled, sign-up should create a session immediately without sending an email.
3. Add, edit and delete a subscription; check the totals and CSV import/export.
4. Create a second test account and confirm it has its own separate list. Delete disposable test records afterward.

## Free-plan limits and costs

- This app uses only Worker static assets, which Cloudflare currently serves with free, unlimited requests and no additional asset storage charge. Workers Builds currently includes 3,000 build minutes per month, one concurrent build and a 20-minute build timeout. A custom domain is optional; use the free `workers.dev` address.
- Supabase Free currently includes 500 MB of database storage and 5 GB of egress. Low-activity projects can be paused after a week, and automatic database backups are not included. Keep periodic CSV exports and the SQL migration somewhere safe.

Provider limits and dashboard labels can change; check the linked official documentation before launch.
