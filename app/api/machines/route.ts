import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function GET() {
  try {
    const machines = await prisma.machine.findMany({
      where: { isCluster: false, status: 1 },
      orderBy: { label: "asc" },
    })
    return NextResponse.json({ success: true, data: machines })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
