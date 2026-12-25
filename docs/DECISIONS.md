# Design decisions

The choices that shape Knotwork, why, and what each one costs. The longer specs
are in [design/specs](design/specs/).

## 1. It works with no account

**Choice:** a wedding is stored in the browser; an account is only for sharing.
**Why:** nothing has to leave the device, and nobody has to trust a server to
try it.
**Cost:** clearing the browser loses an unbacked-up wedding, and every feature
has to say what it does without a server.

## 2. One document, merged part by part

**Choice:** one JSON document per wedding with a version number. A write naming
an old version is refused, then merged: each guest, table, block and job is
compared with what both sides last agreed.
**Why:** two people seating different guests should not have to choose, and one
document is one export file.
**Cost:** a hand-written merge. It is tested with random two-device orders of
events (`suite/lib/store/sync.property.test.ts`). CRDT libraries were not
adopted.

## 3. Links are sealed in the browser; accounts are not end to end

**Choice:** what a link publishes is AES-GCM encrypted with a key that travels
after the `#`. The account database is encrypted at rest only.
**Why:** a public link must not rest on a server keeping a secret. End to end
for accounts would break server features (calendar feeds, the connector,
planner tools), and a lost key would mean a lost wedding.
**Cost:** whoever runs the server can read account weddings. The Privacy Policy
says so.

## 4. The content security policy guards where data can go

**Choice:** `connect-src` is strict; `script-src` allows inline scripts.
**Why:** a per-request nonce did not reach Next's own scripts, and the threat
that matters is a guest list leaving for somewhere else.
**Cost:** weaker protection against injected script than a nonce would give.

## 5. A connected app gets a role that can do nothing

**Choice:** OAuth clients are given the database role `connected_app`.
**Why:** their tokens would otherwise be able to call everything the person can,
including deleting the account.
**Cost:** every ability an app needs has to be built into the connector.

## 6. Migrations only add

**Choice:** a migration never removes or renames.
**Why:** the old app meets the new schema during a release and after a rollback.
**Cost:** dead columns stay until the old app no longer uses them.
