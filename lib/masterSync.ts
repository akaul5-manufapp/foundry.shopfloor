import { remoteGet, getSyncConfig } from "./remoteApi"
import {
  ingestMachines, ingestOperators, ingestShifts, ingestSalesOrders,
  extractArray,
  type RemoteMachine, type RemoteEmployee, type RemoteShift, type RemoteSo,
} from "./ingest"

const cfg = getSyncConfig()

// ---------------------------------------------------------------------------
// Individual sync functions (server-side, used by BullMQ worker)
// ---------------------------------------------------------------------------

export async function syncMachines(): Promise<number> {
  const data = await remoteGet<unknown>("site/machines", {
    site_id: cfg.site_id,
    children: "none",
    include_tags: false,
    minimal: true,
  })
  return ingestMachines(extractArray<RemoteMachine>(data, "machines", "data", "results"))
}

export async function syncOperators(): Promise<number> {
  const data = await remoteGet<unknown>("site/employees", { site_id: cfg.site_id })
  return ingestOperators(extractArray<RemoteEmployee>(data, "employees", "data", "results"))
}

export async function syncShifts(): Promise<number> {
  const data = await remoteGet<unknown>("site/shifts", { site_id: cfg.site_id })
  return ingestShifts(extractArray<RemoteShift>(data, "shifts", "data", "results"))
}

export async function syncSalesOrders(): Promise<number> {
  let page = 1
  const perPage = 50
  let total = Infinity
  const allSos: RemoteSo[] = []

  while ((page - 1) * perPage < total) {
    const data = await remoteGet<unknown>("v2/partner/so/list", {
      site_id: cfg.site_id,
      strict: true,
      priorities: [1, 2, 3],
      running: [0, 1, 2],
      process_status: "total",
      page,
      per_page: perPage,
    })

    const soList = extractArray<RemoteSo>(data, "so", "sales_orders", "results", "data")
    if (soList.length === 0) break

    allSos.push(...soList)
    if (data && typeof data === "object") {
      const d = data as Record<string, unknown>
      total = Number(d.total ?? d.count ?? allSos.length)
    }
    if (soList.length < perPage) break
    page++
  }

  return ingestSalesOrders(allSos)
}

// ---------------------------------------------------------------------------
// Composite  — called by the BullMQ "masters" worker job
// ---------------------------------------------------------------------------
export async function runMasterSync(): Promise<{
  machines: number; operators: number; shifts: number; salesOrders: number
}> {
  const [machines, operators, shifts] = await Promise.all([
    syncMachines(),
    syncOperators(),
    syncShifts(),
  ])
  const salesOrders = await syncSalesOrders()
  return { machines, operators, shifts, salesOrders }
}
