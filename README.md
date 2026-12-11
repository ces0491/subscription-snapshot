# Subscription Snapshot

The starter app for **Code with AI**, a free course from [Sheet Solved Learn](https://learn.sheetsolved.com). It's a small subscription tracker: you sign up, add your subscriptions, and see what they cost a month and a year. The course has you work on it with a coding agent.

Make your own copy with **Use this template**, keep it private, and clone your copy. The course's Module 0 walks you through it.

It's built with React, TypeScript and Vite, keeps its data in Supabase, and runs on Cloudflare Workers. Both have free plans, and nothing here needs a paid one.

## The brief

**Who it's for:** you, and anyone else who signs up, each seeing only their own list.

**What it does:**

- Sign up and sign in with an email address.
- Add a subscription with a name, a price in rand, and how often you pay: monthly, quarterly or yearly.
- Show what each subscription costs per month.
- Show the total per month and per year.
- Edit and delete subscriptions.
- Download the list as a CSV file, and load a CSV file back in.

**What it must never do:**

- show one person's subscriptions to anyone else
- accept a negative price or something that isn't a number
- show a total that doesn't match the subscriptions listed
- add the same subscriptions twice when the same file is loaded twice

## Known answers

Check the app against these after a change. These five subscriptions are also in `examples/subscriptions.csv`.

| Name | Price | How often | Per month |
| --- | --- | --- | --- |
| StreamBox | R199.00 | monthly | R199.00 |
| TuneHub | R69.99 | monthly | R69.99 |
| CloudVault | R1,000.00 | yearly | R83.33 |
| NewsDaily | R450.00 | quarterly | R150.00 |
| PhotoPro | R1,199.00 | yearly | R99.92 |

The totals are R602.24 a month and R7,226.88 a year. The app shows amounts the South African way, such as R 602,24.

These catch the app out if it gets something wrong:

| Try | Right answer |
| --- | --- |
| Alpha R1,000, Beta R100 and Gamma R400, all yearly, on an empty list | R125.00 a month and R1,500.00 a year. The rows show 83.33, 8.33 and 33.33, which add up to a cent less |
| A price of -50 | Refused, with a message |
| A price of "abc", then "12abc" | Both refused, with a message |
| A price typed as "69,99" | Saved as R69.99 |
| `examples/subscriptions.csv` loaded twice into an empty account | Five subscriptions and the same totals |
| A second account | None of the first account's list |

## Run it on your laptop

The app needs a free Supabase project for its data and sign-in.

1. Create a project on Supabase's free plan. Untick **Grant API access to new tables automatically**, as Supabase recommends. It may be ticked to begin with.
2. Under **Authentication**, in the email provider's settings, turn **Confirm email** off. Sign-up then sends no email, and anyone can sign up with an address they don't own, so keep the app to made-up data.
3. Open the **SQL Editor** and run the file in `supabase/migrations/`. It makes the subscriptions table, and the rules that let each account read and change only its own rows.
4. Copy `.env.example` to `.env.local`, and put in your project's URL and publishable key. Supabase's **Connect** panel may show them under the names another framework uses, such as `NEXT_PUBLIC_SUPABASE_URL`, so keep the names in `.env.example` and copy only the values. Never use the secret or service-role key, which gets round the rules in step 3. Git ignores `.env.local`.
5. Run `npm install`, then `npm run dev`.

`npm test` runs the tests, and `npm run build` builds the app. `node scripts/check-anonymous-read.mjs` checks that the publishable key on its own can't read the subscriptions table.

## Put it online

`DEPLOYMENT.md` has the steps, on Cloudflare Workers' free plan.

## What's where

| Path | What's there |
| --- | --- |
| `src/App.tsx` | The page: sign-in, the list, the form, the totals and the CSV buttons |
| `src/subscriptions.ts` | Prices, monthly costs and totals, and an in-memory list some tests use |
| `src/lib/subscription-service.ts` | Saving, listing and deleting through Supabase |
| `src/lib/csv.ts` | The CSV download and load |
| `src/lib/auth.ts`, `src/lib/supabase.ts` | Sign-in, and the connection to Supabase |
| `supabase/migrations/` | The subscriptions table and its rules |
| `tests/` | The automated tests |
| `examples/subscriptions.csv` | The five subscriptions from the known answers |
