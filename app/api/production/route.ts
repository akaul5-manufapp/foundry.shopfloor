import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const machineId = Number(searchParams.get("machineId"))
    const soId = Number(searchParams.get("soId"))
    const skuId = Number(searchParams.get("skuId"))
    const page = Math.max(1, Number(searchParams.get("page") ?? "1"))
    const pageSize = Number(searchParams.get("pageSize") ?? "10")

    if (!machineId || !soId || !skuId) {
      return NextResponse.json({ success: false, error: "machineId, soId, skuId required" }, { status: 400 })
    }

    const [logs, total] = await Promise.all([
      prisma.productionLog.findMany({
        where: { machineId, soId, skuId },
        include: {
          operator: { select: { name: true } },
          shift: { select: { name: true } },
          sku: { select: { label: true, unit: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.productionLog.count({ where: { machineId, soId, skuId } }),
    ])

    return NextResponse.json({ success: true, data: logs, total, page, pageSize })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { machineId, soId, skuId, shiftId, operatorId, quantity, rejections, notes } = body

    if (!machineId || !soId || !skuId || !shiftId || !operatorId || quantity == null) {
      return NextResponse.json({ success: false, error: "Missing required fields" }, { status: 400 })
    }

    const log = await prisma.productionLog.create({
      data: {
        machineId: Number(machineId),
        soId: Number(soId),
        skuId: Number(skuId),
        shiftId: Number(shiftId),
        operatorId: Number(operatorId),
        quantity: Number(quantity),
        rejections: typeof rejections === "string" ? rejections : JSON.stringify(rejections ?? {}),
        notes: notes ?? null,
      },
    })

    // Update shopfloor inventory consumed quantity to match total produced good qty
    const totalRejected = Object.values(
      typeof rejections === "string" ? JSON.parse(rejections) : (rejections ?? {})
    ).reduce((s: number, v) => s + Number(v), 0)

    await prisma.shopfloorInventory.updateMany({
      where: { machineId: Number(machineId), soId: Number(soId), skuId: Number(skuId) },
      data: {
        consumedQuantity: { increment: Number(quantity) - totalRejected },
        rejectedQuantity: { increment: totalRejected },
      },
    })

    return NextResponse.json({ success: true, data: log }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
