import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET() {
  try {
    const operators = await prisma.operator.findMany({ orderBy: { name: "asc" } })
    return NextResponse.json({ success: true, data: operators })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
