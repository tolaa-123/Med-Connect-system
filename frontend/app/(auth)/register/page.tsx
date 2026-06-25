'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Heart, User, Stethoscope, Building2, ArrowRight, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

// Role selection landing page
function RegisterLanding() {
  const router = useRouter()

  const roles = [
    {
      role: 'patient',
      icon: User,
      title: 'Patient',
      desc: 'Find medicines, book doctors, manage prescriptions',
      color: 'bg-blue-50 border-blue-200 hover:border-blue-400',
      iconColor: 'text-blue-600 bg-blue-100',
      badge: 'Free · Instant access',
      badgeColor: 'bg-green-100 text-green-700',
      href: '/register/patient',
    },
    {
      role: 'doctor',
      icon: Stethoscope,
      title: 'Doctor',
      desc: 'Issue digital prescriptions, manage appointments and patient records',
      color: 'bg-green-50 border-green-200 hover:border-green-400',
      iconColor: 'text-green-600 bg-green-100',
      badge: 'Requires verification',
      badgeColor: 'bg-yellow-100 text-yellow-700',
      href: '/register/doctor',
    },
    {
      role: 'pharmacist',
      icon: Building2,
      title: 'Pharmacist',
      desc: 'Manage pharmacy inventory, process reservations, track expiry dates',
      color: 'bg-purple-50 border-purple-200 hover:border-purple-400',
      iconColor: 'text-purple-600 bg-purple-100',
      badge: 'Requires verification',
      badgeColor: 'bg-yellow-100 text-yellow-700',
      href: '/register/pharmacist',
    },
  ]

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary">
              <Heart className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold text-primary">Med-Connect</span>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Create your account</h1>
          <p className="text-muted-foreground">Choose how you'll use Med-Connect</p>
        </div>

        {/* Role cards */}
        <div className="space-y-3">
          {roles.map((r) => (
            <button
              key={r.role}
              onClick={() => router.push(r.href)}
              className={`w-full p-5 rounded-xl border-2 text-left transition-all group ${r.color}`}
            >
              <div className="flex items-center gap-4">
                <div className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 ${r.iconColor}`}>
                  <r.icon className="h-6 w-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-semibold text-gray-900">{r.title}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.badgeColor}`}>
                      {r.badge}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{r.desc}</p>
                </div>
                <ArrowRight className="h-5 w-5 text-muted-foreground group-hover:text-gray-700 shrink-0 transition-colors" />
              </div>
            </button>
          ))}
        </div>

        {/* Admin note */}
        <div className="mt-4 p-4 bg-gray-100 rounded-xl flex items-start gap-3">
          <Shield className="h-5 w-5 text-gray-500 shrink-0 mt-0.5" />
          <p className="text-sm text-gray-600">
            <strong>Admin accounts</strong> are created by the system administrator only and cannot be registered through this form.
          </p>
        </div>

        <p className="text-center text-sm text-muted-foreground mt-6">
          Already have an account?{' '}
          <Link href="/login" className="text-primary font-medium hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  )
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterLanding />
    </Suspense>
  )
}
