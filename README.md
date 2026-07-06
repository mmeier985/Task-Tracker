# Daily Streak

Private daily task tracker with a global streak, built for `Next.js`, `Supabase`, and `Vercel`.

## What it does

- Tracks recurring daily tasks for one private user.
- Advances a single global streak only when every active task is completed for the day.
- Saves a basic reminder time in Supabase and can ping the app while it is open.
- Installs as a PWA on iPhone via Safari.

## Setup

1. Create a Supabase project.
2. Run the SQL migration in `supabase/migrations/0001_initial.sql`.
3. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT`
4. In Supabase Auth, add your Vercel URL and `http://localhost:3000/auth/callback` to the redirect allow list.
5. Install dependencies with `npm install`.
6. Run the app with `npm run dev`.

To generate push keys, run `npx web-push generate-vapid-keys` and place the public/private pair into the env file.

## PWA notes

- Open the app in Safari on iPhone.
- Use Share > Add to Home Screen to install it.
- The app includes a manifest, generated icons, and a service worker shell cache.

## Data model

- `profiles` stores reminder preferences.
- `tasks` stores recurring daily tasks.
- `task_completions` stores one completion row per task per day.
- `push_subscriptions` stores one or more device subscriptions per user.

## Streak rule

- A day counts only if every active task is completed.
- The streak is global, not per-task.
- Dates are calculated in the device's local timezone.

## Push notifications

- Tap `Enable push on this device` from the reminder panel after allowing notifications.
- Use `Send test push` to verify that the subscription and server route both work.
- The app currently sends manual test pushes; adding a time-based scheduler is the next step if you want fully automatic reminder delivery.
