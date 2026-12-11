# Put your copy online

These steps put your copy on Cloudflare Workers' free plan. Cloudflare builds the app from your GitHub repo each time `main` changes, so once this is set up, merging a pull request puts the change online.

Before you start, set up the database as the README says, and read each service's own page on its free plan: [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) and [Supabase](https://supabase.com/pricing). On 2 November 2026, Supabase's free plan paused a project after a week without activity, and included no automatic backups, so download a CSV backup from the app now and then.

## 1. Connect Cloudflare to your repo

1. Sign up or sign in at Cloudflare. Check you're in **Workers & Pages** before you create anything, because other Cloudflare products have an "Add an application" button too.
2. Choose **Create application**, and connect to GitHub. Give Cloudflare access to this repo only.
3. Name the Worker `subscription-snapshot`, the name in `wrangler.jsonc`. If you choose another name, change it in `wrangler.jsonc` as well.
4. In the build settings, use the branch `main`, the repo's root, the build command `npm run build` and the deploy command `npm run deploy:worker`.

## 2. Give the build the database's public values

In the Worker's **Settings**, in the **Build** section, add these under **Variables and secrets**. The Worker has a second list with the same heading outside the Build section, for the running Worker, and the build doesn't read that one:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project's URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase project's publishable key |

The build puts them into the page, so they're public by design. Never add the secret or service-role key. Then run the build again, so it picks them up.

## 3. Tell Supabase the app's address

Cloudflare gives the app a `workers.dev` address. In Supabase, under **Authentication**, **URL Configuration**, set the **Site URL** to that address, and add it and `http://localhost:5173/**` to the **Redirect URLs**.

## 4. Check it

Open the address, sign up, add the five subscriptions from the README's known answers, and check the totals. Then sign up with a second address, and check none of the first account's list shows.

## After this

Each push to `main` builds and deploys the app. Cloudflare's build shows as a check on the commit on GitHub, and its full log is in Cloudflare's dashboard. Check the build after each push, before you check the live app.
