# foundry.shopfloor — Agent Guide

> Also read `../AGENTS.md` first — this app pins a pre-release Next.js with breaking API
> changes vs. what you've trained on. Check `node_modules/next/dist/docs/` before writing
> framework-adjacent code.

## What this is

A shop-floor kiosk/terminal app for a manufacturing plant: operators log production
quantities and rejections against a machine/order/SKU/shift/operator combination, and view
live shopfloor inventory. It runs **on-site, mostly offline**, backed by local SQLite, and
periodically syncs master data down from and production data up to the main Foundry ERP
(`foundry.django`, reachable as `manuf.app` / `dev.manuf.app`) over HTTP. It is a satellite
of the `foundry.react` + `foundry.django` product — see `/home/akaul5/foundry/CLAUDE.md` for
how the repos relate.

## Tech stack

- Next.js 16 (App Router) + React 19 + TypeScript, Tailwind CSS v4
- Prisma 5 ORM + SQLite (`prisma/schema.prisma`) — the local system of record
- BullMQ + Redis — background job queue, consumed by a **separate** worker process
  (`worker/index.ts`), not the Next.js server
- Docker Compose: `web` (Next.js), `worker` (BullMQ consumer), `redis` — see
  `docker-compose.yml`, `Dockerfile`, `Dockerfile.worker`
- No test suite exists in this repo currently

## Key directories

| Path | Purpose |
|------|---------|
| `app/api/*/route.ts` | Local REST API — CRUD over SQLite for the kiosk UI (17 routes) |
| `app/api/sync/` | Sync endpoints: trigger production push (`sync/route.ts`), trigger masters pull (`sync/masters/route.ts`), ingest webhooks used by the browser-driven sync (`sync/ingest/*`) |
| `app/workCenter/custom/page.tsx` | The kiosk page — reads config from `config/wc-config.json` to decide which sections render |
| `app/page.tsx` | Dashboard: machine launcher, active orders, sync status |
| `components/workCenter/` | Kiosk UI sections (Header, ProductionForm, ShopfloorInventory, ProductionLogs, SummaryCards, SelectionModal) |
| `components/AuthProvider.tsx`, `AuthModal.tsx` | Client-side auth gate — stores JWT in `localStorage` |
| `components/SyncPanel.tsx` | Browser-driven sync (calls `manuf.app` directly using the browser's token) |
| `lib/db.ts` | Prisma client singleton (`lib/db.ts:5`) |
| `lib/remoteApi.ts` | Server-side authenticated client for `manuf.app`, token stored in SQLite `Config` table (`lib/remoteApi.ts:75` `remoteGet`) |
| `lib/masterSync.ts` | Server-side sync orchestration, called by the BullMQ worker (`lib/masterSync.ts:69` `runMasterSync`) |
| `lib/ingest.ts` | Upsert functions from remote API shapes → Prisma models, shared by both sync paths |
| `lib/queue.ts` | BullMQ `Queue` singletons (`sync`, `masters`) used by the Next.js API routes to enqueue jobs |
| `worker/index.ts` | Standalone Node process: BullMQ `Worker`s + cron scheduling (`repeat` option) — run via `npm run worker` |
| `config/wc-config.json` | Drives kiosk layout: section order/visibility, table columns, rejection reason list |
| `config/sync-config.json` | Environment (`dev`/`prod`), `site_id`/`company_id`/`warehouse_id`, masters sync cron |
| `prisma/schema.prisma` | 11 models — `Machine`, `SalesOrder`, `OrderItem`, `Sku`, `Shift`, `Operator`, `ProductionLog`, `ShopfloorInventory`, `InventorySnapshot`, `Bundle`, `Config`, `SyncLog` |
| `types/index.ts` | Shared TS interfaces mirrored from Prisma models + remote API config shapes |

## Essential commands

```bash
npm run dev          # Next.js dev server, localhost:3000
npm run build && npm run start
npm run lint

npm run worker        # BullMQ worker process (separate from the Next.js server, needs Redis)

npx prisma migrate dev --name <name>   # after editing prisma/schema.prisma
npm run db:seed       # prisma/seed.ts — wipes and reseeds dev data
npm run db:reset       # migrate reset --force && seed

docker compose up      # redis + web + worker together, shared SQLite volume in ./data
```

Local API base is `/api/*`; the remote Foundry ERP API base is `https://dev.manuf.app/api`
or `https://manuf.app/api` depending on `config/sync-config.json`'s `environment` key.

## Additional documentation

- `.claude/docs/architectural_patterns.md` — sync architecture (dual browser/worker sync
  paths, external-ID upsert convention, tolerant remote-shape parsing), API route
  conventions, and config-driven UI pattern. Read before touching sync code or adding a
  new local API route.
