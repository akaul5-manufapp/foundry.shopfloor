import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET() {
  try {
    const shifts = await prisma.shift.findMany({ orderBy: { name: "asc" } })
    return NextResponse.json({ success: true, data: shifts })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
