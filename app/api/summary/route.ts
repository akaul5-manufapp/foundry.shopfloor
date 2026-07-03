import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const machineId = Number(searchParams.get("machineId"))
    const soId = Number(searchParams.get("soId"))
    const skuId = Number(searchParams.get("skuId"))

    if (!machineId || !soId || !skuId) {
      return NextResponse.json({ success: false, error: "machineId, soId, skuId required" }, { status: 400 })
    }

    const [orderItem, logs, sku] = await Promise.all([
      prisma.orderItem.findFirst({ where: { soId, skuId } }),
      prisma.productionLog.findMany({ where: { machineId, soId, skuId }, select: { quantity: true, rejections: true } }),
      prisma.sku.findUnique({ where: { id: skuId }, select: { unit: true } }),
    ])

    const target = orderItem?.quantity ?? 0
    let produced = 0
    let rejected = 0

    for (const log of logs) {
      produced += log.quantity
      const rej = JSON.parse(log.rejections ?? "{}")
      rejected += Object.values(rej).reduce((s: number, v) => s + Number(v), 0)
    }

    return NextResponse.json({
      success: true,
      data: {
        target,
        produced,
        rejected,
        remaining: Math.max(0, target - produced + rejected),
        unit: sku?.unit ?? "pcs",
      },
    })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
