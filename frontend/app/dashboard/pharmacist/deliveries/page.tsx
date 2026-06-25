'use client'

import { useEffect, useState } from 'react'
import { deliveriesApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getStatusColor, formatCurrency, formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

const statusFlow = ['accepted', 'picked_up', 'in_transit', 'delivered'] as const

export default function PharmacistDeliveriesPage() {
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState<string | null>(null)

  const refresh = async () => {
    setLoading(true)
    try {
      const res = await deliveriesApi.list()
      setOrders(res.data.data || [])
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to load deliveries')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const updateStatus = async (id: string, status: 'accepted' | 'picked_up' | 'in_transit' | 'delivered') => {
    setProcessingId(id)
    try {
      await deliveriesApi.updateStatus(id, status)
      toast.success(`Delivery marked ${status.replace('_', ' ')}`)
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not update delivery')
    } finally {
      setProcessingId(null)
    }
  }

  const getNextStatus = (status: string) => {
    const idx = statusFlow.indexOf(status as any)
    if (idx === -1) return 'accepted'
    return statusFlow[idx + 1] || null
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Delivery Orders</h2>
        <p className="text-muted-foreground">Track and update patient delivery progress.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Deliveries</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No delivery orders found.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const nextStatus = getNextStatus(order.status)
                return (
                  <div key={order.id} className="border rounded-lg p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                    <div>
                      <p className="font-medium">{order.order_number}</p>
                      <p className="text-xs text-muted-foreground">Reservation: {order.reservation_number}</p>
                      <p className="text-xs text-muted-foreground">{order.patient_first_name} {order.patient_last_name}</p>
                      <p className="text-xs text-muted-foreground">Requested: {formatDateTime(order.requested_at)}</p>
                      <p className="text-xs text-muted-foreground">Fee: {formatCurrency(order.fee_amount)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={getStatusColor(order.status)}>{order.status}</Badge>
                      {nextStatus && !['delivered', 'cancelled', 'failed'].includes(order.status) && (
                        <Button size="sm" onClick={() => updateStatus(order.id, nextStatus as any)} disabled={processingId === order.id}>
                          {processingId === order.id ? 'Saving...' : `Mark ${nextStatus.replace('_', ' ')}`}
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
