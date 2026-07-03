import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

export async function POST() {
  await prisma.config
    .deleteMany({ where: { key: { in: ["api_access_token", "api_refresh_token"] } } })
    .catch(() => {})

  return NextResponse.json({ success: true })
}
