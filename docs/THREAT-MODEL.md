# Threat model

What Knotwork holds, who might get at it, what stops them, and what does not.
To report a problem, see [SECURITY.md](../SECURITY.md); after one, see
[BREACH-RESPONSE.md](BREACH-RESPONSE.md). The design choices behind this are in
[DECISIONS.md](DECISIONS.md).

## What is worth protecting

- The guest list: names, emails, phone numbers, and dietary needs, which can be
  medical.
- The plan itself. Losing it is as bad as leaking it.
- A planner's private records about clients.
- Secrets: the database service key, cron secret, and third-party API keys.

Without an account, the guest list and plan stay in the browser, except the part
a question to Charis needs, which passes through the server to the AI service and
is not kept. Account data, links and planner records exist only with an account.

## Who might try, and what stops them

| Threat | Defence | Checked by |
| --- | --- | --- |
| One account reads another's wedding | Row-level security on every table; `security definer` functions check membership | `suite/lib/testing/database.test.ts` and the `*.migrations.test.ts` files run the real migrations in PGlite |
| Somebody who has only the public web | Guest, helper, supplier and website links serve AES-GCM ciphertext; the key is after the `#`, which browsers do not send | `suite/lib/share/crypto.test.ts` |
| Script on the page sends the guest list elsewhere | `connect-src` allows only this site, Supabase and Sentry | `suite/next.config.test.ts` |
| The page is framed to trick a click | `frame-ancestors 'none'` | `suite/next.config.ts` |
| Error reports carry guest data | Wording is cut to a fixed word list before it leaves | `suite/lib/sentry/scrub.test.ts` |
| A connected app (such as Claude) does more than it was allowed | Its token gets the database role `connected_app`, which has no privileges; it goes only through the connector, which cannot send | `supabase/migrations/20261208000001_connected_app_hook_claims.sql` |
| A forwarded invite | Works once, for 14 days; members can see who joined and remove planners and assistants | `supabase/migrations/20261204000001_invite_links.sql` |
| Strangers running up costs or flooding | Per-account and per-address rate limits | `suite/lib/server/rateLimit.ts` |
| Somebody calls the scheduled jobs | A secret, compared in constant time | `suite/app/api/cron/` |
| Data destroyed | Version history, and a nightly encrypted backup restored as a test | [BACKUPS.md](BACKUPS.md) |

## What is not defended

Stated so nobody assumes otherwise.

- **Whoever runs the server can read account weddings.** Storage is encrypted at
  rest, not end to end. See [DECISIONS.md](DECISIONS.md).
- **A link is its own password.** Anyone holding the whole link can open it.
- **Inline scripts are allowed** by the Content Security Policy. An injected
  script could act in the page, though `connect-src` limits where it can send.
- **Rate limits are per server instance**, so they slow an attack rather than
  cap it.
- **A custom AI key address is checked when resolved**, so a name that changes
  its answer a moment later (DNS rebinding) is not caught.
