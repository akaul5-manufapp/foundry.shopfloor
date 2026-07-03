"use client"

import { createContext, useContext, useState, useEffect, ReactNode } from "react"
import AuthModal from "./AuthModal"

interface AuthContextValue {
  isAuthenticated: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  signOut: async () => {},
})

export function useAuth() {
  return useContext(AuthContext)
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  // null = still checking localStorage (brief loading state prevents content flash)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)

  useEffect(() => {
    setIsAuthenticated(!!localStorage.getItem("access_token"))
  }, [])

  function handleSignIn(accessToken: string, refreshToken: string) {
    localStorage.setItem("access_token", accessToken)
    localStorage.setItem("refresh_token", refreshToken)
    setIsAuthenticated(true)
  }

  async function signOut() {
    localStorage.removeItem("access_token")
    localStorage.removeItem("refresh_token")
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {})
    setIsAuthenticated(false)
  }

  // Still checking — render nothing to avoid a flash of either modal or content
  if (isAuthenticated === null) {
    return <div className="min-h-screen bg-gray-50" />
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated: true, signOut }}>
      {!isAuthenticated ? (
        <AuthModal onSignIn={handleSignIn} />
      ) : (
        children
      )}
    </AuthContext.Provider>
  )
}
