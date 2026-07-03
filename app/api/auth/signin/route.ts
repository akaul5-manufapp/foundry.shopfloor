import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"

// The browser performs sign-in directly against manuf.app (same as foundry.react).
// This route only receives the already-obtained tokens and persists them in SQLite
// so the sync worker (a separate Node.js process that can't use localStorage) can use them.
export async function POST(req: NextRequest) {
  const { access_token, refresh_token } = (await req.json()) as {
    access_token: string
    refresh_token: string
  }

  if (!access_token || !refresh_token) {
    return NextResponse.json({ success: false, error: "access_token and refresh_token are required" }, { status: 400 })
  }

  await Promise.all([
    prisma.config.upsert({
      where: { key: "api_access_token" },
      update: { value: access_token },
      create: { key: "api_access_token", value: access_token },
    }),
    prisma.config.upsert({
      where: { key: "api_refresh_token" },
      update: { value: refresh_token },
      create: { key: "api_refresh_token", value: refresh_token },
    }),
  ])

  return NextResponse.json({ success: true })
}
