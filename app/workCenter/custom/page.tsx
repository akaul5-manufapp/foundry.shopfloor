"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import SelectionModal from "@/components/workCenter/SelectionModal"
import Header from "@/components/workCenter/Header"
import SummaryCards from "@/components/workCenter/SummaryCards"
import ProductionForm from "@/components/workCenter/ProductionForm"
import ShopfloorInventory from "@/components/workCenter/ShopfloorInventory"
import ProductionLogs from "@/components/workCenter/ProductionLogs"
import type {
  SelectionState, Summary, ShopfloorInventoryRow, ProductionLog,
  SalesOrder, Machine, Shift, Operator, Sku, WcConfig,
} from "@/types"
import wcConfigData from "@/config/wc-config.json"

const wcConfig = wcConfigData as WcConfig

const EMPTY_SEL: SelectionState = { machineId: "", soId: "", skuId: "", operatorId: "", shiftId: "" }

export default function CustomWorkCenterPage() {
  const router = useRouter()
  const params = useSearchParams()

  const selFromUrl: SelectionState = {
    machineId: params.get("machineId") ?? "",
    soId: params.get("soId") ?? "",
    skuId: params.get("skuId") ?? "",
    operatorId: params.get("operatorId") ?? "",
    shiftId: params.get("shiftId") ?? "",
  }
  const hasFullSelection = Object.values(selFromUrl).every(Boolean)

  const [showModal, setShowModal] = useState(!hasFullSelection)
  const [sel, setSel] = useState<SelectionState>(selFromUrl)

  // Resolved labels for header display
  const [machineLabel, setMachineLabel] = useState("")
  const [soLabel, setSoLabel] = useState("")
  const [shiftLabel, setShiftLabel] = useState("")
  const [operatorLabel, setOperatorLabel] = useState("")
  const [skuOptions, setSkuOptions] = useState<Sku[]>([])

  // Data
  const [summary, setSummary] = useState<Summary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [sfInventory, setSfInventory] = useState<ShopfloorInventoryRow[]>([])
  const [sfLoading, setSfLoading] = useState(false)
  const [logs, setLogs] = useState<ProductionLog[]>([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPage, setLogsPage] = useState(1)
  const [logsLoading, setLogsLoading] = useState(false)

  // Resolve labels whenever selection changes
  useEffect(() => {
    if (!hasFullSelection) return
    Promise.all([
      fetch("/api/machines").then((r) => r.json()),
      fetch("/api/orders").then((r) => r.json()),
      fetch("/api/shifts").then((r) => r.json()),
      fetch("/api/operators").then((r) => r.json()),
    ]).then(([m, o, s, op]) => {
      const machine: Machine = (m.data ?? []).find((x: Machine) => String(x.id) === sel.machineId)
      const order: SalesOrder = (o.data ?? []).find((x: SalesOrder) => String(x.id) === sel.soId)
      const shift: Shift = (s.data ?? []).find((x: Shift) => String(x.id) === sel.shiftId)
      const operator: Operator = (op.data ?? []).find((x: Operator) => String(x.id) === sel.operatorId)

      setMachineLabel(machine?.label ?? "")
      setSoLabel(order?.label ?? "")
      setShiftLabel(shift ? `${shift.name} (${shift.startTime}–${shift.endTime})` : "")
      setOperatorLabel(operator?.name ?? "")
      setSkuOptions(order?.items?.map((i) => i.sku) ?? [])
    })
  }, [sel.machineId, sel.soId, sel.shiftId, sel.operatorId, hasFullSelection])

  const fetchSummary = useCallback(() => {
    if (!sel.machineId || !sel.soId || !sel.skuId) return
    setSummaryLoading(true)
    fetch(`/api/summary?machineId=${sel.machineId}&soId=${sel.soId}&skuId=${sel.skuId}`)
      .then((r) => r.json())
      .then((d) => { if (d.success) setSummary(d.data) })
      .finally(() => setSummaryLoading(false))
  }, [sel.machineId, sel.soId, sel.skuId])

  const fetchSfInventory = useCallback(() => {
    if (!sel.machineId || !sel.soId) return
    setSfLoading(true)
    fetch(`/api/shopfloor-inventory?machineId=${sel.machineId}&soId=${sel.soId}`)
      .then((r) => r.json())
      .then((d) => { if (d.success) setSfInventory(d.data) })
      .finally(() => setSfLoading(false))
  }, [sel.machineId, sel.soId])

  const fetchLogs = useCallback((page = 1) => {
    if (!sel.machineId || !sel.soId || !sel.skuId) return
    setLogsLoading(true)
    const ps = wcConfig.sections.productionLogs.pageSize
    fetch(`/api/production?machineId=${sel.machineId}&soId=${sel.soId}&skuId=${sel.skuId}&page=${page}&pageSize=${ps}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) { setLogs(d.data); setLogsTotal(d.total) }
      })
      .finally(() => setLogsLoading(false))
  }, [sel.machineId, sel.soId, sel.skuId])

  useEffect(() => {
    if (!hasFullSelection) return
    fetchSummary()
    fetchSfInventory()
    fetchLogs(1)
    setLogsPage(1)
  }, [sel.machineId, sel.soId, sel.skuId, hasFullSelection])

  function applySelection(s: SelectionState) {
    setSel(s)
    setShowModal(false)
    const qs = new URLSearchParams(s as unknown as Record<string, string>).toString()
    router.replace(`/workCenter/custom?${qs}`)
  }

  function handleRefresh() {
    fetchSummary()
    fetchSfInventory()
    fetchLogs(logsPage)
  }

  function handlePageChange(p: number) {
    setLogsPage(p)
    fetchLogs(p)
  }

  const sectionOrder = wcConfig.sectionOrder

  return (
    <div className="min-h-screen bg-gray-50">
      <SelectionModal open={showModal} initial={sel} onApply={applySelection} />

      {hasFullSelection && !showModal && (
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
          {sectionOrder.map((section) => {
            switch (section) {
              case "header":
                return (
                  <Header
                    key="header"
                    config={wcConfig.sections.header}
                    machine={machineLabel}
                    shift={shiftLabel}
                    order={soLabel}
                    operator={operatorLabel}
                    onChangeContext={() => setShowModal(true)}
                  />
                )
              case "summary":
                return (
                  <SummaryCards
                    key="summary"
                    config={wcConfig.sections.summary}
                    summary={summary}
                    loading={summaryLoading}
                  />
                )
              case "production":
                return (
                  <ProductionForm
                    key="production"
                    config={wcConfig.sections.production}
                    machineId={sel.machineId}
                    soId={sel.soId}
                    skuId={sel.skuId}
                    shiftId={sel.shiftId}
                    operatorId={sel.operatorId}
                    onSubmit={handleRefresh}
                  />
                )
              case "shopfloorInventory":
                return (
                  <ShopfloorInventory
                    key="shopfloorInventory"
                    config={wcConfig.sections.shopfloorInventory}
                    rows={sfInventory}
                    loading={sfLoading}
                    machineId={sel.machineId}
                    soId={sel.soId}
                    skuOptions={skuOptions}
                    onIssue={fetchSfInventory}
                  />
                )
              case "productionLogs":
                return (
                  <ProductionLogs
                    key="productionLogs"
                    config={wcConfig.sections.productionLogs}
                    logs={logs}
                    total={logsTotal}
                    page={logsPage}
                    loading={logsLoading}
                    onPageChange={handlePageChange}
                  />
                )
              default:
                return null
            }
          })}
        </div>
      )}
    </div>
  )
}
