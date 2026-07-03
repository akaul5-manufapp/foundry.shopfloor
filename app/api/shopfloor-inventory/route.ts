import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const machineId = Number(searchParams.get("machineId"))
    const soId = Number(searchParams.get("soId"))

    if (!machineId || !soId) {
      return NextResponse.json({ success: false, error: "machineId, soId required" }, { status: 400 })
    }

    const rows = await prisma.shopfloorInventory.findMany({
      where: { machineId, soId },
      include: { sku: { select: { id: true, label: true, unit: true } } },
      orderBy: { issuedAt: "desc" },
    })

    const data = rows.map((r) => ({
      ...r,
      availableQuantity: r.issuedQuantity - r.consumedQuantity - r.rejectedQuantity,
    }))

    return NextResponse.json({ success: true, data })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { machineId, soId, skuId, issuedQuantity } = body

    if (!machineId || !soId || !skuId || !issuedQuantity) {
      return NextResponse.json({ success: false, error: "machineId, soId, skuId, issuedQuantity required" }, { status: 400 })
    }

    // Upsert: add to issued quantity if record already exists
    const existing = await prisma.shopfloorInventory.findFirst({
      where: { machineId: Number(machineId), soId: Number(soId), skuId: Number(skuId) },
    })

    const row = existing
      ? await prisma.shopfloorInventory.update({
          where: { id: existing.id },
          data: { issuedQuantity: { increment: Number(issuedQuantity) } },
          include: { sku: { select: { id: true, label: true, unit: true } } },
        })
      : await prisma.shopfloorInventory.create({
          data: {
            machineId: Number(machineId),
            soId: Number(soId),
            skuId: Number(skuId),
            issuedQuantity: Number(issuedQuantity),
          },
          include: { sku: { select: { id: true, label: true, unit: true } } },
        })

    return NextResponse.json({
      success: true,
      data: { ...row, availableQuantity: row.issuedQuantity - row.consumedQuantity - row.rejectedQuantity },
    }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
