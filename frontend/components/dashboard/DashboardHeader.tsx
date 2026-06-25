'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { notificationsApi } from '@/lib/api'
import { Bell, ChevronDown, User, LogOut, LayoutDashboard } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'

export default function DashboardHeader() {
  const { user, logout } = useAuth()
  const [unread, setUnread] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    notificationsApi.list()
      .then(({ data }) => setUnread(data.unread_count))
      .catch(() => {})

    // Poll every 60s
    const interval = setInterval(() => {
      notificationsApi.list()
        .then(({ data }) => setUnread(data.unread_count))
        .catch(() => {})
    }, 60000)
    return () => clearInterval(interval)
  }, [])

  const dashboardHref = user ? `/dashboard/${user.role}` : '/dashboard'

  return (
    <header className="h-16 border-b bg-white flex items-center justify-between px-6 shrink-0">
      {/* Left — page context (spacer for mobile hamburger) */}
      <div className="md:block hidden">
        <p className="text-sm text-muted-foreground capitalize">
          {user?.role} Dashboard
        </p>
      </div>
      <div className="md:hidden w-10" /> {/* spacer for mobile hamburger */}

      {/* Right */}
      <div className="flex items-center gap-4">
        {/* Notifications */}
        <Link
          href="/dashboard/patient/notifications"
          className="relative p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5 text-muted-foreground" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm hover:bg-gray-50 transition-colors"
          >
            <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
              {user?.first_name?.[0]}{user?.last_name?.[0]}
            </div>
            <span className="hidden sm:block max-w-[100px] truncate">{user?.first_name}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 mt-2 w-52 rounded-xl border bg-white shadow-lg z-20 py-1 overflow-hidden">
                <div className="px-4 py-3 border-b">
                  <p className="text-sm font-medium">{user?.first_name} {user?.last_name}</p>
                  <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                  <span className="inline-block mt-1 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full capitalize">
                    {user?.role}
                  </span>
                </div>
                <Link
                  href={dashboardHref}
                  className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-gray-50 transition-colors"
                  onClick={() => setMenuOpen(false)}
                >
                  <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
                  Dashboard
                </Link>
                <Link
                  href="/dashboard/profile"
                  className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-gray-50 transition-colors"
                  onClick={() => setMenuOpen(false)}
                >
                  <User className="h-4 w-4 text-muted-foreground" />
                  Profile Settings
                </Link>
                <div className="border-t my-1" />
                <button
                  onClick={logout}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
