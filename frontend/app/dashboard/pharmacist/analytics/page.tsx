'use client'
import { useEffect, useState } from 'react'
import { inventoryApi, reportsApi } from '@/lib/api'
import { pharmaciesApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Package, TrendingUp, DollarSign, AlertTriangle, Loader2 } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import StatCard from '@/components/dashboard/StatCard'
import Link from 'next/link'

const PERIODS = [
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
]

export default function PharmacistAnalyticsPage() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [hasPharmacy, setHasPharmacy] = useState(true)
  const [period, setPeriod] = useState(30)

  const exportCsv = async (type: 'sales' | 'inventory' | 'reservations' | 'payments') => {
    const { data } = await reportsApi.exportCsv(type, period)
    const url = window.URL.createObjectURL(data)
    const a = document.createElement('a')
    a.href = url
    a.download = `${type}-report-${period}d.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.URL.revokeObjectURL(url)
  }

  useEffect(() => {
    setLoading(true)
    pharmaciesApi.myPharmacy()
      .catch(() => ({ data: { data: null } }))
      .then((ph) => {
        const pharmacy = ph.data?.data || null
        setHasPharmacy(!!pharmacy)
        if (!pharmacy) {
          setData({ stats: null, top_medicines: [] })
          return null
        }
        return inventoryApi.analytics({ period })
      })
      .then((result) => {
        if (result) setData(result.data.data)
      })
      .catch(() => setData({ stats: null, top_medicines: [] }))
      .finally(() => setLoading(false))
  }, [period])

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-2xl font-bold">Analytics</h2>
        <div className="flex gap-2 flex-wrap">
          {PERIODS.map(p => (
            <Button
              key={p.value}
              size="sm"
              variant={period === p.value ? 'default' : 'outline'}
              onClick={() => setPeriod(p.value)}
            >
              {p.label}
            </Button>
          ))}
          <Button size="sm" variant="outline" onClick={() => exportCsv('sales')}>Export Sales CSV</Button>
          <Button size="sm" variant="outline" onClick={() => exportCsv('inventory')}>Export Inventory CSV</Button>
        </div>
      </div>

      {!loading && !hasPharmacy && (
        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Register your pharmacy first</p>
              <p className="text-sm text-muted-foreground">You need a linked pharmacy account to view analytics.</p>
            </div>
            <Button asChild>
              <Link href="/dashboard/pharmacist/pharmacy">Register Pharmacy</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Items" value={data?.stats?.total_items || 0} icon={Package} color="text-blue-600 bg-blue-50" />
        <StatCard title="Total Units" value={data?.stats?.total_units || 0} icon={TrendingUp} color="text-green-600 bg-green-50" />
        <StatCard title="Inventory Value" value={formatCurrency(data?.stats?.total_value || 0)} icon={DollarSign} color="text-purple-600 bg-purple-50" />
        <StatCard
          title="Alerts"
          value={(data?.stats?.low_stock_count || 0) + (data?.stats?.expiring_count || 0)}
          icon={AlertTriangle}
          color="text-orange-600 bg-orange-50"
          description="Low stock + expiring"
        />
      </div>

      {/* Revenue summary */}
      {data?.stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Completed Reservations</p>
              <p className="text-2xl font-bold mt-1">{data.stats.completed_reservations || 0}</p>
              <p className="text-xs text-muted-foreground">Last {period} days</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Revenue</p>
              <p className="text-2xl font-bold mt-1 text-green-600">{formatCurrency(data.stats.revenue || 0)}</p>
              <p className="text-xs text-muted-foreground">Last {period} days</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Prescriptions Dispensed</p>
              <p className="text-2xl font-bold mt-1">{data.stats.dispensed_prescriptions || 0}</p>
              <p className="text-xs text-muted-foreground">Last {period} days</p>
            </CardContent>
          </Card>
        </div>
      )}

      {data?.top_medicines?.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Top Selling Medicines</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={data.top_medicines} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" angle={-35} textAnchor="end" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip formatter={(v: any) => [v, 'Units Sold']} />
                <Bar dataKey="total_sold" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <TrendingUp className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>No sales data yet. Complete some reservations to see analytics.</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
