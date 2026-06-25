'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { hasPharmacyPermission } from '@/lib/pharmacyPermissions'
import {
  Heart, LayoutDashboard, Search, FileText, Calendar, ShoppingBag,
  Package, Bell, User, Settings, Users, BarChart3, Building2,
  Stethoscope, LogOut, AlertTriangle, CreditCard, RotateCcw, Menu, X, MessageCircle,
} from 'lucide-react'

const navByRole: Record<string, Array<{ href: string; label: string; icon: any }>> = {
  patient: [
    { href: '/dashboard/patient',                    label: 'Overview',       icon: LayoutDashboard },
    { href: '/dashboard/assistant',                  label: 'Smart Assistant', icon: MessageCircle },
    { href: '/find-medicine',                        label: 'Find Medicine',  icon: Search },
    { href: '/dashboard/patient/prescriptions',      label: 'Prescriptions',  icon: FileText },
    { href: '/dashboard/patient/appointments',       label: 'Appointments',   icon: Calendar },
    { href: '/dashboard/patient/reservations',       label: 'Reservations',   icon: ShoppingBag },
    { href: '/dashboard/patient/orders',             label: 'Delivery Orders', icon: ShoppingBag },
    { href: '/dashboard/patient/payments',           label: 'Payments',       icon: CreditCard },
    { href: '/dashboard/patient/refunds',            label: 'Refunds',        icon: RotateCcw },
    { href: '/dashboard/patient/notifications',      label: 'Notifications',  icon: Bell },
    { href: '/dashboard/profile',                    label: 'Profile',        icon: User },
  ],
  doctor: [
    { href: '/dashboard/doctor',                     label: 'Overview',       icon: LayoutDashboard },
    { href: '/dashboard/assistant',                  label: 'Smart Assistant', icon: MessageCircle },
    { href: '/dashboard/doctor/patients',            label: 'Patients',       icon: Users },
    { href: '/dashboard/doctor/prescriptions',       label: 'Prescriptions',  icon: FileText },
    { href: '/dashboard/doctor/appointments',        label: 'Appointments',   icon: Calendar },
    { href: '/dashboard/doctor/profile',             label: 'My Profile',     icon: Stethoscope },
    { href: '/dashboard/doctor/settings',            label: 'Settings',       icon: Settings },
    { href: '/dashboard/doctor/notifications',       label: 'Notifications',  icon: Bell },
    { href: '/dashboard/profile',                    label: 'Account',        icon: User },
  ],
  pharmacist: [
    { href: '/dashboard/pharmacist',                 label: 'Overview',       icon: LayoutDashboard },
    { href: '/dashboard/assistant',                  label: 'Smart Assistant', icon: MessageCircle },
    { href: '/dashboard/pharmacist/inventory',       label: 'Inventory',      icon: Package },
    { href: '/dashboard/pharmacist/reservations',    label: 'Reservations',   icon: ShoppingBag },
    { href: '/dashboard/pharmacist/deliveries',      label: 'Deliveries',     icon: ShoppingBag },
    { href: '/dashboard/pharmacist/prescriptions',   label: 'Prescriptions',  icon: FileText },
    { href: '/dashboard/pharmacist/alerts',          label: 'Alerts',         icon: AlertTriangle },
    { href: '/dashboard/pharmacist/analytics',       label: 'Analytics',      icon: BarChart3 },
    { href: '/dashboard/pharmacist/pharmacy',        label: 'My Pharmacy',    icon: Building2 },
    { href: '/dashboard/pharmacist/staff',           label: 'Staff',          icon: Users },
    { href: '/dashboard/pharmacist/billing',         label: 'Billing',        icon: CreditCard },
    { href: '/dashboard/pharmacist/notifications',   label: 'Notifications',  icon: Bell },
    { href: '/dashboard/profile',                    label: 'Account',        icon: User },
  ],
  admin: [
    { href: '/dashboard/admin',                      label: 'Overview',       icon: LayoutDashboard },
    { href: '/dashboard/admin/users',                label: 'Users',          icon: Users },
    { href: '/dashboard/admin/doctors',              label: 'Doctors',        icon: Stethoscope },
    { href: '/dashboard/admin/pharmacies',           label: 'Pharmacies',     icon: Building2 },
    { href: '/dashboard/admin/verifications',        label: 'Verifications',  icon: Settings },
    { href: '/dashboard/admin/analytics',            label: 'Analytics',      icon: BarChart3 },
    { href: '/dashboard/admin/medicines',            label: 'Medicines',      icon: Package },
    { href: '/dashboard/admin/categories',           label: 'Categories',     icon: Package },
    { href: '/dashboard/admin/payments',             label: 'Payments',       icon: CreditCard },
    { href: '/dashboard/admin/subscriptions',        label: 'Subscriptions',  icon: CreditCard },
    { href: '/dashboard/admin/deliveries',           label: 'Deliveries',     icon: ShoppingBag },
    { href: '/dashboard/admin/demo-requests',        label: 'Demo Requests',  icon: Users },
    { href: '/dashboard/admin/refunds',              label: 'Refunds',        icon: RotateCcw },
    { href: '/dashboard/admin/system-config',        label: 'System Config',  icon: Settings },
    { href: '/dashboard/admin/audit-logs',           label: 'Audit Logs',     icon: FileText },
    { href: '/dashboard/profile',                    label: 'Account',        icon: User },
  ],
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const { user, logout } = useAuth()
  const pathname = usePathname()
  const baseNav = user ? (navByRole[user.role] || []) : []

  const nav = user?.role === 'pharmacist'
    ? baseNav.filter((item) => {
      const role = user.pharmacy_access_role || null
      switch (item.href) {
        case '/dashboard/pharmacist/inventory':
        case '/dashboard/pharmacist/alerts':
        case '/dashboard/pharmacist/analytics':
          return hasPharmacyPermission(role, 'inventory.read')
        case '/dashboard/pharmacist/prescriptions':
          return hasPharmacyPermission(role, 'prescription.read')
        case '/dashboard/pharmacist/reservations':
          return hasPharmacyPermission(role, 'reservation.read')
        case '/dashboard/pharmacist/deliveries':
          return hasPharmacyPermission(role, 'delivery.read')
        case '/dashboard/pharmacist/staff':
        case '/dashboard/pharmacist/billing':
          return !!user.pharmacy_is_owner
        case '/dashboard/pharmacist/pharmacy':
          return hasPharmacyPermission(role, 'pharmacy.read')
        default:
          return true
      }
    })
    : baseNav

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Logo */}
      <div className="flex items-center justify-between px-6 py-5 border-b">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <Heart className="h-4 w-4 text-white" />
          </div>
          <span className="font-bold text-primary">Med-Connect</span>
        </Link>
        {onClose && (
          <button onClick={onClose} className="md:hidden p-1 rounded hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {nav.map((item) => {
          const active = pathname === item.href || (item.href !== '/dashboard/patient' && item.href !== '/dashboard/doctor' && item.href !== '/dashboard/pharmacist' && item.href !== '/dashboard/admin' && pathname.startsWith(item.href))
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      {/* User footer */}
      <div className="px-3 py-4 border-t">
        <div className="flex items-center gap-3 px-3 py-2 mb-1">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
            {user?.first_name?.[0]}{user?.last_name?.[0]}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{user?.first_name} {user?.last_name}</p>
            <p className="text-xs text-muted-foreground capitalize">{user?.role}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 transition-colors"
        >
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </div>
    </div>
  )
}

export default function DashboardSidebar() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 flex-col border-r min-h-screen shrink-0">
        <SidebarContent />
      </aside>

      {/* Mobile hamburger button — rendered in header area */}
      <button
        className="md:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-white border shadow-sm"
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-xl">
            <SidebarContent onClose={() => setMobileOpen(false)} />
          </div>
        </div>
      )}
    </>
  )
}
