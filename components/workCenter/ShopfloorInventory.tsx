"use client"

import { useState } from "react"
import type { ShopfloorInventoryRow, WcConfig, Sku } from "@/types"

interface Props {
  config: WcConfig["sections"]["shopfloorInventory"]
  rows: ShopfloorInventoryRow[]
  loading: boolean
  machineId: string
  soId: string
  skuOptions: Sku[]
  onIssue: () => void
}

export default function ShopfloorInventory({ config, rows, loading, machineId, soId, skuOptions, onIssue }: Props) {
  const [issueSkuId, setIssueSkuId] = useState("")
  const [issueQty, setIssueQty] = useState("")
  const [issueLoading, setIssueLoading] = useState(false)
  const [error, setError] = useState("")

  if (!config.visible) return null

  const cols = config.columns
  const visibleCols = Object.entries(cols).filter(([, c]) => c.visible)

  async function handleIssue(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (!issueSkuId || !issueQty) return
    setIssueLoading(true)
    try {
      const res = await fetch("/api/shopfloor-inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ machineId, soId, skuId: issueSkuId, issuedQuantity: Number(issueQty) }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.error)
      setIssueSkuId("")
      setIssueQty("")
      onIssue()
    } catch (e) {
      setError(String(e))
    } finally {
      setIssueLoading(false)
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">Shopfloor Inventory</h3>
        <span className="text-xs text-gray-400">Issued → Consumed → Available</span>
      </div>

      {/* Issue form */}
      <form onSubmit={handleIssue} className="flex gap-3 flex-wrap items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Issue Item</label>
          <select
            value={issueSkuId}
            onChange={(e) => setIssueSkuId(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">— Select item —</option>
            {skuOptions.map((s) => (
              <option key={s.id} value={String(s.id)}>{s.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Quantity</label>
          <input
            type="number"
            min="0.001"
            step="0.001"
            value={issueQty}
            onChange={(e) => setIssueQty(e.target.value)}
            placeholder="0"
            className="w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={issueLoading || !issueSkuId || !issueQty}
          className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 disabled:opacity-50"
        >
          {issueLoading ? "Issuing…" : "Issue"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              {visibleCols.map(([key, col]) => (
                <th key={key} className="text-left px-3 py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">
                  {col.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={visibleCols.length} className="px-3 py-6 text-center text-gray-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={visibleCols.length} className="px-3 py-6 text-center text-gray-400">No material issued yet</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                  {visibleCols.map(([key]) => (
                    <td key={key} className="px-3 py-2 text-gray-700">
                      {key === "sku"      ? row.sku.label :
                       key === "issued"   ? `${row.issuedQuantity} ${row.sku.unit}` :
                       key === "consumed" ? `${row.consumedQuantity} ${row.sku.unit}` :
                       key === "rejected" ? `${row.rejectedQuantity} ${row.sku.unit}` :
                       key === "available"? (
                         <span className={row.availableQuantity <= 0 ? "text-red-600 font-medium" : "text-green-700 font-medium"}>
                           {row.availableQuantity} {row.sku.unit}
                         </span>
                       ) :
                       key === "issuedAt" ? new Date(row.issuedAt).toLocaleString() :
                       null}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
