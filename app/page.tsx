import Link from "next/link"
import { prisma } from "@/lib/db"
import SignOutButton from "@/components/SignOutButton"
import SyncPanel from "@/components/SyncPanel"

export default async function DashboardPage() {
  const [machines, orders, syncLogs] = await Promise.all([
    prisma.machine.findMany({ where: { isCluster: false, status: 1 }, orderBy: { label: "asc" } }),
    prisma.salesOrder.findMany({
      where: { status: "RUNNING" },
      include: { items: { include: { sku: true } } },
      orderBy: { label: "asc" },
    }),
    prisma.syncLog.findMany({ orderBy: { startedAt: "desc" }, take: 5 }),
  ])

  const lastSync = syncLogs[0]

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <h1 className="text-lg font-bold text-gray-800">Foundry Shopfloor</h1>
          <div className="flex items-center gap-4 text-sm">
            {lastSync && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                lastSync.status === "SUCCESS" ? "bg-green-100 text-green-700" :
                lastSync.status === "FAILED"  ? "bg-red-100 text-red-700" :
                "bg-yellow-100 text-yellow-700"
              }`}>
                Last sync: {lastSync.status}
              </span>
            )}
            <Link href="/workCenter/custom" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
              Open Work Center
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        <SyncPanel />

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Quick Launch</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {machines.map((m) => (
              <Link
                key={m.id}
                href={`/workCenter/custom?machineId=${m.id}`}
                className="bg-white border border-gray-200 rounded-xl px-5 py-4 shadow-sm hover:border-blue-400 hover:shadow-md transition group"
              >
                <p className="font-semibold text-gray-800 group-hover:text-blue-700">{m.label}</p>
                {m.description && <p className="text-xs text-gray-400 mt-0.5">{m.description}</p>}
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Active Orders</h2>
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Order</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Customer</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Items</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr><td colSpan={4} className="px-5 py-6 text-center text-gray-400">No active orders</td></tr>
                ) : orders.map((o) => (
                  <tr key={o.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-800">{o.label}</td>
                    <td className="px-5 py-3 text-gray-600">{o.customer}</td>
                    <td className="px-5 py-3 text-gray-500 text-xs">
                      {o.items.map((i) => `${i.sku.label} ×${i.quantity}`).join(", ")}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/workCenter/custom?soId=${o.id}`} className="text-xs text-blue-600 hover:underline">
                        Open →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Recent Syncs</h2>
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Records</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Started</th>
                  <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase">Error</th>
                </tr>
              </thead>
              <tbody>
                {syncLogs.length === 0 ? (
                  <tr><td colSpan={4} className="px-5 py-6 text-center text-gray-400">No syncs yet</td></tr>
                ) : syncLogs.map((s) => (
                  <tr key={s.id} className="border-b border-gray-100">
                    <td className="px-5 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        s.status === "SUCCESS" ? "bg-green-100 text-green-700" :
                        s.status === "FAILED"  ? "bg-red-100 text-red-700" :
                        s.status === "RUNNING" ? "bg-blue-100 text-blue-700" :
                        "bg-gray-100 text-gray-600"
                      }`}>{s.status}</span>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{s.recordCount}</td>
                    <td className="px-5 py-3 text-gray-500 text-xs">{new Date(s.startedAt).toLocaleString()}</td>
                    <td className="px-5 py-3 text-xs text-red-500">{s.errorMsg ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  )
}
