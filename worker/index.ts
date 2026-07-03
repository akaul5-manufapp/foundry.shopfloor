import "dotenv/config"
import { Worker, Job, Queue } from "bullmq"
import { PrismaClient } from "@prisma/client"
import { runMasterSync } from "../lib/masterSync"
import syncConfig from "../config/sync-config.json"

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379"
const MAIN_SERVER_URL = process.env.MAIN_SERVER_URL ?? ""
const SYNC_CRON = process.env.SYNC_CRON ?? "*/15 * * * *"
const MASTERS_SYNC_CRON = process.env.MASTERS_SYNC_CRON ?? syncConfig.masters_sync_cron

function redisOpts() {
  try {
    const u = new URL(REDIS_URL)
    return { host: u.hostname, port: Number(u.port) || 6379 }
  } catch {
    return { host: "localhost", port: 6379 }
  }
}

const prisma = new PrismaClient()
const connection = redisOpts()

// ---------------------------------------------------------------------------
// Production push job  (sync unsynced ProductionLogs → MAIN_SERVER_URL)
// ---------------------------------------------------------------------------
async function processSyncJob(job: Job) {
  const { syncLogId } = job.data as { syncLogId: number; mainServerUrl?: string }

  await prisma.syncLog.update({
    where: { id: syncLogId },
    data: { status: "RUNNING" },
  })

  const unsynced = await prisma.productionLog.findMany({
    where: { synced: false },
    include: {
      machine:  { select: { label: true } },
      so:       { select: { label: true } },
      sku:      { select: { label: true, unit: true } },
      operator: { select: { name: true } },
      shift:    { select: { name: true } },
    },
  })

  if (unsynced.length === 0) {
    await prisma.syncLog.update({
      where: { id: syncLogId },
      data: { status: "SUCCESS", recordCount: 0, completedAt: new Date() },
    })
    console.log(`[sync] Nothing to sync — job ${job.id}`)
    return
  }

  if (MAIN_SERVER_URL) {
    const payload = unsynced.map((log) => ({
      id: log.id,
      machine:    log.machine.label,
      salesOrder: log.so.label,
      sku:        log.sku.label,
      unit:       log.sku.unit,
      operator:   log.operator.name,
      shift:      log.shift.name,
      quantity:   log.quantity,
      rejections: JSON.parse(log.rejections ?? "{}"),
      notes:      log.notes,
      createdAt:  log.createdAt.toISOString(),
    }))

    const res = await fetch(`${MAIN_SERVER_URL}/api/shopfloor/ingest/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: payload }),
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Main server responded ${res.status}: ${text}`)
    }
  } else {
    console.warn("[sync] MAIN_SERVER_URL not set — marking records synced locally only")
  }

  await prisma.productionLog.updateMany({
    where: { id: { in: unsynced.map((l) => l.id) } },
    data: { synced: true },
  })

  await prisma.syncLog.update({
    where: { id: syncLogId },
    data: { status: "SUCCESS", recordCount: unsynced.length, completedAt: new Date() },
  })

  console.log(`[sync] Synced ${unsynced.length} records — job ${job.id}`)
}

// ---------------------------------------------------------------------------
// Masters sync job  (pull machines/operators/shifts/SOs from remote API)
// ---------------------------------------------------------------------------
async function processMastersJob(job: Job) {
  const { syncLogId } = job.data as { syncLogId: number }

  await prisma.syncLog.update({
    where: { id: syncLogId },
    data: { status: "RUNNING" },
  })

  const result = await runMasterSync()
  const total = result.machines + result.operators + result.shifts + result.salesOrders

  await prisma.syncLog.update({
    where: { id: syncLogId },
    data: { status: "SUCCESS", recordCount: total, completedAt: new Date() },
  })

  console.log(
    `[masters] Sync complete — machines:${result.machines} operators:${result.operators} ` +
    `shifts:${result.shifts} salesOrders:${result.salesOrders}`
  )
}

// ---------------------------------------------------------------------------
// Workers
// ---------------------------------------------------------------------------
const syncWorker = new Worker("sync", processSyncJob, { connection, concurrency: 1 })
const mastersWorker = new Worker("masters", processMastersJob, { connection, concurrency: 1 })

syncWorker.on("completed", (job) => console.log(`[sync] Job ${job.id} completed`))
syncWorker.on("failed", async (job, err) => {
  console.error(`[sync] Job ${job?.id} failed:`, err.message)
  if (job?.data?.syncLogId) {
    await prisma.syncLog
      .update({
        where: { id: job.data.syncLogId },
        data: { status: "FAILED", errorMsg: err.message, completedAt: new Date() },
      })
      .catch(() => {})
  }
})

mastersWorker.on("completed", (job) => console.log(`[masters] Job ${job.id} completed`))
mastersWorker.on("failed", async (job, err) => {
  console.error(`[masters] Job ${job?.id} failed:`, err.message)
  if (job?.data?.syncLogId) {
    await prisma.syncLog
      .update({
        where: { id: job.data.syncLogId },
        data: { status: "FAILED", errorMsg: err.message, completedAt: new Date() },
      })
      .catch(() => {})
  }
})

// ---------------------------------------------------------------------------
// Schedule recurring jobs
// ---------------------------------------------------------------------------
async function scheduleRecurringJobs() {
  const syncQueue = new Queue("sync", { connection })
  const mastersQueue = new Queue("masters", { connection })

  // Production push — recurring
  const syncLog = await prisma.syncLog.create({ data: { type: "PRODUCTION_PUSH", status: "PENDING" } })
  await syncQueue.add(
    "sync-to-main",
    { syncLogId: syncLog.id, mainServerUrl: MAIN_SERVER_URL },
    {
      repeat: { pattern: SYNC_CRON },
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    }
  )
  console.log(`[sync] Production push scheduled: ${SYNC_CRON}`)

  // Masters sync — recurring + immediate first run
  const mastersLog = await prisma.syncLog.create({ data: { type: "MASTERS", status: "PENDING" } })
  await mastersQueue.add(
    "masters-sync",
    { syncLogId: mastersLog.id },
    {
      repeat: { pattern: MASTERS_SYNC_CRON },
      attempts: 3,
      backoff: { type: "exponential", delay: 10000 },
    }
  )
  console.log(`[masters] Masters sync scheduled: ${MASTERS_SYNC_CRON}`)

  // Kick off an immediate masters sync on startup
  const immediateLog = await prisma.syncLog.create({ data: { type: "MASTERS", status: "PENDING" } })
  await mastersQueue.add("masters-sync-startup", { syncLogId: immediateLog.id }, { attempts: 3 })
  console.log("[masters] Startup sync queued")
}

scheduleRecurringJobs().catch(console.error)
console.log("[worker] BullMQ workers started (sync + masters)")
