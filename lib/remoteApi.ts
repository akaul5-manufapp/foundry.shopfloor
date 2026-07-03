import { PrismaClient } from "@prisma/client"
import syncConfig from "../config/sync-config.json"

const BASE_URLS: Record<string, string> = {
  dev: "https://dev.manuf.app/api",
  prod: "https://manuf.app/api",
}

// Prisma singleton — safe to instantiate here since remoteApi is only used server-side
const prisma = new PrismaClient()

export function getBaseUrl(): string {
  return BASE_URLS[syncConfig.environment] ?? BASE_URLS.dev
}

export function getSyncConfig() {
  return syncConfig
}

// ---------------------------------------------------------------------------
// Token helpers  (read / refresh from SQLite Config table)
// ---------------------------------------------------------------------------

async function getStoredToken(): Promise<string> {
  const row = await prisma.config.findUnique({ where: { key: "api_access_token" } })
  if (!row?.value) throw new Error("Not authenticated — sign in first via the shopfloor UI")
  return row.value
}

async function refreshStoredToken(): Promise<string | null> {
  const row = await prisma.config.findUnique({ where: { key: "api_refresh_token" } })
  if (!row?.value) return null

  const res = await fetch(`${getBaseUrl()}/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: row.value }),
  })

  if (!res.ok) return null

  const { access } = (await res.json()) as { access: string }
  await prisma.config.upsert({
    where: { key: "api_access_token" },
    update: { value: access },
    create: { key: "api_access_token", value: access },
  })
  return access
}

// ---------------------------------------------------------------------------
// remoteGet — Bearer-authenticated GET, auto-refreshes on 401
// ---------------------------------------------------------------------------

type ParamValue = string | number | boolean | (string | number)[]

function buildUrl(path: string, params: Record<string, ParamValue>): URL {
  const url = new URL(`${getBaseUrl()}/${path}`)
  for (const [key, val] of Object.entries(params)) {
    // DRF accepts JSON-encoded arrays as a single param value
    url.searchParams.set(key, Array.isArray(val) ? JSON.stringify(val) : String(val))
  }
  return url
}

async function authorizedFetch(url: URL, token: string): Promise<Response> {
  return fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  })
}

export async function remoteGet<T>(
  path: string,
  params: Record<string, ParamValue> = {}
): Promise<T> {
  const url = buildUrl(path, params)
  let token = await getStoredToken()
  let res = await authorizedFetch(url, token)

  // On 401 attempt one token refresh and retry
  if (res.status === 401) {
    const refreshed = await refreshStoredToken()
    if (refreshed) {
      res = await authorizedFetch(url, refreshed)
    }
  }

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Remote API ${res.status} at ${path}: ${text.slice(0, 300)}`)
  }

  return res.json() as Promise<T>
}
