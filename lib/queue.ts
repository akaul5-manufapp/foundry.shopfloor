import { Queue } from "bullmq"

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379"

// Parse host/port from URL for BullMQ connection options
function redisOpts() {
  try {
    const u = new URL(REDIS_URL)
    return { host: u.hostname, port: Number(u.port) || 6379 }
  } catch {
    return { host: "localhost", port: 6379 }
  }
}

let _syncQueue: Queue | null = null
let _mastersQueue: Queue | null = null

export function getSyncQueue(): Queue {
  if (!_syncQueue) {
    _syncQueue = new Queue("sync", { connection: redisOpts() })
  }
  return _syncQueue
}

export function getMastersQueue(): Queue {
  if (!_mastersQueue) {
    _mastersQueue = new Queue("masters", { connection: redisOpts() })
  }
  return _mastersQueue
}

export const SYNC_JOB_NAME = "sync-to-main"
export const MASTERS_JOB_NAME = "masters-sync"
