# Architectural Patterns

## Local API route shape

Every route under `app/api/**/route.ts` follows the same shape (e.g.
`app/api/orders/route.ts:4`, `app/api/production/route.ts:4`,
`app/api/shopfloor-inventory/route.ts:4`):

1. Wrap the whole handler body in `try { ... } catch (e) { ... }`.
2. Parse `searchParams` manually and coerce with `Number(...)`; treat `0`/`NaN` as "missing"
   and return `NextResponse.json({ success: false, error }, { status: 400 })`.
3. On success, return `NextResponse.json({ success: true, data, ...extra })` (e.g. `total`,
   `page`, `unsyncedCount` alongside `data`).
4. On unexpected failure, return `NextResponse.json({ success: false, error: String(e) }, { status: 500 })`.

There is no shared response-builder helper — this shape is copy-pasted per route. When
adding a new route, match it exactly rather than introducing a different envelope; the
client fetch call sites (e.g. `app/workCenter/custom/page.tsx:81`,
`components/SyncPanel.tsx:73`) all assume `{ success, data, error }`.

Write endpoints that mutate a running total do it with Prisma's atomic `increment` rather
than read-modify-write (`app/api/shopfloor-inventory/route.ts:48`,
`app/api/production/route.ts:68`).

## External-ID upsert convention

Every model that originates in the main Foundry ERP (`Machine`, `SalesOrder`, `Sku`,
`Shift`, `Operator`, `Bundle`) has two identifiers (`prisma/schema.prisma:10` onward):

- `id` — local autoincrement PK, used for FK relations within this SQLite DB
- `externalId` — the remote system's PK, `Int? @unique`, used as the upsert key

All ingest functions in `lib/ingest.ts` (`ingestMachines`, `ingestOperators`,
`ingestShifts`, `ingestSalesOrders`, `ingestBundles`) follow the same
`prisma.<model>.upsert({ where: { externalId }, update, create })` pattern, skip records
missing `id`/`label`, and return a count of records processed. Follow this pattern for any
new synced entity — don't key upserts on the remote's field names or on local `id`.

## Tolerant remote-response parsing

The main ERP's list endpoints don't use a consistent envelope key (`machines` vs. `data` vs.
`results`, etc.), so both sync paths independently implement the same "try each candidate
key, fall back to `[]`" helper:

- Server-side: `extractArray()` in `lib/ingest.ts:45`
- Client-side: `arr()` in `components/SyncPanel.tsx:42`

These are intentionally duplicated (not shared) because `lib/ingest.ts` imports
`@prisma/client` and is server-only, while `SyncPanel.tsx` runs in the browser. If you add a
new remote list endpoint, add its candidate keys to both call sites, not just one.

## Dual sync architecture (why there are two ways to sync)

There are two independent, parallel implementations of "pull masters/orders from the main
ERP and upsert into SQLite":

- **Server-side / scheduled**: `worker/index.ts` runs BullMQ `Worker`s on cron schedules
  (`SYNC_CRON`, `MASTERS_SYNC_CRON`) in a **separate Node process** from the Next.js server.
  It calls `lib/masterSync.ts:69` (`runMasterSync`) → `lib/remoteApi.ts:75` (`remoteGet`),
  which reads/refreshes the bearer token from the SQLite `Config` table
  (`lib/remoteApi.ts:24`), because a standalone worker process has no `localStorage`.
- **Client-side / manual**: `components/SyncPanel.tsx` runs in the browser when an operator
  clicks a "Sync Now" button, reads the token from `localStorage`
  (`components/SyncPanel.tsx:18`), fetches directly from `manuf.app`/`dev.manuf.app`, then
  POSTs the raw payload to `app/api/sync/ingest/*` routes, which call the **same**
  `lib/ingest.ts` upsert functions.

Both paths converge on `lib/ingest.ts` for the actual DB writes — that's the one thing that
should stay unified. Everything upstream of it (fetching + auth) is duplicated on purpose
because of the localStorage constraint above; don't try to unify the fetch/auth layer
without solving that constraint first.

Redis connection-option parsing (`redisOpts()`, turning `REDIS_URL` into `{host, port}`) is
similarly duplicated verbatim between `lib/queue.ts:6` and `worker/index.ts:12`, since
`worker/index.ts` runs as a standalone `tsx` script and doesn't share Next.js's module
resolution.

## Auth token storage

JWTs are persisted in two places for two different consumers, not one shared store:

- `localStorage` (`access_token`/`refresh_token`) — read by the browser
  (`components/AuthProvider.tsx:25`, `components/SyncPanel.tsx:18`)
- SQLite `Config` key-value table (`api_access_token`/`api_refresh_token`) — read by the
  Next.js server and the worker process (`lib/remoteApi.ts:24`), populated by
  `app/api/auth/signin/route.ts` after the browser signs in

Only the server-side path (`lib/remoteApi.ts:30` `refreshStoredToken`) auto-refreshes on a
401 and retries once. The client-side path does not refresh — a 401 there surfaces as an
error and the operator re-authenticates via `AuthModal`.

## BullMQ job pattern

API routes never do sync work inline — they enqueue a job and return `202` immediately
(`app/api/sync/route.ts:37`, `app/api/sync/masters/route.ts`). Each enqueue:

1. Creates a `SyncLog` row with `status: "PENDING"` first, to get an id.
2. Adds a job to the relevant queue (`lib/queue.ts:18`/`:25`) with `{ syncLogId, ... }` as
   job data and `{ attempts: 3, backoff: { type: "exponential", delay } }`.
3. The worker (`worker/index.ts:27` `processSyncJob`, `:100` `processMastersJob`) updates
   that same `SyncLog` row through `RUNNING` → `SUCCESS`/`FAILED`, including on the
   `worker.on("failed", ...)` handler.

`SyncLog.type` distinguishes `PRODUCTION_PUSH` from `MASTERS` jobs sharing one table — query
patterns should filter on `type`, not assume one row shape per queue.

## Config-driven UI and sync parameters

Two JSON files under `config/` are imported as typed static modules (not fetched) and
control behavior without code changes:

- `config/wc-config.json` (typed by `WcConfig` in `types/index.ts:1`) — kiosk section order
  and visibility, which table columns show, the rejection-reason list. Read in both
  `app/workCenter/custom/page.tsx:15` (server bundle) for rendering logic and passed down as
  `config` props to each `components/workCenter/*` component, which itself checks
  `config.visible` before rendering.
- `config/sync-config.json` — `environment` (`dev`/`prod` → base URL), `site_id`,
  `company_id`, `warehouse_id`, `masters_sync_cron`. Imported by `lib/remoteApi.ts:2`,
  `lib/masterSync.ts:8`, `worker/index.ts:5`, and `components/SyncPanel.tsx:5` — i.e. both
  the server and the browser bundle read the same file, so it must not contain secrets.

When adding a new configurable behavior, prefer adding a key to one of these files over a
new environment variable or a hardcoded constant, to stay consistent with the rest of the
app.

## Derived fields computed at read time

`ShopfloorInventory.availableQuantity` is not stored — every read recomputes
`issuedQuantity - consumedQuantity - rejectedQuantity` in the API route
(`app/api/shopfloor-inventory/route.ts:22`, `:63`). Follow this for any other value that's a
pure function of already-stored fields; don't add a stored column that could drift out of
sync with its inputs.
