import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getSyncQueue, SYNC_JOB_NAME } from "@/lib/queue"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Number(searchParams.get("limit") ?? "20")

    const logs = await prisma.syncLog.findMany({
      orderBy: { startedAt: "desc" },
      take: Math.min(limit, 100),
    })

    const unsyncedCount = await prisma.productionLog.count({ where: { synced: false } })

    return NextResponse.json({ success: true, data: logs, unsyncedCount })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const force = body?.force === true

    if (!process.env.MAIN_SERVER_URL && !force) {
      return NextResponse.json(
        { success: false, error: "MAIN_SERVER_URL not configured. Pass {force:true} to queue anyway." },
        { status: 400 }
      )
    }

    const syncLog = await prisma.syncLog.create({ data: { status: "PENDING" } })

    const queue = getSyncQueue()
    const job = await queue.add(
      SYNC_JOB_NAME,
      { syncLogId: syncLog.id, mainServerUrl: process.env.MAIN_SERVER_URL },
      { attempts: 3, backoff: { type: "exponential", delay: 5000 } }
    )

    await prisma.syncLog.update({
      where: { id: syncLog.id },
      data: { jobId: job.id?.toString() ?? null },
    })

    return NextResponse.json({ success: true, data: { syncLogId: syncLog.id, jobId: job.id } }, { status: 202 })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
