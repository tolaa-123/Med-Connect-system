'use client'

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react'
import { authApi, setTokens, clearTokens, getToken, getRefreshToken } from '@/lib/api'

export interface User {
  id: string
  email: string
  phone: string
  role: 'admin' | 'doctor' | 'pharmacist' | 'patient'
  status: string
  first_name: string
  last_name: string
  profile_image_url?: string
  email_verified: boolean
  phone_verified: boolean
  pharmacy_access_role?: 'owner' | 'staff' | 'cashier' | null
  pharmacy_is_owner?: boolean
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await authApi.me()
      setUser(data.data)
    } catch {
      setUser(null)
      clearTokens()
    }
  }, [])

  useEffect(() => {
    const token = getToken()
    if (token) {
      refreshUser().finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [refreshUser])

  const login = async (email: string, password: string): Promise<User> => {
    const { data } = await authApi.login({ email, password })
    setTokens(data.data.accessToken, data.data.refreshToken)
    setUser(data.data.user)
    return data.data.user
  }

  const logout = () => {
    const refreshToken = getRefreshToken()
    if (refreshToken) {
      authApi.logout(refreshToken).catch(() => {})
    }
    clearTokens()
    setUser(null)
    window.location.href = '/'
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
