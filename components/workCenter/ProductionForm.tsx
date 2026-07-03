"use client"

import { useState } from "react"
import type { WcConfig } from "@/types"

interface Props {
  config: WcConfig["sections"]["production"]
  machineId: string
  soId: string
  skuId: string
  shiftId: string
  operatorId: string
  onSubmit: () => void
}

export default function ProductionForm({ config, machineId, soId, skuId, shiftId, operatorId, onSubmit }: Props) {
  const [quantity, setQuantity] = useState("")
  const [rejQty, setRejQty] = useState("")
  const [rejReason, setRejReason] = useState("")
  const [notes, setNotes] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  if (!config.visible) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setSuccess("")

    const qty = Number(quantity)
    if (!qty || qty <= 0) { setError("Enter a valid quantity"); return }

    const rejections: Record<string, number> = {}
    const rq = Number(rejQty)
    if (config.showRejectionReason && rejReason && rq > 0) {
      rejections[rejReason] = rq
    }

    setLoading(true)
    try {
      const res = await fetch("/api/production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ machineId, soId, skuId, shiftId, operatorId, quantity: qty, rejections, notes }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.error)

      setSuccess("Entry saved")
      setQuantity("")
      setRejQty("")
      setRejReason("")
      setNotes("")
      onSubmit()
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">Record Production</h3>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex gap-4 flex-wrap">
          <div className="flex-1 min-w-[140px]">
            <label className="block text-xs text-gray-500 mb-1">Quantity Produced</label>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="0"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {config.showRejectionReason && (
            <>
              <div className="flex-1 min-w-[140px]">
                <label className="block text-xs text-gray-500 mb-1">Rejection Reason</label>
                <select
                  value={rejReason}
                  onChange={(e) => setRejReason(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">— None —</option>
                  {config.rejectionReasons.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div className="w-28">
                <label className="block text-xs text-gray-500 mb-1">Rejected Qty</label>
                <input
                  type="number"
                  min="0"
                  value={rejQty}
                  onChange={(e) => setRejQty(e.target.value)}
                  placeholder="0"
                  disabled={!rejReason}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                />
              </div>
            </>
          )}

          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs text-gray-500 mb-1">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Remarks…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Saving…" : "Submit Entry"}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {success && <p className="text-sm text-green-600">{success}</p>}
        </div>
      </form>
    </div>
  )
}
