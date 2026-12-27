# INDIAN OFFICIAL RAM

A neon-green and black public media-sharing website: **photos, videos, website links and APK files** in one shared feed,
behind a shared access code.

**Stack:** Next.js, TypeScript, Tailwind CSS, Framer Motion, three.js (3D alien), Supabase PostgreSQL + Storage, Vercel.

Setup: [DEPLOYMENT.md](DEPLOYMENT.md) · Testing: [TESTING.md](TESTING.md)

## How an upload works
1. `POST /api/uploads/init` checks the session, type and size, saves a hidden `pending` record and returns a signed upload token.
2. The phone uploads **directly to Supabase Storage** in 6 MB resumable chunks (this avoids Vercel's request size limit).
3. `POST /api/uploads/complete` checks the stored file's size and real content, then publishes it. Only then does the app say "Published".

## Security
- Access code checked on the server only; signed HttpOnly session cookie (7 days).
- Login limits: 5 wrong tries per visitor per 15 minutes, 60 per hour for the whole site.
- Database and buckets are closed to browsers (RLS + private buckets). The secret key stays on the server; only the
  publishable key, which is public by design, is sent during uploads.
- Link previews cannot reach private network addresses.
- APK files are never opened or run by the server. The APK check is **not** a virus scan.

A 4-digit code is easy to share and can eventually be guessed. To change it, add `ACCESS_CODE` in Vercel and redeploy;
everyone is then signed out.

## Removing a post
There is no admin screen. In Supabase: **Table Editor → media**, set `status` to `hidden`, then delete the file in **Storage**.
A page that is already open drops the post when reloaded.

## Where to edit
| What | File |
|---|---|
| Website name and tagline | `src/lib/site.ts` |
| Colours | `src/app/globals.css` |
| Alien character | `src/components/AlienScene.tsx` |
| Allowed file types | `src/lib/files.ts` and `supabase-setup.sql` |
