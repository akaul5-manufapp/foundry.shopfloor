export interface WcConfig {
  sectionOrder: string[]
  sections: {
    header: {
      visible: boolean
      fields: { machine: boolean; shift: boolean; order: boolean; operator: boolean }
    }
    summary: {
      visible: boolean
      cards: string[]
    }
    production: {
      visible: boolean
      showRejectionReason: boolean
      rejectionReasons: string[]
    }
    shopfloorInventory: {
      visible: boolean
      columns: Record<string, { visible: boolean; title: string; width: number }>
    }
    productionLogs: {
      visible: boolean
      pageSize: number
      columns: Record<string, { visible: boolean; title: string; width: number }>
    }
  }
}

export interface Machine {
  id: number
  label: string
  description?: string | null
}

export interface Sku {
  id: number
  label: string
  unit: string
}

export interface OrderItem {
  id: number
  soId: number
  sku: Sku
  quantity: number
}

export interface SalesOrder {
  id: number
  label: string
  customer: string
  status: string
  items: OrderItem[]
}

export interface Shift {
  id: number
  name: string
  startTime: string
  endTime: string
}

export interface Operator {
  id: number
  name: string
  employeeId?: string | null
}

export interface ProductionLog {
  id: number
  machineId: number
  soId: number
  skuId: number
  shiftId: number
  operatorId: number
  quantity: number
  rejections: string
  notes?: string | null
  synced: boolean
  createdAt: string
  operator?: { name: string }
  shift?: { name: string }
  sku?: { label: string; unit: string }
}

export interface ShopfloorInventoryRow {
  id: number
  machineId: number
  soId: number
  skuId: number
  issuedQuantity: number
  consumedQuantity: number
  rejectedQuantity: number
  availableQuantity: number
  issuedAt: string
  updatedAt: string
  sku: Sku
}

export interface InventorySnapshotRow {
  id: number
  skuId: number
  location: string
  physicalCount: number
  unit: string
  notes?: string | null
  takenById: number
  snapshotAt: string
  sku: Sku
  takenBy: { name: string }
}

export interface Summary {
  target: number
  produced: number
  rejected: number
  remaining: number
  unit: string
}

export interface SyncLog {
  id: number
  status: string
  jobId?: string | null
  recordCount: number
  errorMsg?: string | null
  startedAt: string
  completedAt?: string | null
}

export interface SelectionState {
  machineId: string
  soId: string
  skuId: string
  operatorId: string
  shiftId: string
}
