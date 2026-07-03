import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status") ?? "RUNNING"

    const orders = await prisma.salesOrder.findMany({
      where: status === "ALL" ? undefined : { status },
      include: {
        items: { include: { sku: true } },
      },
      orderBy: { label: "asc" },
    })
    return NextResponse.json({ success: true, data: orders })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
