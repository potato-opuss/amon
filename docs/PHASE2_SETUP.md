# Phase 2 setup — Live mode

This is the exact, ordered runbook for a real deployment of Amon Live mode:
Telegram login, Trendyol order sync, D1 storage and alerts. It assumes a
Cloudflare account, a Telegram account and a Trendyol seller account.

Local mode keeps working with **no** D1, secrets, backend or network calls. If
any step below is skipped, the app still opens and `/api/*` returns
`503 backend_not_configured` instead of crashing.

> Wrangler/`workerd` cannot run on the Android/Termux development device used
> for this repository. Run the commands below on a normal computer, or from CI.

---

## 0. What you need

- Node.js 20+ and `npx` (Wrangler is downloaded on demand).
- A Cloudflare account with the Worker `amon` (or your own name).
- A Telegram bot token from BotFather.
- A Trendyol seller ID, API key and API secret created in the seller panel
  under **Hesap Bilgileri → Entegrasyon Bilgileri**.
- Three secrets: `ENCRYPTION_KEY`, `TELEGRAM_BOT_TOKEN`,
  `TELEGRAM_WEBHOOK_SECRET`.

Never commit any of these values. `.dev.vars`, `.env*`, `*.pem`, `*.key` and
`*.crt` are git-ignored.

---

## 1. Create the Telegram bot

1. Open Telegram and message **@BotFather**.
2. Send `/newbot`, choose a display name and a username ending in `bot`.
3. Copy the token (`123456789:AA...`). This is `TELEGRAM_BOT_TOKEN`.
4. Optional: `/setdescription`, `/setabouttext` and `/setuserpic` for branding.
5. Do **not** enable a webhook yet; step 5 does it with the secret header.

The bot must be able to message a user only after that user sends `/start`.
Amon never sends to a chat that has not started the bot.

---

## 2. Create the D1 database

```bash
npx wrangler d1 create amon
```

The command prints a `database_id`. Add the binding to `wrangler.toml` (the
file intentionally ships **without** a D1 binding so no placeholder id can be
deployed by accident):

```toml
[[d1_databases]]
binding = "DB"
database_name = "amon"
database_id = "<paste the id printed by wrangler>"
```

The binding name is **`DB`** and the Worker tests read exactly that name.

For local development, add the same block with a local database name and run
`npx wrangler d1 migrations apply amon --local`. Wrangler stores local data
under `.wrangler/`, which is git-ignored.

---

## 3. Apply migrations in order

Migration files live in `migrations/` and are named `NNNN_name.sql`. They must
be applied in ascending order and are forward-only.

```bash
# Preview first (optional but recommended)
npx wrangler d1 migrations list amon --remote

# Apply every pending migration, in order
npx wrangler d1 migrations apply amon --remote
```

`npm run audit` proves that every migration applies cleanly to an empty
in-memory SQLite database and that the numbering has no gaps. Do not rename or
edit a migration that has already been applied; add a new numbered file
instead.

Tables created by `0001_init.sql`:

`users`, `login_codes`, `sessions`, `stores`, `products`, `orders`,
`order_lines`, `sync_state`, `notifications`, `rate_limits`, `meta`.

All money columns are integer kuruş. All timestamps are UTC epoch
milliseconds. No customer name, address, phone, email or tax number is stored.

---

## 4. Set the Worker secrets

Generate two independent random secrets (32 random bytes = 64 hex characters):

```bash
openssl rand -hex 32   # use for ENCRYPTION_KEY
openssl rand -hex 32   # use for TELEGRAM_WEBHOOK_SECRET
```

If `openssl` is unavailable:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Then set all three secrets. Wrangler prompts for the value, so it never enters
your shell history in plain text:

```bash
npx wrangler secret put ENCRYPTION_KEY
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
```

What each secret does:

| Secret | Purpose |
| --- | --- |
| `ENCRYPTION_KEY` | AES-GCM key material for store credentials **and** HMAC pepper for login codes, session/IP hashes and rate-limit keys. Changing it makes existing store credentials unreadable and invalidates all sessions. |
| `TELEGRAM_BOT_TOKEN` | Sends login codes, alert digests and `/test` replies. |
| `TELEGRAM_WEBHOOK_SECRET` | Compared in constant time with Telegram's `X-Telegram-Bot-Api-Secret-Token` header on every webhook call. |

Rotating `ENCRYPTION_KEY` is a deliberate, destructive operation: disconnect
and reconnect every store afterwards, and expect all users to log in again.
There is no key-rotation migration in Phase 2.

---

## 5. Deploy and register the webhook

```bash
npx wrangler deploy
```

Note the deployed URL, for example
`https://amon.<your-subdomain>.workers.dev`. Then register the webhook:

```bash
AMON_PUBLIC_URL="https://amon.<your-subdomain>.workers.dev" \
TELEGRAM_BOT_TOKEN="<bot token>" \
TELEGRAM_WEBHOOK_SECRET="<the same webhook secret>" \
node scripts/set-telegram-webhook.mjs
```

