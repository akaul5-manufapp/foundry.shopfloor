import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET() {
  try {
    const skus = await prisma.sku.findMany({ orderBy: { label: "asc" } })
    return NextResponse.json({ success: true, data: skus })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
