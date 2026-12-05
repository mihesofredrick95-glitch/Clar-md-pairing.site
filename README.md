# CLAR MD — Pairing Website (Vercel + GitHub + Supabase)

Built by Kent & Spoiler.

## 1. Supabase
1. Supabase → **SQL Editor** → paste `supabase.sql` → Run.
2. Click **Connect** (top bar) → copy the **Session pooler** connection string
   (looks like `postgresql://postgres.xxxx:[PASSWORD]@aws-0-xx.pooler.supabase.com:5432/postgres`).
   Put your real database password where `[PASSWORD]` is.
   Use this same string for both Vercel and the bot.

## 2. GitHub → Vercel
Push this folder to a GitHub repo, import it in Vercel, add env vars:
| Name | Value |
|---|---|
| `DATABASE_URL` | the Supabase Session pooler string |
| `AUTH_SECRET` | any long random string (40+ chars) |

## 3. Pterodactyl bot
- Replace `helper/skylar-neon.js` with `bot-fix/helper/skylar-neon.js`.
- Startup variable `NEON_DATABASE_URL` = the same Supabase string (the name stays NEON_… only because the bot code reads that name).
- `WEBSITE_URL` = your Vercel URL. Restart.
