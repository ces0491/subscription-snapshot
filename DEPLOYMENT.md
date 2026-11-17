# Deploy Subscription Snapshot on the free plans

This repository is already configured for a Vite production build (`npm run build`, output `dist/`). Git has an `origin` remote configured and the current branch is `main`. Follow these steps yourself to create accounts, add secrets to the provider dashboards, push the code and publish it.

## 1. Check Supabase

Use the Supabase project already configured in your ignored `.env.local`, if that is the intended production project. Otherwise create a new Supabase project on the Free plan and replace the local URL and publishable key with that project's values.

In Supabase:

1. Confirm the project is on the **Free** plan.
2. Open **Authentication → Sign In / Providers → Email**. Enable email/password sign-ups and leave **Confirm email** disabled, as requested. This means users can register without proving they own the email address; no SMTP or sending domain is used.
3. In **Project Settings → API** (or **API Keys**), locate the Project URL and publishable key. The browser app needs only those two public values. Do not use the `service_role` or secret key.
4. Apply the database migration if it is not already applied. From this repository, run:

   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --remote
   ```

   Use the project reference shown in the Supabase dashboard URL. The CLI may ask you to confirm the migration and/or enter the database password locally. Never put the database password in the app or paste it into chat. Verify that `subscriptions` exists and RLS is enabled in the Supabase dashboard.

## 2. Push this repository to a private GitHub repository

The local `origin` remote is already configured. First confirm it points to the private repository you intend to deploy. Do not publish `.env.local`; it is git-ignored. Then, in PowerShell from this project directory:

```powershell
git status
git add -A
git commit -m "Deploy subscription tracker"
git push -u origin main
```

If this is the first push and GitHub reports that the remote has no repository, create a **private** repository on GitHub, then point `origin` at it before pushing:

```powershell
git remote set-url origin https://github.com/YOUR_GITHUB_NAME/YOUR_PRIVATE_REPOSITORY.git
git push -u origin main
```

GitHub Free supports private repositories. GitHub will prompt for its normal authentication if needed. Do not commit `.env.local` or any key file.

## 3. Create the Cloudflare Pages site

1. Create/sign in to a Cloudflare account and keep the account on the **Free** plan. No paid domain is needed; Cloudflare assigns a `*.pages.dev` address.
2. In the Cloudflare dashboard, open **Workers & Pages → Create application → Pages → Connect to Git**.
3. Connect GitHub. Grant the Cloudflare GitHub app access only to this private repository.
4. Select the repository and set these build options:

   | Setting | Value |
   | --- | --- |
   | Production branch | `main` |
   | Root directory | `/` (repository root) |
   | Framework preset | `Vite` (or `None` if Vite is not offered) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

5. After Pages creates the project, open **Settings → Environment variables**. Add the app's two build environment variables for **Production** and **Preview** (if you want preview builds to work):

   | Name | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | The Project URL from Supabase |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | The publishable key from Supabase |

   These values are read during the Vite build and become part of the public browser bundle. The publishable key is intended to be public; database security must come from RLS. Never add a Supabase secret or service-role key here. You can copy the two values from `.env.local` directly into Cloudflare without sharing them with me.

6. The first deployment may already have started before you saved those variables. After saving them, go to **Deployments** and retry the latest production deployment (or push a new commit). This rebuild is required so Vite includes the values in the public bundle. When it finishes, Cloudflare shows your public `https://<project-name>.pages.dev` URL. The Git integration will deploy later pushes to `main` automatically.

## 4. Set Supabase redirect URLs and check the live site

In Supabase, open **Authentication → URL Configuration**:

- Set **Site URL** to the exact Cloudflare `pages.dev` URL from the successful deployment.
- Add the exact production URL and `http://localhost:5173/**` under **Redirect URLs**.

Then open the live site and check:

1. Create an account and sign in. With email confirmation off, sign-up should return a session immediately; no email should be required.
2. Add, edit and delete a subscription; check totals and CSV export/import.
3. Sign up a second test account and verify its list is separate. Delete any disposable test records from the app afterward.

## Free-plan limits to keep in mind

- Supabase Free currently includes 500 MB of database storage and 5 GB of egress. Free projects may be paused after a week of low activity, and automatic database backups are not included. Keep CSV exports and the SQL migration somewhere safe.
- Cloudflare Pages Free currently allows 500 builds per month, one concurrent build and a 20-minute build timeout.
- Cloudflare Pages gives the site a `pages.dev` address for free. Buying or connecting a custom domain is optional and can cost money.

Limits can change; check the live provider pricing and limit pages before launch.
