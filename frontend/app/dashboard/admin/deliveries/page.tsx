'use client'

import { useEffect, useState } from 'react'
import { deliveriesApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { getStatusColor, formatCurrency, formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminDeliveriesPage() {
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    deliveriesApi.list()
      .then((res) => setOrders(res.data.data || []))
      .catch((error: any) => toast.error(error?.response?.data?.message || 'Failed to load deliveries'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Delivery Monitoring</h2>
        <p className="text-muted-foreground">Platform-wide view of all delivery orders.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Delivery Orders</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No delivery orders yet.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div key={order.id} className="border rounded-lg p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="font-medium">{order.order_number}</p>
                    <p className="text-xs text-muted-foreground">{order.pharmacy_name} • Reservation {order.reservation_number}</p>
                    <p className="text-xs text-muted-foreground">Patient: {order.patient_first_name} {order.patient_last_name}</p>
                    <p className="text-xs text-muted-foreground">Requested: {formatDateTime(order.requested_at)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold">{formatCurrency(order.fee_amount)}</span>
                    <Badge className={getStatusColor(order.status)}>{order.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
