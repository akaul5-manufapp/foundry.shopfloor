"use client"

import { useAuth } from "./AuthProvider"

export default function SignOutButton() {
  const { signOut } = useAuth()
  return (
    <button
      onClick={signOut}
      className="text-xs text-gray-500 hover:text-gray-800 transition-colors"
    >
      Sign out
    </button>
  )
}
