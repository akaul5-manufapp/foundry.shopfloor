"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import syncConfig from "@/config/sync-config.json"

const REMOTE_BASE: Record<string, string> = {
  dev: "https://dev.manuf.app/api",
  prod: "https://manuf.app/api",
}
const BASE = REMOTE_BASE[syncConfig.environment] ?? REMOTE_BASE.dev
const SITE_ID = syncConfig.site_id

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getToken(): string {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null
  if (!token) throw new Error("Not authenticated")
  return token
}

async function remoteGet(path: string, params: Record<string, string | number | boolean | number[]>): Promise<unknown> {
  const url = new URL(`${BASE}/${path}`)
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) {
      // Use repeated params (e.g. running=0&running=1&running=2) — default axios behavior in foundry.react
      for (const item of v) url.searchParams.append(k, String(item))
    } else {
      url.searchParams.set(k, String(v))
    }
  }
  const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${getToken()}` } })
  if (res.status === 401) throw new Error("Session expired — please sign in again")
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    throw new Error(`Remote ${res.status} at ${path}${detail ? `: ${detail.slice(0, 120)}` : ""}`)
  }
  return res.json()
}

function arr(data: unknown, ...keys: string[]): unknown[] {
  if (Array.isArray(data)) return data
  if (data && typeof data === "object") {
    for (const k of keys) {
      const v = (data as Record<string, unknown>)[k]
      if (Array.isArray(v)) return v
    }
  }
  return []
}

// ---------------------------------------------------------------------------
// Sync runners (called from the browser, write to SQLite via ingest routes)
// ---------------------------------------------------------------------------
async function runMastersSync(): Promise<string> {
  const [machinesData, employeesData, shiftsData] = await Promise.all([
    remoteGet("site/machines", { site_id: SITE_ID, children: "none", include_tags: false, minimal: true }),
    remoteGet("site/employees", { site_id: SITE_ID }),
    remoteGet("site/shifts", { site_id: SITE_ID }),
  ])

  const res = await fetch("/api/sync/ingest/masters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      machines: arr(machinesData, "machines", "data", "results"),
      operators: arr(employeesData, "employees", "data", "results"),
      shifts: arr(shiftsData, "shifts", "data", "results"),
    }),
  })
  const json = await res.json() as { success: boolean; error?: string; data?: { machines: number; operators: number; shifts: number } }
  if (!json.success) throw new Error(json.error ?? "Ingest failed")
  const d = json.data!
  return `${d.machines} machines · ${d.operators} operators · ${d.shifts} shifts`
}

async function runTransactionalSync(): Promise<string> {
  const allSos: unknown[] = []
  let page = 1
  const perPage = 50

  while (true) {
    const data = await remoteGet("v2/partner/so/list", {
      site_id: SITE_ID,
      process_status: "total",
      running: [0, 1, 2],
      page,
      per_page: perPage,
    }) as Record<string, unknown>

    const soList = arr(data, "so", "sales_orders", "results", "data")
    if (soList.length === 0) break
    allSos.push(...soList)

    const total = Number(data?.total ?? data?.count ?? 0)
    if (allSos.length >= total || soList.length < perPage) break
    page++
  }

  const res = await fetch("/api/sync/ingest/transactional", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ salesOrders: allSos }),
  })
  const json = await res.json() as { success: boolean; error?: string; data?: { salesOrders: number } }
  if (!json.success) throw new Error(json.error ?? "Ingest failed")
  return `${json.data!.salesOrders} orders synced`
}

async function runInventorySync(): Promise<string> {
  // Fetch all locally-known SKUs that have been synced from remote
  const skusRes = await fetch("/api/skus").then((r) => r.json()) as {
    data?: { id: number; externalId: number | null; label: string }[]
  }
  const skus = (skusRes.data ?? []).filter((s) => s.externalId != null)

  if (skus.length === 0) throw new Error("No synced SKUs found — run Orders sync first")

  const wh_id = syncConfig.warehouse_id

  // For each SKU, fetch available bundles (live batch-wise inventory) from the warehouse
  const batches: { skuExternalId: number; warehouseId: number; bundles: unknown[] }[] = []

  await Promise.all(
    skus.map(async (sku) => {
      try {
        const data = await remoteGet("site/inventory/bundles", {
          wh_id,
          sku_id: sku.externalId!,
        }) as Record<string, unknown>

        const bundles = arr(data, "bundles", "data", "results")
        if (bundles.length > 0) {
          batches.push({ skuExternalId: sku.externalId!, warehouseId: wh_id, bundles })
        }
      } catch {
        // No bundles for this SKU — skip silently
      }
    })
  )

  const res = await fetch("/api/sync/ingest/inventory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ batches }),
  })
  const json = await res.json() as { success: boolean; error?: string; data?: { count: number } }
  if (!json.success) throw new Error(json.error ?? "Ingest failed")

  const skusWithBundles = batches.length
  return `${json.data!.count} bundles across ${skusWithBundles} SKUs`
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------
interface SyncState {
  status: "idle" | "loading" | "ok" | "error"
  message: string
}

const IDLE: SyncState = { status: "idle", message: "" }

export default function SyncPanel() {
  const router = useRouter()
  const [masters, setMasters] = useState<SyncState>(IDLE)
  const [transactional, setTransactional] = useState<SyncState>(IDLE)
  const [inventory, setInventory] = useState<SyncState>(IDLE)

  function run(
    setter: (s: SyncState) => void,
    fn: () => Promise<string>
  ) {
    setter({ status: "loading", message: "" })
    fn()
      .then((msg) => {
        setter({ status: "ok", message: msg })
        router.refresh()
      })
      .catch((e: unknown) => {
        setter({ status: "error", message: e instanceof Error ? e.message : String(e) })
      })
  }

  return (
    <section>
      <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Sync from Remote</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SyncCard
          title="Masters"
          description="Machines · Operators · Shifts"
          state={masters}
          onSync={() => run(setMasters, runMastersSync)}
        />
        <SyncCard
          title="Orders"
          description="Sales orders & line items"
          state={transactional}
          onSync={() => run(setTransactional, runTransactionalSync)}
        />
        <SyncCard
          title="Inventory"
          description="Live batches / lots per SKU"
          state={inventory}
          onSync={() => run(setInventory, runInventorySync)}
        />
      </div>
    </section>
  )
}

function SyncCard({
  title,
  description,
  state,
  onSync,
}: {
  title: string
  description: string
  state: SyncState
  onSync: () => void
}) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl px-5 py-4 shadow-sm flex flex-col gap-3">
      <div>
        <p className="font-semibold text-gray-800">{title}</p>
        <p className="text-xs text-gray-400 mt-0.5">{description}</p>
      </div>

      {state.status === "ok" && (
        <p className="text-xs text-green-600">{state.message}</p>
      )}
      {state.status === "error" && (
        <p className="text-xs text-red-500 break-words" title={state.message}>
          {state.message}
        </p>
      )}

      <button
        onClick={onSync}
        disabled={state.status === "loading"}
        className="mt-auto w-full px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {state.status === "loading" ? "Syncing…" : "Sync Now"}
      </button>
    </div>
  )
}
