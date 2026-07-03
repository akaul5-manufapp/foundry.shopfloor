"use client"

import type { ProductionLog, WcConfig } from "@/types"

interface Props {
  config: WcConfig["sections"]["productionLogs"]
  logs: ProductionLog[]
  total: number
  page: number
  loading: boolean
  onPageChange: (p: number) => void
}

export default function ProductionLogs({ config, logs, total, page, loading, onPageChange }: Props) {
  if (!config.visible) return null

  const cols = config.columns
  const visibleCols = Object.entries(cols).filter(([, c]) => c.visible)
  const pageSize = config.pageSize
  const totalPages = Math.ceil(total / pageSize)

  function parseRejections(raw: string) {
    try {
      const obj: Record<string, number> = JSON.parse(raw ?? "{}")
      const entries = Object.entries(obj).filter(([, v]) => Number(v) > 0)
      if (!entries.length) return { total: 0, reasons: "—" }
      return {
        total: entries.reduce((s, [, v]) => s + Number(v), 0),
        reasons: entries.map(([k, v]) => `${k}: ${v}`).join(", "),
      }
    } catch {
      return { total: 0, reasons: "—" }
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">Production Logs</h3>
        <span className="text-xs text-gray-400">{total} entries</span>
      </div>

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
            ) : logs.length === 0 ? (
              <tr><td colSpan={visibleCols.length} className="px-3 py-6 text-center text-gray-400">No entries yet</td></tr>
            ) : (
              logs.map((log) => {
                const rej = parseRejections(log.rejections)
                return (
                  <tr key={log.id} className="border-b border-gray-100 hover:bg-gray-50">
                    {visibleCols.map(([key]) => (
                      <td key={key} className="px-3 py-2 text-gray-700">
                        {key === "time"       ? new Date(log.createdAt).toLocaleTimeString() :
                         key === "operator"   ? log.operator?.name ?? "—" :
                         key === "quantity"   ? <span className="font-medium text-green-700">{log.quantity} {log.sku?.unit}</span> :
                         key === "rejected"   ? <span className={rej.total > 0 ? "text-red-600 font-medium" : "text-gray-400"}>{rej.total}</span> :
                         key === "rejReasons" ? <span className="text-xs text-gray-500">{rej.reasons}</span> :
                         key === "shift"      ? log.shift?.name ?? "—" :
                         key === "notes"      ? <span className="text-xs text-gray-500">{log.notes ?? "—"}</span> :
                         null}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            disabled={page === 1}
            onClick={() => onPageChange(page - 1)}
            className="px-3 py-1 text-xs rounded border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
          >
            ← Prev
          </button>
          <span className="text-xs text-gray-500">{page} / {totalPages}</span>
          <button
            disabled={page === totalPages}
            onClick={() => onPageChange(page + 1)}
            className="px-3 py-1 text-xs rounded border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  )
}
