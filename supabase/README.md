# MechToolbox Supabase setup

The public tools still run when Supabase is not configured. `/admin` remains locked until the database project is configured, its schema is applied, and an administrator is provisioned.

## 1. Connect a Supabase project

Copy `.env.example` to `.env.local` for local development and set the project's **Project URL** and **anon/public key**. Add the same two values as Netlify build environment variables named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then trigger a new deploy. The browser bundle must never receive a service-role key.

## 2. Apply the schema and deploy functions

Install the Supabase CLI, authenticate, link the project, then from the repository run:

```sh
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy admin-api
supabase functions deploy verify-calculator
supabase functions deploy record-usage
```

Apply both migrations in order. The second migration adds user-owned calculation
history, favorites, recent tools, profile avatars, and an authenticated-only
feedback policy. Public calculators and references remain available to guests.
Apply `202611280001_community_submissions.sql` after those two to enable user
formula/article submissions, private issue/feedback reports, review statuses,
and in-app notifications.

### Deploy from the Supabase Dashboard without the CLI

The `admin-api`, `verify-calculator`, and `record-usage` files are self-contained
so they can be pasted into the Dashboard's **Deploy a new function → Via Editor**
flow. Create each function using its matching name, replace the editor template
with the complete contents of `supabase/functions/<function-name>/index.ts`,
and deploy it. Do not paste the old `_shared/auth.ts` import: the function files
now include their own authentication helper. The Dashboard editor deploys the
function source you give it; it does not automatically include files from the
local repository.

Supabase Edge Functions use the platform's server-side `SUPABASE_SERVICE_ROLE_KEY` secret. Do not copy it to Netlify `VITE_*` variables or commit it to this repository.

## 3. Configure email/password and Google sign-in

In Supabase **Authentication → Providers**, enable Email. Under **Authentication
→ URL Configuration**, set the Site URL to `https://mdb-mech-toolbox.netlify.app`
and add these allowed redirect URLs:

```text
https://mdb-mech-toolbox.netlify.app/**
http://localhost:5173/**
```

For Google OAuth:

1. In Google Cloud Console, create/select a project and configure the OAuth
   consent screen with the app name, support email and authorized domains.
2. Create an OAuth client ID of type **Web application**.
3. In **Authorized JavaScript origins**, add `https://mdb-mech-toolbox.netlify.app`
   and `http://localhost:5173`.
4. In **Authorized redirect URIs**, add the callback shown in Supabase under
   **Authentication → Providers → Google**. It looks like
   `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
5. Copy the Google client ID and client secret into Supabase's Google provider
   settings, then enable the provider.
6. Keep the Netlify URL and local development URL in Supabase URL Configuration.
   MechToolbox returns from OAuth through `/auth/callback`.

Never commit the Google client secret or put it in a `VITE_*` variable. Store it
only in Supabase's Google provider settings.

## 4. Provision the first administrator

Open `/admin`, create the first account, and confirm its email if email confirmation is enabled. In the Supabase SQL editor, look up that account's UUID in **Authentication → Users**, then execute this one-time command with the UUID:

```sql
select public.provision_first_admin('00000000-0000-0000-0000-000000000000'::uuid);
```

The function refuses to grant the first role if an administrator already exists. After provisioning, sign in again at `/admin`. Further role grants and revocations go through the authenticated `admin-api` Edge Function, and users cannot edit `user_roles` directly. The database owner remains the recovery path if all administrator accounts are lost.

## User account routes

- `/login` and `/register`: email/password or Google authentication.
- `/forgot-password` and `/reset-password`: password recovery.
- `/profile`: edit the profile name and avatar URL.
- `/workspace`: synced favorites, recent tools, and calculation history.
- `/workspace`: also submit formulas/articles, report issues, send feedback,
  check review status, and read admin notifications.
- `/auth/callback`: OAuth and email-confirmation callback.

Guests retain access to public tools and references. Favorites, synced
calculation history, profile/workspace access, and feedback submission require
sign-in. RLS policies restrict personal records to their owner. Role records
remain protected from self-assignment.

Community submissions are private and start in `pending`. Admin approval copies
formula and knowledge article submissions into `engineering_content` with
`published` status; the public reference pages only query published rows. Admin
reviews of issues/feedback remain private. Admin review decisions create an
in-app notification visible in the user's workspace. Images are optional direct
HTTP(S) image links, limited to two per content submission.

## Security and stored data

The migration keeps roles separate from profiles, adds row-level policies to administrative tables, seeds the ten built-in calculators as published records, and creates triggers for an append-only audit view. Calculator test cases can only be written by the verification function, which selects from fixed calculation modules; text entered in metadata is never evaluated as code. Changing a calculator's logic identifier resets its verification state. Analytics show stored usage events and explicit empty states rather than invented figures.

The current client collects analytics only for signed-in users and only after a tool action. Feedback reports are visible to administrators only.
