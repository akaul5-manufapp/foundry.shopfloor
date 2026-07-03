import { NextRequest, NextResponse } from "next/server"
import { ingestSalesOrders } from "@/lib/ingest"
import type { RemoteSo } from "@/lib/ingest"

export async function POST(req: NextRequest) {
  try {
    const { salesOrders = [] } = (await req.json()) as { salesOrders: RemoteSo[] }
    const count = await ingestSalesOrders(salesOrders)
    return NextResponse.json({ success: true, data: { salesOrders: count } })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
