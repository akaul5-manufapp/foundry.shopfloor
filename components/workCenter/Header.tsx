"use client"

import type { WcConfig } from "@/types"

interface Props {
  config: WcConfig["sections"]["header"]
  machine: string
  shift: string
  order: string
  operator: string
  onChangeContext: () => void
}

export default function Header({ config, machine, shift, order, operator, onChangeContext }: Props) {
  if (!config.visible) return null

  const chips = [
    config.fields.machine && { label: "Machine", value: machine },
    config.fields.order && { label: "Order", value: order },
    config.fields.shift && { label: "Shift", value: shift },
    config.fields.operator && { label: "Operator", value: operator },
  ].filter(Boolean) as { label: string; value: string }[]

  return (
    <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-5 py-3 shadow-sm">
      <div className="flex flex-wrap gap-4">
        {chips.map((c) => (
          <div key={c.label} className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">{c.label}</span>
            <span className="text-sm font-semibold text-gray-800">{c.value || "—"}</span>
          </div>
        ))}
      </div>
      <button
        onClick={onChangeContext}
        className="text-xs text-blue-600 hover:text-blue-800 font-medium ml-4 shrink-0"
      >
        Change
      </button>
    </div>
  )
}
