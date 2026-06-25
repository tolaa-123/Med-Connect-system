'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'

export default function DashboardRedirect() {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (loading) return
    if (!user) { router.replace('/login'); return }

    const routes: Record<string, string> = {
      admin: '/dashboard/admin',
      doctor: '/dashboard/doctor',
      pharmacist: '/dashboard/pharmacist',
      patient: '/dashboard/patient',
    }
    router.replace(routes[user.role] || '/dashboard/patient')
  }, [user, loading, router])

  return null
}
