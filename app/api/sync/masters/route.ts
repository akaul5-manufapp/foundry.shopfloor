import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getMastersQueue, MASTERS_JOB_NAME } from "@/lib/queue"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Math.min(Number(searchParams.get("limit") ?? "20"), 100)

    const logs = await prisma.syncLog.findMany({
      where: { type: "MASTERS" },
      orderBy: { startedAt: "desc" },
      take: limit,
    })

    return NextResponse.json({ success: true, data: logs })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}

export async function POST(_req: NextRequest) {
  try {
    if (!process.env.API_TOKEN) {
      return NextResponse.json(
        { success: false, error: "API_TOKEN is not configured" },
        { status: 400 }
      )
    }

    const syncLog = await prisma.syncLog.create({ data: { type: "MASTERS", status: "PENDING" } })

    const queue = getMastersQueue()
    const job = await queue.add(
      MASTERS_JOB_NAME,
      { syncLogId: syncLog.id },
      { attempts: 3, backoff: { type: "exponential", delay: 10000 } }
    )

    await prisma.syncLog.update({
      where: { id: syncLog.id },
      data: { jobId: job.id?.toString() ?? null },
    })

    return NextResponse.json(
      { success: true, data: { syncLogId: syncLog.id, jobId: job.id } },
      { status: 202 }
    )
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
