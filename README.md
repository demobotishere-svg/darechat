# Hush — anonymous group chat & dares

A light-theme, full-stack Next.js application for private friend groups. Members can chat under the shared label **Anonymous**, send private dares to other group members, and manage a display name used only for the member picker.

## Included

- Next.js App Router + TypeScript + Tailwind CSS
- Supabase Auth email magic links
- Supabase PostgreSQL with Row Level Security
- Supabase Realtime private Broadcast channels for live chat
- Anonymous chat payloads: sender IDs are deliberately excluded from the public chat view and Realtime event
- Private dares: only the sender and recipient can read each dare
- Invite links stored as SHA-256 hashes, expiring after 14 days
- Vercel-ready environment configuration

## 1. Requirements

- Node.js 20.9+
- A Supabase project
- A Vercel account for deployment

## 2. Run locally

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

In Supabase, open **SQL Editor**, paste all of `supabase/schema.sql`, and run it. Then configure Supabase Auth:

1. Open **Authentication → URL Configuration**.
2. Set the Site URL to `http://localhost:3000`.
3. Add `http://localhost:3000/auth/callback` to the Redirect URLs.
4. For production, add `https://YOUR-VERCEL-DOMAIN.vercel.app/auth/callback` too.
5. Configure the email provider and its SMTP settings for reliable delivery. Supabase's default email service has sending limits.

Start the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## 3. Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Add the three environment variables from `.env.local` in Vercel Project Settings → Environment Variables.
4. Set `NEXT_PUBLIC_SITE_URL` to your production URL, for example `https://hush-your-group.vercel.app`.
5. Deploy.
6. In Supabase Auth → URL Configuration, set the production Site URL and add the production callback URL.
7. Redeploy if you changed environment variables after the first deployment.

Do not put a Supabase `service_role` key in the browser or in any `NEXT_PUBLIC_` variable. This app uses the publishable/anon key plus authenticated sessions and RLS.

## 4. Product behavior

- A signed-in user creates a group and receives a shareable invite URL.
- Friends open the invite URL, sign in with an email magic link, and join the group.
- Chat messages are rendered as **Anonymous**. The database retains sender IDs for access control and safety, but the chat view and broadcast payload omit them.
- A member can send a dare to another member. Only the sender and recipient can read that dare. The recipient can accept, decline, or mark it completed.
- A group invite link is reusable for 14 days. A new link can be generated from the group chat.

## 5. Important production hardening

This is a working MVP foundation, not a fully audited messaging service. Before opening it to a large or public audience, add:

- Admin moderation tools, report/block flows, and a clear community policy.
- Rate limits for sending messages, creating groups, and sending dares (for example, via an Edge Function or a server-side rate-limit store).
- Invite revocation and member removal screens.
- Data retention/deletion controls and a privacy notice.
- Abuse monitoring and operational alerting.
- Tests for RLS, invite expiry, authorization boundaries, and concurrent Realtime delivery.

Anonymity here means identities are hidden from other group members in the product UI. It is not end-to-end encryption or untraceability: authorized service operators can access database records, and account identity is retained for security and moderation.

## 6. Notes on data and privacy

The `messages` table intentionally has no client SELECT grant. The UI reads from the `messages_public` view, which contains no sender identifier. Live chat uses a private Realtime Broadcast trigger that sends only the message ID, group ID, body, message type and timestamp. Dares retain sender/recipient IDs for authorization, but the page labels the sender as Anonymous.

For a production launch, have the SQL reviewed against the exact Supabase project/Postgres version and run automated authorization tests using at least two separate test accounts.
