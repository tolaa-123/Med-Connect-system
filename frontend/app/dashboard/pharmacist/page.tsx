'use client'

import { useEffect, useState } from 'react'
import { inventoryApi, reservationsApi, pharmaciesApi } from '@/lib/api'
import StatCard from '@/components/dashboard/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Package, ShoppingBag, AlertTriangle, BarChart3, Plus, TrendingUp } from 'lucide-react'
import { formatCurrency, getStatusColor } from '@/lib/utils'
import Link from 'next/link'

export default function PharmacistDashboard() {
  const [stats, setStats] = useState<any>(null)
  const [alerts, setAlerts] = useState<any>(null)
  const [reservations, setReservations] = useState<any[]>([])
  const [pharmacy, setPharmacy] = useState<any>(null)

  useEffect(() => {
    let mounted = true

    const load = async () => {
      try {
        const pharmacyRes = await pharmaciesApi.myPharmacy().catch(() => ({ data: { data: null } }))
        if (!mounted) return

        const pharmacyData = pharmacyRes.data.data
        setPharmacy(pharmacyData)

        if (!pharmacyData) {
          setStats(null)
          setAlerts({ expiring_soon: [], low_stock: [], total_alerts: 0 })
          setReservations([])
          return
        }

        const [s, a, r] = await Promise.all([
          inventoryApi.analytics().catch(() => ({ data: { data: { stats: null, top_medicines: [] } } })),
          inventoryApi.alerts().catch(() => ({ data: { data: { expiring_soon: [], low_stock: [], total_alerts: 0 } } })),
          reservationsApi.list().catch(() => ({ data: { data: [] } })),
        ])

        if (!mounted) return
        setStats(s.data.data.stats)
        setAlerts(a.data.data)
        setReservations((r.data.data || []).slice(0, 5))
      } catch {
        if (!mounted) return
        setStats(null)
        setAlerts({ expiring_soon: [], low_stock: [], total_alerts: 0 })
        setReservations([])
      }
    }

    load()

    return () => {
      mounted = false
    }
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">{pharmacy?.name || 'Pharmacy Dashboard'}</h2>
          <p className="text-muted-foreground">{pharmacy?.verification_status === 'verified' ? 'Verified Pharmacy' : pharmacy ? 'Pending Verification' : 'No pharmacy registered yet'}</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/pharmacist/inventory">
            <Plus className="h-4 w-4 mr-2" /> Add Medicine
          </Link>
        </Button>
      </div>

      {!pharmacy && (
        <div className="flex items-center gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg text-blue-800">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Register your pharmacy first</p>
            <p className="text-sm">You need to register your pharmacy before you can manage inventory and reservations.</p>
          </div>
          <Button size="sm" variant="outline" asChild className="ml-auto shrink-0 border-blue-300 text-blue-700">
            <Link href="/dashboard/pharmacist/pharmacy">Register Pharmacy</Link>
          </Button>
        </div>
      )}

      {alerts && (alerts.expiring_soon.length > 0 || alerts.low_stock.length > 0) && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p className="text-sm">
            <strong>{alerts.total_alerts} alerts:</strong>{' '}
            {alerts.low_stock.length} low stock, {alerts.expiring_soon.length} expiring soon
          </p>
          <Button size="sm" variant="outline" asChild className="ml-auto shrink-0 border-red-300 text-red-700">
            <Link href="/dashboard/pharmacist/alerts">View Alerts</Link>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Items" value={stats?.total_items || 0} icon={Package} color="text-blue-600 bg-blue-50" />
        <StatCard title="Total Units" value={stats?.total_units || 0} icon={TrendingUp} color="text-green-600 bg-green-50" />
        <StatCard title="Inventory Value" value={formatCurrency(stats?.total_value || 0)} icon={BarChart3} color="text-purple-600 bg-purple-50" />
        <StatCard title="Pending Reservations" value={reservations.filter(r => r.status === 'pending').length} icon={ShoppingBag} color="text-orange-600 bg-orange-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Recent Reservations</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/pharmacist/reservations">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {reservations.length === 0 && <p className="text-sm text-muted-foreground">No reservations yet</p>}
            {reservations.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">#{r.reservation_number}</p>
                  <p className="text-xs text-muted-foreground">{r.first_name} {r.last_name}</p>
                  <p className="text-xs font-medium text-primary">{formatCurrency(r.total_amount)}</p>
                </div>
                <Badge className={getStatusColor(r.status)}>{r.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Stock Alerts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!alerts || alerts.total_alerts === 0 ? (
              <p className="text-sm text-muted-foreground">No alerts — inventory looks good!</p>
            ) : (
              <>
                {alerts.low_stock.slice(0, 3).map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">Batch: {item.batch_number}</p>
                    </div>
                    <Badge variant="destructive">{item.quantity} left</Badge>
                  </div>
                ))}
                {alerts.expiring_soon.slice(0, 3).map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">Expires in {item.days_until_expiry} days</p>
                    </div>
                    <Badge variant="warning">Expiring</Badge>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
