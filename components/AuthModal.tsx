"use client"

import { useState } from "react"
import syncConfig from "@/config/sync-config.json"

const REMOTE_BASE_URLS: Record<string, string> = {
  dev: "https://dev.manuf.app/api",
  prod: "https://manuf.app/api",
}
const REMOTE_BASE = REMOTE_BASE_URLS[syncConfig.environment] ?? REMOTE_BASE_URLS.dev

interface Props {
  onSignIn: (accessToken: string, refreshToken: string) => void
}

export default function AuthModal({ onSignIn }: Props) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      // Step 1: Verify credentials — browser calls remote directly (matching foundry.react)
      const signinRes = await fetch(`${REMOTE_BASE}/v2/user/signin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })

      if (!signinRes.ok) {
        const err = await signinRes.json().catch(() => ({}))
        setError((err as { error?: string }).error ?? "Invalid credentials")
        return
      }

      // Step 2: Get JWT tokens (matching foundry.react's generateAccessToken)
      const tokenRes = await fetch(`${REMOTE_BASE}/token/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username: email, password }),
      })

      if (!tokenRes.ok) {
        setError("Authenticated but failed to obtain token — please try again")
        return
      }

      const { access, refresh } = (await tokenRes.json()) as { access: string; refresh: string }

      // Step 3: Persist tokens in SQLite so the sync worker can use them
      await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_token: access, refresh_token: refresh }),
      })

      onSignIn(access, refresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error — please try again")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Sign in</h2>
          <p className="text-sm text-gray-500 mt-0.5">Use your Manuf.app credentials</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="block text-sm text-gray-600">Email</label>
            <input
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-sm text-gray-600">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  )
}
