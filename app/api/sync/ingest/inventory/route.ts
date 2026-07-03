import { NextRequest, NextResponse } from "next/server"
import { ingestBundles } from "@/lib/ingest"
import type { RemoteBundle } from "@/lib/ingest"

interface BundleBatch {
  skuExternalId: number
  warehouseId: number
  bundles: RemoteBundle[]
}

export async function POST(req: NextRequest) {
  try {
    const { batches = [] } = (await req.json()) as { batches: BundleBatch[] }

    let total = 0
    for (const batch of batches) {
      total += await ingestBundles(batch.bundles, batch.skuExternalId, batch.warehouseId)
    }

    return NextResponse.json({ success: true, data: { count: total } })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
