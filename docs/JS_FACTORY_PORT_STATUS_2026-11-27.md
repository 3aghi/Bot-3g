# JavaScript Factory Port — Status & Execution Plan
Date: 2026-11-27
Target branch: `main` (JavaScript / Telegram Serverless)
Reference only: Python v32 archive and historical notes. Do not develop on the Python backup branch.

## Ground rules
- Preserve the existing v32 behavior and feature set; do not replace real behavior with menus, placeholders, mock payments, or simplified substitutes.
- A catalog entry is not a completed child bot. Mark a child as implemented only when its runtime, configuration, lifecycle, persistence, permissions, and tests exist.
- Keep wallet amounts integer-based and idempotent. Never add direct balance edits as a shortcut.
- Keep owner-only operations guarded by the owner ID in `tgcloud/lib/access.js`, with audit records for privileged changes.
- Telegram Serverless is the deployment target. Validate against its actual runtime/API, not ordinary Node assumptions.
- Never store Bot API tokens or TGCloud CLI credentials in source, commits, logs, test fixtures, or chat. CI credentials belong in GitHub Actions Secrets.

## Snapshot from source inspection (2026-11-27)
- `package.json` identifies an ESM project, version 37.0.0, with `@tgcloud/cli ^0.2.0`, syntax check, deploy, migrate, and aggregate test scripts.
- `tgcloud.jsonc` configures static Mini App hosting from `static/`.
- `tgcloud/lib/catalog.js` contains the 13 v32 kinds in this order: selfbot, member13, gifthunter, groupmgr, saghipool, mediabot, anonbot, contest, storebuilder, gamebot, ultrabot, reactionbot, uploader.
- `tgcloud/handlers/callback_query.js` currently tells users that selecting a kind is informational and that real child creation, payment, and deployment are not yet fully ported. This is a known functional gap, not a finished workflow.
- `tgcloud/handlers/message.js` currently has /start, /panel, /factory, /help, /owner, access grants/revokes, bans, public-mode control, and successful-payment dispatch. Presence of a command does not prove its full production behavior.
- `tgcloud/lib/access.js` defines the factory owner ID and public-mode/access-grant/ban checks. Owner checks must remain centralized.
- `tgcloud/schema.js` contains factory users, child-bot/job records, access/audit/settings, conversations, and wallet tables. Any schema change must be additive unless a separately reviewed migration plan proves otherwise.
- `tests/run_all.sh` includes schema, atomicity, Mini App, TON, probe, six child-bot-oriented test modules, parity/import checks, and JavaScript syntax checking. The script's presence is not evidence that it has been run successfully in this environment.
- No live Telegram deployment or end-to-end BotFather/Serverless verification is recorded by this inspection.

## Priority roadmap

### P0 — Make the mother bot safely deployable
1. Confirm BotFather Serverless is enabled for the intended mother bot.
2. Keep the TGCloud CLI access token (format `app<id>:<secret>`) separate from the Telegram Bot API token.
3. Add CLI token only as repository Actions secret `TGCLOUD_TOKEN`; never commit it.
4. Add a CI deploy workflow only after reviewing the repository's lockfile, CLI behavior, and migration policy. CI must not auto-apply destructive or unreviewed database migrations.
5. Run syntax checks, the complete offline suite, TGCloud module runs, then a controlled deploy and live /start, callback, database, and Mini App smoke test.
6. Record evidence separately as OFFLINE VERIFIED, SERVERLESS RUN VERIFIED, and TELEGRAM LIVE VERIFIED.

### P1 — Complete the child-bot factory lifecycle
1. Replace informational `kind:` callback with a persistent creation wizard: select kind, validate inputs, show terms/cost, confirm, create idempotent job.
2. Define explicit job states and recovery semantics (queued → provisioning → deployed / failed / cancelled); retries must not create duplicate child bots or charges.
3. Implement secure token intake without logging or echoing secrets; encrypt or avoid long-term storage where platform capabilities permit.
4. Build and verify actual child runtime templates for all 13 catalog kinds. Do not mark catalog-only entries complete.
5. Add ownership checks on every child read/write/action; add per-child status, settings, pause/resume, delete confirmation, and audit trail.
6. Separate “managed bot/token creation” from code deployment and runtime provisioning. A Bot API feature that creates/manages a bot does not by itself deploy its code.

### P2 — Port the v32 feature inventory without regressions
Track each domain against the Python reference and the current JS implementation:
- Selfbot and account tools
- Member getter and subscription/store flows
- Gift Hunter and market monitoring
- Group manager and moderation/automation
- Saghi Pool economy/game systems
- Media search/library
- Anonymous chat and matchmaking
- Contests and membership-gated draws
- Multi-vendor store/orders
- Group games
- Stars getter, referrals, and withdrawals
- Reaction network
- Uploader and file delivery
- Shared wallet, TON/Stars payments, referrals, subscriptions, Mini App, owner panel, permissions, audit, backups, and migrations

For each feature record: source reference, JS module(s), schema/data mapping, callbacks/commands, payment effects, permission boundary, test IDs, and verification level.

### P3 — Release quality
- Add tests for authorization boundaries, duplicate updates, replayed payments, callback expiry, concurrent jobs, partial failures, retries, and data migration.
- Add operational limits and observability compatible with Serverless constraints; never assume timers, persistent processes, or unrestricted Node APIs.
- Publish operator documentation: setup, secrets, deployment, migrations, backup/export, incident recovery, and feature matrix.
- Freeze a release only after offline tests and real Telegram smoke tests have evidence.

## Immediate regression guard added with this plan
`tests/test_catalog.mjs` locks the exact 13 catalog IDs/order and verifies unique IDs, names, descriptions, and lookup behavior. It does not claim that all 13 child bots are implemented.
