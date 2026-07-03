"use client"

import { useState, useEffect } from "react"
import type { Machine, SalesOrder, Shift, Operator, SelectionState } from "@/types"

interface Props {
  open: boolean
  initial: SelectionState
  onApply: (s: SelectionState) => void
}

export default function SelectionModal({ open, initial, onApply }: Props) {
  const [machines, setMachines] = useState<Machine[]>([])
  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [operators, setOperators] = useState<Operator[]>([])
  const [sel, setSel] = useState<SelectionState>(initial)

  useEffect(() => {
    if (!open) return
    Promise.all([
      fetch("/api/machines").then((r) => r.json()),
      fetch("/api/orders").then((r) => r.json()),
      fetch("/api/shifts").then((r) => r.json()),
      fetch("/api/operators").then((r) => r.json()),
    ]).then(([m, o, s, op]) => {
      setMachines(m.data ?? [])
      setOrders(o.data ?? [])
      setShifts(s.data ?? [])
      setOperators(op.data ?? [])
    })
  }, [open])

  // Reset sku when SO changes
  useEffect(() => { setSel((p) => ({ ...p, skuId: "" })) }, [sel.soId])

  if (!open) return null

  const selectedOrder = orders.find((o) => String(o.id) === sel.soId)
  const skuOptions = selectedOrder?.items ?? []

  const canApply = sel.machineId && sel.soId && sel.skuId && sel.operatorId && sel.shiftId

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-800">Select Context</h2>

        <div className="space-y-3">
          <Field label="Machine">
            <Select
              value={sel.machineId}
              onChange={(v) => setSel((p) => ({ ...p, machineId: v }))}
              placeholder="— Select machine —"
              options={machines.map((m) => ({ value: String(m.id), label: m.label }))}
            />
          </Field>

          <Field label="Sales Order">
            <Select
              value={sel.soId}
              onChange={(v) => setSel((p) => ({ ...p, soId: v }))}
              placeholder="— Select order —"
              options={orders.map((o) => ({ value: String(o.id), label: `${o.label} — ${o.customer}` }))}
            />
          </Field>

          <Field label="Item (SKU)">
            <Select
              value={sel.skuId}
              onChange={(v) => setSel((p) => ({ ...p, skuId: v }))}
              placeholder={sel.soId ? "— Select item —" : "Select an order first"}
              disabled={!sel.soId}
              options={skuOptions.map((i) => ({
                value: String(i.sku.id),
                label: `${i.sku.label} (${i.quantity} ${i.sku.unit})`,
              }))}
            />
          </Field>

          <Field label="Operator">
            <Select
              value={sel.operatorId}
              onChange={(v) => setSel((p) => ({ ...p, operatorId: v }))}
              placeholder="— Select operator —"
              options={operators.map((o) => ({ value: String(o.id), label: o.name }))}
            />
          </Field>

          <Field label="Shift">
            <Select
              value={sel.shiftId}
              onChange={(v) => setSel((p) => ({ ...p, shiftId: v }))}
              placeholder="— Select shift —"
              options={shifts.map((s) => ({ value: String(s.id), label: `${s.name} (${s.startTime}–${s.endTime})` }))}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={() => setSel({ machineId: "", soId: "", skuId: "", operatorId: "", shiftId: "" })}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            Clear
          </button>
          <button
            disabled={!canApply}
            onClick={() => onApply(sel)}
            className="px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-40 hover:bg-blue-700"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <label className="w-28 text-sm text-gray-600 shrink-0">{label}</label>
      <div className="flex-1">{children}</div>
    </div>
  )
}

function Select({
  value,
  onChange,
  placeholder,
  options,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  options: { value: string; label: string }[]
  disabled?: boolean
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-400"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
