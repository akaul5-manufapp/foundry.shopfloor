import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const skuId = searchParams.get("skuId") ? Number(searchParams.get("skuId")) : undefined

    const snapshots = await prisma.inventorySnapshot.findMany({
      where: skuId ? { skuId } : undefined,
      include: {
        sku: { select: { id: true, label: true, unit: true } },
        takenBy: { select: { name: true } },
      },
      orderBy: { snapshotAt: "desc" },
      take: 100,
    })

    return NextResponse.json({ success: true, data: snapshots })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { skuId, location, physicalCount, unit, notes, takenById } = body

    if (!skuId || !location || physicalCount == null || !takenById) {
      return NextResponse.json(
        { success: false, error: "skuId, location, physicalCount, takenById required" },
        { status: 400 }
      )
    }

    const snapshot = await prisma.inventorySnapshot.create({
      data: {
        skuId: Number(skuId),
        location: String(location),
        physicalCount: Number(physicalCount),
        unit: unit ?? "pcs",
        notes: notes ?? null,
        takenById: Number(takenById),
      },
      include: {
        sku: { select: { id: true, label: true, unit: true } },
        takenBy: { select: { name: true } },
      },
    })

    return NextResponse.json({ success: true, data: snapshot }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
