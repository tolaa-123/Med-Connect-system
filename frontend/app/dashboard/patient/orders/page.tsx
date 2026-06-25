'use client'

import { useEffect, useMemo, useState } from 'react'
import { deliveriesApi, reservationsApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getStatusColor, formatCurrency, formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

export default function PatientOrdersPage() {
  const [reservations, setReservations] = useState<any[]>([])
  const [deliveries, setDeliveries] = useState<any[]>([])
  const [selectedReservationId, setSelectedReservationId] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryPhone, setDeliveryPhone] = useState('')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const refresh = async () => {
    try {
      const [r, d] = await Promise.all([reservationsApi.list(), deliveriesApi.list()])
      setReservations(r.data.data || [])
      setDeliveries(d.data.data || [])
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to load order data')
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const deliveryEligibleReservations = useMemo(() => {
    const withNoDelivery = new Set(deliveries.map((d) => d.reservation_id))
    return reservations.filter((r) => ['confirmed', 'ready_for_pickup'].includes(r.status) && !withNoDelivery.has(r.id))
  }, [reservations, deliveries])

  const submitDelivery = async () => {
    if (!selectedReservationId || !deliveryAddress || !deliveryPhone) {
      toast.error('Reservation, address, and phone are required')
      return
    }

    setSubmitting(true)
    try {
      await deliveriesApi.request({
        reservation_id: selectedReservationId,
        delivery_address: deliveryAddress,
        delivery_phone: deliveryPhone,
        delivery_note: deliveryNote || undefined,
      })
      toast.success('Delivery request created')
      setSelectedReservationId('')
      setDeliveryAddress('')
      setDeliveryPhone('')
      setDeliveryNote('')
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to create delivery request')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Delivery Orders</h2>
        <p className="text-muted-foreground">Request home delivery for confirmed reservations and track status.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Request New Delivery</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium block mb-1">Reservation</label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={selectedReservationId}
              onChange={(e) => setSelectedReservationId(e.target.value)}
            >
              <option value="">Select reservation</option>
              {deliveryEligibleReservations.map((r) => (
                <option key={r.id} value={r.id}>{r.reservation_number} - {r.pharmacy_name} ({formatCurrency(r.total_amount)})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Delivery address</label>
            <Input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Street, area, landmark" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Phone (+251XXXXXXXXX)</label>
            <Input value={deliveryPhone} onChange={(e) => setDeliveryPhone(e.target.value)} placeholder="+2519..." />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Note (optional)</label>
            <textarea
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[90px]"
              value={deliveryNote}
              onChange={(e) => setDeliveryNote(e.target.value)}
            />
          </div>
          <Button onClick={submitDelivery} disabled={submitting || deliveryEligibleReservations.length === 0}>
            {submitting ? 'Submitting...' : 'Request Delivery'}
          </Button>
          {deliveryEligibleReservations.length === 0 && (
            <p className="text-sm text-muted-foreground">No eligible reservations. Only confirmed/ready reservations can request delivery.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>My Delivery Orders</CardTitle></CardHeader>
        <CardContent>
          {deliveries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No delivery orders yet.</p>
          ) : (
            <div className="space-y-3">
              {deliveries.map((d) => (
                <div key={d.id} className="border rounded-lg p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="font-medium">{d.order_number}</p>
                    <p className="text-xs text-muted-foreground">Reservation: {d.reservation_number}</p>
                    <p className="text-xs text-muted-foreground">Pharmacy: {d.pharmacy_name}</p>
                    <p className="text-xs text-muted-foreground">Requested: {formatDateTime(d.requested_at)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold">{formatCurrency(d.fee_amount)}</span>
                    <Badge className={getStatusColor(d.status)}>{d.status}</Badge>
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
