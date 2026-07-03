import "dotenv/config"
import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

async function main() {
  console.log("Seeding…")

  // Clear existing data (safe for POC / dev DB)
  await prisma.syncLog.deleteMany()
  await prisma.inventorySnapshot.deleteMany()
  await prisma.productionLog.deleteMany()
  await prisma.shopfloorInventory.deleteMany()
  await prisma.orderItem.deleteMany()
  await prisma.salesOrder.deleteMany()
  await prisma.shift.deleteMany()
  await prisma.operator.deleteMany()
  await prisma.sku.deleteMany()
  await prisma.machine.deleteMany()

  // Machines
  const [turning, milling, grinding] = await Promise.all([
    prisma.machine.create({ data: { label: "Turning",  description: "CNC Turning Centre" } }),
    prisma.machine.create({ data: { label: "Milling",  description: "VMC Milling" } }),
    prisma.machine.create({ data: { label: "Grinding", description: "Surface Grinder" } }),
  ])

  // SKUs
  const [shaftA, flangeB, bushingC, bracketD] = await Promise.all([
    prisma.sku.create({ data: { label: "Shaft A",   unit: "pcs" } }),
    prisma.sku.create({ data: { label: "Flange B",  unit: "pcs" } }),
    prisma.sku.create({ data: { label: "Bushing C", unit: "pcs" } }),
    prisma.sku.create({ data: { label: "Bracket D", unit: "pcs" } }),
  ])

  // Sales Orders
  const [so1, so2, so3] = await Promise.all([
    prisma.salesOrder.create({ data: { label: "SO-2024-001", customer: "Bharat Forge",  status: "RUNNING" } }),
    prisma.salesOrder.create({ data: { label: "SO-2024-002", customer: "TATA Motors",   status: "RUNNING" } }),
    prisma.salesOrder.create({ data: { label: "SO-2024-003", customer: "Mahindra Auto", status: "RUNNING" } }),
  ])

  // Order items
  await prisma.orderItem.createMany({
    data: [
      { soId: so1.id, skuId: shaftA.id,   quantity: 200 },
      { soId: so1.id, skuId: flangeB.id,  quantity: 150 },
      { soId: so2.id, skuId: bushingC.id, quantity: 500 },
      { soId: so2.id, skuId: bracketD.id, quantity: 300 },
      { soId: so3.id, skuId: shaftA.id,   quantity: 100 },
      { soId: so3.id, skuId: flangeB.id,  quantity: 80  },
    ],
  })

  // Shifts
  const [morning, afternoon, night] = await Promise.all([
    prisma.shift.create({ data: { name: "Morning",   startTime: "06:00", endTime: "14:00" } }),
    prisma.shift.create({ data: { name: "Afternoon", startTime: "14:00", endTime: "22:00" } }),
    prisma.shift.create({ data: { name: "Night",     startTime: "22:00", endTime: "06:00" } }),
  ])

  // Operators
  const [op1, op2, op3, op4] = await Promise.all([
    prisma.operator.create({ data: { name: "Ramesh Kumar",  employeeId: "EMP001" } }),
    prisma.operator.create({ data: { name: "Suresh Yadav",  employeeId: "EMP002" } }),
    prisma.operator.create({ data: { name: "Priya Sharma",  employeeId: "EMP003" } }),
    prisma.operator.create({ data: { name: "Vijay Patil",   employeeId: "EMP004" } }),
  ])

  // Shopfloor inventory
  await prisma.shopfloorInventory.createMany({
    data: [
      { machineId: turning.id,  soId: so1.id, skuId: shaftA.id,   issuedQuantity: 100, consumedQuantity: 60, rejectedQuantity: 3 },
      { machineId: turning.id,  soId: so1.id, skuId: flangeB.id,  issuedQuantity: 75,  consumedQuantity: 40, rejectedQuantity: 2 },
      { machineId: milling.id,  soId: so2.id, skuId: bushingC.id, issuedQuantity: 200, consumedQuantity: 90, rejectedQuantity: 5 },
      { machineId: grinding.id, soId: so3.id, skuId: shaftA.id,   issuedQuantity: 50,  consumedQuantity: 20, rejectedQuantity: 1 },
    ],
  })

  // Production logs
  const logData = [
    { machineId: turning.id,  soId: so1.id, skuId: shaftA.id,   shiftId: morning.id,   operatorId: op1.id, quantity: 30, rejections: JSON.stringify({ "Dimensional": 2 }) },
    { machineId: turning.id,  soId: so1.id, skuId: shaftA.id,   shiftId: morning.id,   operatorId: op1.id, quantity: 30, rejections: JSON.stringify({}) },
    { machineId: turning.id,  soId: so1.id, skuId: flangeB.id,  shiftId: afternoon.id, operatorId: op2.id, quantity: 20, rejections: JSON.stringify({ "Burr": 1 }) },
    { machineId: turning.id,  soId: so1.id, skuId: flangeB.id,  shiftId: afternoon.id, operatorId: op2.id, quantity: 20, rejections: JSON.stringify({}) },
    { machineId: milling.id,  soId: so2.id, skuId: bushingC.id, shiftId: morning.id,   operatorId: op3.id, quantity: 45, rejections: JSON.stringify({ "Surface Defect": 3 }) },
    { machineId: milling.id,  soId: so2.id, skuId: bushingC.id, shiftId: afternoon.id, operatorId: op3.id, quantity: 45, rejections: JSON.stringify({}) },
    { machineId: grinding.id, soId: so3.id, skuId: shaftA.id,   shiftId: night.id,     operatorId: op4.id, quantity: 20, rejections: JSON.stringify({}) },
    { machineId: grinding.id, soId: so3.id, skuId: shaftA.id,   shiftId: morning.id,   operatorId: op1.id, quantity: 10, rejections: JSON.stringify({ "Crack": 1 }) },
  ]
  for (const d of logData) {
    await prisma.productionLog.create({ data: d })
  }

  // Inventory snapshots
  await prisma.inventorySnapshot.createMany({
    data: [
      { skuId: shaftA.id,   location: "Rack-A1", physicalCount: 420, takenById: op1.id, notes: "Morning count" },
      { skuId: flangeB.id,  location: "Rack-B2", physicalCount: 310, takenById: op2.id },
      { skuId: bushingC.id, location: "Floor-M", physicalCount: 890, takenById: op3.id },
      { skuId: bracketD.id, location: "Rack-C3", physicalCount: 260, takenById: op4.id },
    ],
  })

  console.log("Seed complete.")
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
