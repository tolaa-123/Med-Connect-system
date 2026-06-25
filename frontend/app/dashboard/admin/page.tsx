'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import StatCard from '@/components/dashboard/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Users, Building2, Stethoscope, CreditCard, AlertCircle, TrendingUp, Loader2, RefreshCw, Download } from 'lucide-react'
import { toast } from 'sonner'
import { formatCurrency, formatDate } from '@/lib/utils'
import Link from 'next/link'

export default function AdminDashboard() {
  const [data, setData] = useState<any>(null)
  const [pending, setPending] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true)
    Promise.all([
      adminApi.dashboard(),
      adminApi.pendingVerifications(),
    ])
      .then(([d, p]) => { setData(d.data.data); setPending(p.data.data) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const totalPending = (pending?.doctors?.length || 0) + (pending?.pharmacies?.length || 0)

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const exportReport = async (type: 'users' | 'reservations', format: 'csv' | 'pdf') => {
    try {
      const response = format === 'csv'
        ? await adminApi.exportCsv(type)
        : await adminApi.exportPdf(type)
      downloadBlob(response.data, `${type}-report.${format}`)
    } catch {
      toast.error('Export failed')
    }
  }

  if (loading) return (
    <div className="flex justify-center py-16">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Admin Dashboard</h2>
          <p className="text-muted-foreground text-sm">Platform overview and management</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <Button variant="outline" size="sm" onClick={() => exportReport('users', 'csv')}>
            <Download className="h-4 w-4 mr-2" />Users CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportReport('reservations', 'csv')}>
            <Download className="h-4 w-4 mr-2" />Reservations CSV
          </Button>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="h-4 w-4 mr-2" />Refresh
          </Button>
        </div>
      </div>

      {/* Pending verifications alert */}
      {totalPending > 0 && (
        <div className="flex items-center gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-xl">
          <AlertCircle className="h-5 w-5 text-yellow-600 shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-yellow-800 text-sm">
              {totalPending} pending verification{totalPending > 1 ? 's' : ''} need your review
            </p>
            <p className="text-xs text-yellow-700 mt-0.5">
              {pending?.doctors?.length > 0 && `${pending.doctors.length} doctor${pending.doctors.length > 1 ? 's' : ''}`}
              {pending?.doctors?.length > 0 && pending?.pharmacies?.length > 0 && ' · '}
              {pending?.pharmacies?.length > 0 && `${pending.pharmacies.length} pharmac${pending.pharmacies.length > 1 ? 'ies' : 'y'}`}
            </p>
          </div>
          <Button size="sm" asChild className="shrink-0 bg-yellow-600 hover:bg-yellow-700">
            <Link href="/dashboard/admin/verifications">Review Now</Link>
          </Button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Total Users"
          value={data?.users?.total || 0}
          icon={Users}
          description={`${data?.users?.active || 0} active`}
          color="text-blue-600 bg-blue-50"
        />
        <StatCard
          title="Verified Doctors"
          value={data?.doctors?.verified || 0}
          icon={Stethoscope}
          description={`${data?.doctors?.total || 0} total · ${(data?.doctors?.total || 0) - (data?.doctors?.verified || 0)} pending`}
          color="text-green-600 bg-green-50"
        />
        <StatCard
          title="Verified Pharmacies"
          value={data?.pharmacies?.verified || 0}
          icon={Building2}
          description={`${data?.pharmacies?.total || 0} total · ${(data?.pharmacies?.total || 0) - (data?.pharmacies?.verified || 0)} pending`}
          color="text-purple-600 bg-purple-50"
        />
        <StatCard
          title="Total Revenue"
          value={formatCurrency(data?.payments?.total_revenue || 0)}
          icon={CreditCard}
          description={`${data?.payments?.total_transactions || 0} transactions`}
          color="text-orange-600 bg-orange-50"
        />
        <StatCard
          title="Completed Reservations"
          value={data?.reservations?.total || 0}
          icon={TrendingUp}
          color="text-teal-600 bg-teal-50"
        />
        <StatCard
          title="Completed Appointments"
          value={data?.appointments?.total || 0}
          icon={Stethoscope}
          color="text-pink-600 bg-pink-50"
        />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { href: '/dashboard/admin/verifications', label: 'Verifications', count: totalPending, color: 'text-yellow-600' },
          { href: '/dashboard/admin/users', label: 'Manage Users', count: data?.users?.total || 0, color: 'text-blue-600' },
          { href: '/dashboard/admin/medicines', label: 'Medicines', count: null, color: 'text-green-600' },
          { href: '/dashboard/admin/analytics', label: 'Analytics', count: null, color: 'text-purple-600' },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="p-4 rounded-xl border bg-white hover:bg-gray-50 transition-colors text-center">
            <p className={`font-semibold text-sm ${item.color}`}>{item.label}</p>
            {item.count !== null && (
              <p className="text-2xl font-bold text-gray-900 mt-1">{item.count}</p>
            )}
          </Link>
        ))}
      </div>

      {/* Pending verifications detail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-green-600" />
              Pending Doctors
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/admin/verifications">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {!pending?.doctors?.length && (
              <p className="text-sm text-muted-foreground py-2">No pending doctor verifications</p>
            )}
            {pending?.doctors?.slice(0, 4).map((d: any) => (
              <div key={d.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">{d.first_name} {d.last_name}</p>
                  <p className="text-xs text-muted-foreground">{d.specialization} · License: {d.license_number}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(d.created_at)}</p>
                </div>
                <Badge variant="warning" className="shrink-0">Pending</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="h-4 w-4 text-purple-600" />
              Pending Pharmacies
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/admin/verifications">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {!pending?.pharmacies?.length && (
              <p className="text-sm text-muted-foreground py-2">No pending pharmacy verifications</p>
            )}
            {pending?.pharmacies?.slice(0, 4).map((p: any) => (
              <div key={p.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-muted-foreground">Owner: {p.owner_first} {p.owner_last}</p>
                  <p className="text-xs text-muted-foreground">License: {p.license_number}</p>
                </div>
                <Badge variant="warning" className="shrink-0">Pending</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
