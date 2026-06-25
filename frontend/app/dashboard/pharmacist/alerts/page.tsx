'use client'
import { useEffect, useState } from 'react'
import { inventoryApi } from '@/lib/api'
import { pharmaciesApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Clock, Package, Loader2, CheckCircle } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import { toast } from 'sonner'
import Link from 'next/link'

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [hasPharmacy, setHasPharmacy] = useState(true)
  const [resolving, setResolving] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const ph = await pharmaciesApi.myPharmacy().catch(() => ({ data: { data: null } }))
      const pharmacy = ph.data?.data || null
      setHasPharmacy(!!pharmacy)

      if (!pharmacy) {
        setAlerts({ expiring_soon: [], low_stock: [], total_alerts: 0 })
        return
      }

      const result = await inventoryApi.alerts().catch(() => ({ data: { data: { expiring_soon: [], low_stock: [], total_alerts: 0 } } }))
      setAlerts(result.data.data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const resolveExpiry = async (id: string) => {
    setResolving(id)
    try {
      await inventoryApi.resolveAlert(id, 'mark_unavailable')
      toast.success('Item marked unavailable')
      load()
    } catch {
      toast.error('Failed to resolve alert')
    } finally {
      setResolving(null)
    }
  }

  const acknowledgeLowStock = (id: string) => {
    setResolving(id)
    inventoryApi.resolveAlert(id, 'acknowledge')
      .then(() => {
        toast.info('Alert acknowledged. Please restock this item.')
        load()
      })
      .catch(() => toast.error('Failed to acknowledge alert'))
      .finally(() => setResolving(null))
  }

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h2 className="text-2xl font-bold">Inventory Alerts</h2>
        {alerts?.total_alerts > 0 && (
          <Badge variant="destructive">{alerts.total_alerts} alerts</Badge>
        )}
      </div>

      {!loading && !hasPharmacy && (
        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Register your pharmacy first</p>
              <p className="text-sm text-muted-foreground">You need a linked pharmacy account to see inventory alerts.</p>
            </div>
            <Button asChild>
              <Link href="/dashboard/pharmacist/pharmacy">Register Pharmacy</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {alerts?.total_alerts === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Package className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">All clear!</p>
          <p className="text-sm">No stock or expiry alerts at this time.</p>
        </div>
      )}

      {alerts?.low_stock?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2 text-red-600">
              <Package className="h-5 w-5" />Low Stock ({alerts.low_stock.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {alerts.low_stock.map((item: any) => (
              <div key={item.id} className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-100">
                <div>
                  <p className="font-medium text-sm">{item.name}</p>
                  {item.batch_number && <p className="text-xs text-muted-foreground">Batch: {item.batch_number}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <Badge variant="destructive">{item.quantity} left</Badge>
                    <p className="text-xs text-muted-foreground mt-1">Threshold: {item.low_stock_threshold}</p>
                  </div>
                  <Button size="sm" variant="outline" className="gap-1 border-red-300 text-red-700 hover:bg-red-100"
                    disabled={resolving === item.id}
                    onClick={() => acknowledgeLowStock(item.id)}>
                    <CheckCircle className="h-3 w-3" />Acknowledge
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {alerts?.expiring_soon?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2 text-orange-600">
              <Clock className="h-5 w-5" />Expiring Soon ({alerts.expiring_soon.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {alerts.expiring_soon.map((item: any) => (
              <div key={item.id} className="flex items-center justify-between p-3 bg-orange-50 rounded-lg border border-orange-100">
                <div>
                  <p className="font-medium text-sm">{item.name}</p>
                  {item.batch_number && <p className="text-xs text-muted-foreground">Batch: {item.batch_number}</p>}
                  <p className="text-xs text-muted-foreground">{item.quantity} units</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <Badge variant="warning">
                      {item.days_until_expiry <= 0 ? 'Expired' : `${item.days_until_expiry} days`}
                    </Badge>
                    <p className="text-xs text-muted-foreground mt-1">{formatDate(item.expiration_date)}</p>
                  </div>
                  <Button size="sm" variant="outline" className="gap-1 border-orange-300 text-orange-700 hover:bg-orange-100"
                    disabled={resolving === item.id}
                    onClick={() => resolveExpiry(item.id)}>
                    <CheckCircle className="h-3 w-3" />Mark Unavailable
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