Inspect it without printing the token:

```bash
TELEGRAM_BOT_TOKEN="<bot token>" node scripts/set-telegram-webhook.mjs --info
```

Remove it:

```bash
TELEGRAM_BOT_TOKEN="<bot token>" node scripts/set-telegram-webhook.mjs --delete
```

Expected webhook URL: `https://<host>/api/telegram/webhook`. Telegram must see
a `2xx` response. Amon always returns `200 {"ok":true}` for accepted updates,
including ignored ones, so Telegram does not retry forever.

---

## 6. Verify end to end

1. Open the deployed app over HTTPS.
2. Switch to **Live**, enter your Telegram username or numeric chat ID and tap
   **Send code**.
3. Open Telegram, send `/start` to the bot and copy the 6-digit code.
4. Enter the code in the app. A trial Pro session is created.
5. Connect a Trendyol store with seller ID, API key and API secret. Amon runs a
   read-only validation request before saving. Credentials are encrypted with
   AES-GCM and never returned to the browser.
6. Watch the first sync. It reads the last **30 days** in **14-day windows**,
   one bounded batch per scheduler tick. Trendyol only retains **3 months**;
   Amon clamps any requested start date to 90 days.
7. In Telegram send:

   | Command | Expected result |
   | --- | --- |
   | `/start` | A fresh 6-digit login code |
   | `/bugun` | Today's profit summary |
   | `/zarar` | Products with negative real profit in the last 30 days |
   | `/durdur` | Alerts muted confirmation |
   | `/baslat` | Alerts enabled confirmation |
   | `/test` | One test alert (this is the delivery check) |
   | `/yardim` | Command list |

8. Confirm `/test` arrives. If it does not, run the webhook `--info` command
   and check `last_error_message`, then re-check the secret and URL.
9. Disconnect the store in the app. The encrypted credentials, orders, lines,
   sync state and notifications for that store are deleted immediately.
10. Delete the account. Every user-owned row, including sessions, login codes
    and user-scoped rate limits, is removed.

---

## 7. Scheduler and budgets

`wrangler.toml` registers `*/5 * * * *`. Cloudflare cron expressions are UTC;
the Worker converts day/month boundaries to **Europe/Istanbul** (UTC+3, no
daylight saving).

Per tick the scheduler is bounded to:

- 3 stores,
- 4 order pages total (at most 2 per store),
- 20 queued daily summaries,
- 2 Telegram digests.

Each store is claimed with a `sync_lock_until` lease and released in `finally`,
so overlapping cron invocations cannot sync the same store twice. Failures
back off exponentially up to 30 minutes; `401`/`403` pauses the store as
`invalid_credentials` and sends one credentials alert. `429` honours
`Retry-After` and retries twice with jittered backoff. Cursors are saved only
after the page batch commits, and a cursor is resumed with the same window.

Workers Free currently allows 100,000 requests/day, 10 ms CPU per invocation
and 50 subrequests. The bounds above are chosen to stay well inside those
limits even when several stores are due. If CPU is tight, reduce
`MAX_PAGES_TOTAL` or `MAX_STORES_PER_RUN` in `src/worker/scheduler.js`; the
sync resumes from D1 state on the next tick.

---

## 8. Rollback

There are no down migrations. Keep a forward-fix plan.

- **Bad Worker release:** `npx wrangler rollback [deployment-id]`, or redeploy
  the previous commit. D1 data is untouched.
- **Bad migration:** write a new `NNNN_fix.sql`. Do not edit the applied file.
  D1 Time Travel can restore a database to a point in the last 7 days (Free) or
  30 days (Paid); use it only after exporting anything you need.
- **Bad secret:** `npx wrangler secret put NAME` replaces it. Rotating
  `ENCRYPTION_KEY` requires reconnecting every store.
- **Runaway webhook:** `node scripts/set-telegram-webhook.mjs --delete`, then
  remove or rotate `TELEGRAM_WEBHOOK_SECRET`.
- **Disable Live entirely:** remove the cron trigger and/or the D1 binding and
  deploy. Local mode and the static app continue to work; `/api/*` returns
  `503 backend_not_configured`.

---

## 9. Operational checks

```bash
npm test           # pure logic, routes, security and sync tests
npm run check      # syntax-check all JS outside node_modules
npm run audit      # i18n, help, logging, imports, migrations, wrangler, SW hash
npm run secret-scan # working tree + full git history
```

Before every deploy:

1. `npm test && npm run check && npm run audit && npm run secret-scan`
2. If any precached file changed, `npm run sw:hash` and commit the new hash.
3. `npx wrangler deploy --dry-run` on a compatible machine.
4. After deploy, open `/api/health` and confirm the configured flags match the
   secrets you set. It returns booleans only, never values.
