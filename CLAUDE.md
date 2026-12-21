# Mobile Recellr: notes for Claude

Read `docs/PROJECT-HISTORY.md` for everything built so far, what's still open, and the
owner's decisions. This file is the short version: how to work on this repo.

## The business
Mobile Recellr, a phone repair shop in Sydney (mobilerecellr.com.au). Since Dec 2026 the
business is: **repairs, buying phones (trade-ins), and phone accessories**. It does **not
sell phones** in Australia any more: the website's phone shop (/shop) was removed and
redirects to the accessories sale. Short term (about 1.5 months from Dec 2026) the focus is
clearing old accessory stock for cash flow; after that, new-model accessories from a
supplier sold with Google Ads, alongside repairs and trade-ins. Buying phones from the
public still needs the NSW second-hand dealer licence (being applied for). Repairs and
new accessories need no licence.

## How the owner wants replies
- Hinglish, as an advisor, not an assistant. Never open by agreeing; lead with the
  uncomfortable truth or the gap in their thinking.
- Tag claims [Certain] / [Likely] / [Guessing]. No "Great question", "You're absolutely
  right", "Absolutely", "Definitely". Hold a position unless given new information.
- Report what was actually done and verified, with test results. Say plainly what wasn't.

## Hard rules
- Never accept API keys or secrets in chat; they go straight into Railway variables.
  Don't read secret values.
- Never fabricate reviews or any "fake review" workaround (ACCC). Suggest legitimate ways.
- Don't ask customers to upload ID. Don't change billing. Don't raise postcodes.
  Don't change SESSION_SECRET.
- Confirm before destructive actions.
- The `feat/repairs-only` branch is unmerged work in progress: don't merge it unless asked.
- Commits end with the Co-Authored-By / Claude-Session lines the session gives; no model
  names in commits or PRs.

## Stack
- `frontend/`: React + Vite. Every route is prerendered (vite.config.js: STATIC_ROUTES,
  SEO pages, blog posts) for SEO; the app hydrates over it. Staff portal under `/portal/*`.
- `backend/`: Express + Postgres (`server.js` plus modules: ai.js, job-photos.js,
  pickup-reminders.js, daily-summary.js, analytics.js, chat.js, ...).
- Data: mostly shared lists in the `storage` table, read and written from the browser
  through `window.storage` (frontend/src/storage-shim.js). Server rules in server.js:
  `ACCESS` (who can read/write each list), `PUBLIC_WRITE_KEYS`, `PUBLIC_READ_KEYS`.
- **Saves merge by record id**: a save that leaves a record out does NOT delete it (only
  `expenses` deletes by omission). To delete, set `deleted: true` on the record and filter
  it out where it's read.
- `window.storage.get` throws when a key doesn't exist yet: always wrap it in try/catch.
- Theme: CSS tokens `--mr-bg`, `--mr-surface`, `--mr-surface-2`, `--mr-text`, `--mr-muted`,
  `--mr-line`, `--mr-brand` (text), `--mr-brand-fill` (fills), `--mr-brand-soft`, `--mr-ok`,
  `--mr-bad`; dark mode via `html[data-theme="dark"]`.
- `backend/device-catalog.js` is a copy of `frontend/src/device-catalog.js`: keep them the same.

## Deploying (Railway)
GitHub pushes don't trigger Railway, so deploy by hand after every merge to main:
Railway MCP `connect-service-source` with repo `paarthkrr/Phoneshop`, branch `main`, for
- backend "Phoneshop": service c01e4f29-2956-44c4-9a90-81650ad82e9a (root `backend`)
- website: service 70b53baf-3c74-4e09-bcca-240f42562e00 (root `frontend`)
- project 569d1619-02eb-43cb-bc66-7c9dda0d142b, environment bbd7f39e-3471-4d07-8a85-61810ebf7693
Backend URL https://phoneshop-production-4894.up.railway.app. Then check the live bundle
actually contains the change (portal screens are lazy chunks: look inside the chunk).

## Working routine
1. Branch from main, build (`cd frontend && npx vite build`).
2. Backend tests on a fresh database:
   `PGPASSWORD=testpass psql -U postgres -h localhost -w -c "DROP DATABASE IF EXISTS t_fresh" -c "CREATE DATABASE t_fresh"`
   then `DATABASE_URL=postgres://postgres:testpass@localhost:5432/t_fresh npm test` in `backend/`
   (start Postgres with `service postgresql start` if needed).
3. Click through the change in a real browser (Playwright, Chromium is preinstalled),
   phone width and desktop, light and dark.
4. Squash-merge the PR, deploy both services, verify live.
Never `pkill -f` a pattern that also appears in your own command line.
