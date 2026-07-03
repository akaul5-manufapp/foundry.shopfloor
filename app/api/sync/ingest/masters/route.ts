import { NextRequest, NextResponse } from "next/server"
import { ingestMachines, ingestOperators, ingestShifts } from "@/lib/ingest"
import type { RemoteMachine, RemoteEmployee, RemoteShift } from "@/lib/ingest"

export async function POST(req: NextRequest) {
  try {
    const { machines = [], operators = [], shifts = [] } = (await req.json()) as {
      machines: RemoteMachine[]
      operators: RemoteEmployee[]
      shifts: RemoteShift[]
    }

    const [m, o, s] = await Promise.all([
      ingestMachines(machines),
      ingestOperators(operators),
      ingestShifts(shifts),
    ])

    return NextResponse.json({ success: true, data: { machines: m, operators: o, shifts: s } })
  } catch (e) {
    return NextResponse.json({ success: false, error: String(e) }, { status: 500 })
  }
}
