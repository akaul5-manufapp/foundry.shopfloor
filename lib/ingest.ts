// Upsert functions that accept raw remote API payloads and save them to SQLite.
// Used by both the client-side sync buttons (via ingest API routes) and the
// BullMQ sync worker (via masterSync.ts / transactionalSync.ts).
import { prisma } from "./db"

// ---------------------------------------------------------------------------
// Remote API response shapes
// ---------------------------------------------------------------------------
export interface RemoteMachine {
  id: number; label: string; description?: string
  is_cluster?: boolean; status?: number
}
export interface RemoteEmployee { id: number; name: string; employee_id?: string }
export interface RemoteShift { id: number; label: string; start_time?: string; end_time?: string }
export interface RemoteSkuInfo {
  id: number; label: string; units?: string
  // target quantity — API may use any of these field names
  total?: number; curr_total?: number; required?: number; qty?: number; quantity?: number
}
export interface RemoteSo {
  id: number; label: string
  partner?: { id?: number; name?: string }
  process_info?: RemoteSkuInfo[]
  skus?: RemoteSkuInfo[]
}
export interface RemoteInventoryItem {
  machine_id?: number; so_id?: number; sku_id?: number
  issued?: number; consumed?: number; rejected?: number
  quantity?: number; remaining?: number; available?: number
  bundle?: { id?: number; label?: string }
  sku?: { id?: number }
}

// amount is a map of sku_id (as string key) → available quantity
export interface RemoteBundle {
  id: number
  label: string
  serial_label?: string
  amount?: Record<string, number>
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export function extractArray<T>(data: unknown, ...keys: string[]): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === "object") {
    for (const key of keys) {
      const val = (data as Record<string, unknown>)[key]
      if (Array.isArray(val)) return val as T[]
    }
  }
  return []
}

// ---------------------------------------------------------------------------
// Masters
// ---------------------------------------------------------------------------
export async function ingestMachines(machines: RemoteMachine[]): Promise<number> {
  let count = 0
  for (const m of machines) {
    if (!m.id || !m.label) continue
    const isCluster = m.is_cluster ?? false
    const status = m.status ?? 1
    await prisma.machine.upsert({
      where: { externalId: m.id },
      update: { label: m.label, description: m.description ?? null, isCluster, status },
      create: { externalId: m.id, label: m.label, description: m.description ?? null, isCluster, status },
    })
    count++
  }
  return count
}

export async function ingestOperators(employees: RemoteEmployee[]): Promise<number> {
  let count = 0
  for (const e of employees) {
    if (!e.id || !e.name) continue
    await prisma.operator.upsert({
      where: { externalId: e.id },
      update: { name: e.name, employeeId: e.employee_id ?? null },
      create: { externalId: e.id, name: e.name, employeeId: e.employee_id ?? null },
    })
    count++
  }
  return count
}

export async function ingestShifts(shifts: RemoteShift[]): Promise<number> {
  let count = 0
  for (const s of shifts) {
    if (!s.id || !s.label) continue
    await prisma.shift.upsert({
      where: { externalId: s.id },
      update: { name: s.label, startTime: s.start_time ?? "", endTime: s.end_time ?? "" },
      create: { externalId: s.id, name: s.label, startTime: s.start_time ?? "", endTime: s.end_time ?? "" },
    })
    count++
  }
  return count
}

// ---------------------------------------------------------------------------
// Transactional  (also upserts SKUs discovered via process_info)
// ---------------------------------------------------------------------------
export async function ingestSalesOrders(salesOrders: RemoteSo[]): Promise<number> {
  let count = 0
  for (const so of salesOrders) {
    if (!so.id || !so.label) continue

    const localSo = await prisma.salesOrder.upsert({
      where: { externalId: so.id },
      update: { label: so.label, customer: so.partner?.name ?? "", status: "RUNNING" },
      create: { externalId: so.id, label: so.label, customer: so.partner?.name ?? "", status: "RUNNING" },
    })

    const skuInfos = so.process_info ?? so.skus ?? []
    for (const sku of skuInfos) {
      if (!sku.id || !sku.label) continue

      const localSku = await prisma.sku.upsert({
        where: { externalId: sku.id },
        update: { label: sku.label, unit: sku.units ?? "pcs" },
        create: { externalId: sku.id, label: sku.label, unit: sku.units ?? "pcs" },
      })

      const qty = sku.total ?? sku.quantity ?? sku.qty ?? sku.required ?? sku.curr_total ?? 0
      const existing = await prisma.orderItem.findFirst({
        where: { soId: localSo.id, skuId: localSku.id },
      })
      if (existing) {
        await prisma.orderItem.update({ where: { id: existing.id }, data: { quantity: qty } })
      } else {
        await prisma.orderItem.create({ data: { soId: localSo.id, skuId: localSku.id, quantity: qty } })
      }
    }
    count++
  }
  return count
}

// ---------------------------------------------------------------------------
// Bundles (live warehouse inventory, batch / lot based)
// ---------------------------------------------------------------------------

export async function ingestBundles(
  bundles: RemoteBundle[],
  skuExternalId: number,
  warehouseId: number
): Promise<number> {
  const sku = await prisma.sku.findUnique({ where: { externalId: skuExternalId } })
  if (!sku) return 0

  let count = 0
  for (const b of bundles) {
    if (!b.id || !b.label) continue
    // amount map uses sku_id as string key
    const qty =
      b.amount?.[String(skuExternalId)] ??
      b.amount?.[skuExternalId as unknown as string] ??
      0

    await prisma.bundle.upsert({
      where: { externalId: b.id },
      update: { label: b.label, quantity: qty, warehouseId, skuId: sku.id },
      create: { externalId: b.id, label: b.label, skuId: sku.id, quantity: qty, warehouseId },
    })
    count++
  }
  return count
}

// ---------------------------------------------------------------------------
// Shopfloor Inventory (issued / consumed at work centers)
// ---------------------------------------------------------------------------
export async function ingestInventory(items: RemoteInventoryItem[]): Promise<number> {
  let count = 0
  for (const item of items) {
    const skuExtId = item.sku_id ?? (item.sku?.id ?? null)

    const machine = item.machine_id
      ? await prisma.machine.findUnique({ where: { externalId: item.machine_id } })
      : null
    const so = item.so_id
      ? await prisma.salesOrder.findUnique({ where: { externalId: item.so_id } })
      : null
    const sku = skuExtId
      ? await prisma.sku.findUnique({ where: { externalId: skuExtId } })
      : null

    if (!machine || !so || !sku) continue

    const issued = item.issued ?? item.quantity ?? 0
    const consumed = item.consumed ?? 0
    const rejected = item.rejected ?? 0

    const existing = await prisma.shopfloorInventory.findFirst({
      where: { machineId: machine.id, soId: so.id, skuId: sku.id },
    })
    if (existing) {
      await prisma.shopfloorInventory.update({
        where: { id: existing.id },
        data: { issuedQuantity: issued, consumedQuantity: consumed, rejectedQuantity: rejected },
      })
    } else {
      await prisma.shopfloorInventory.create({
        data: {
          machineId: machine.id, soId: so.id, skuId: sku.id,
          issuedQuantity: issued, consumedQuantity: consumed, rejectedQuantity: rejected,
        },
      })
    }
    count++
  }
  return count
}
