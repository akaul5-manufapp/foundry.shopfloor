"use client"

import type { Summary, WcConfig } from "@/types"

interface Props {
  config: WcConfig["sections"]["summary"]
  summary: Summary | null
  loading: boolean
}

const CARD_META: Record<string, { label: string; color: string; textColor: string }> = {
  target:    { label: "Target",    color: "bg-blue-50  border-blue-200",  textColor: "text-blue-700"  },
  produced:  { label: "Produced",  color: "bg-green-50 border-green-200", textColor: "text-green-700" },
  rejected:  { label: "Rejected",  color: "bg-red-50   border-red-200",   textColor: "text-red-700"   },
  remaining: { label: "Remaining", color: "bg-amber-50  border-amber-200", textColor: "text-amber-700" },
}

export default function SummaryCards({ config, summary, loading }: Props) {
  if (!config.visible) return null

  const cards = config.cards.filter((k) => CARD_META[k])

  return (
    <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0,1fr))` }}>
      {cards.map((key) => {
        const meta = CARD_META[key]
        const value = summary ? (summary as unknown as Record<string, number | string>)[key] : null
        return (
          <div key={key} className={`rounded-xl border ${meta.color} px-5 py-4`}>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{meta.label}</p>
            {loading ? (
              <div className="h-7 w-16 bg-gray-200 rounded animate-pulse" />
            ) : (
              <p className={`text-2xl font-bold ${meta.textColor}`}>
                {value ?? "—"}
                {summary?.unit && typeof value === "number" ? (
                  <span className="text-sm font-normal ml-1 text-gray-500">{summary.unit}</span>
                ) : null}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
