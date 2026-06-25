'use client'
import { useEffect, useState } from 'react'
import { reservationsApi, paymentsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ShoppingBag, Loader2, CreditCard, XCircle } from 'lucide-react'
import { formatDate, formatCurrency, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function PatientReservationsPage() {
  const [reservations, setReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState<string | null>(null)

  const load = () => {
    reservationsApi.list().then(({ data }) => setReservations(data.data)).catch(() => {}).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const handlePay = async (reservationId: string) => {
    setPaying(reservationId)
    try {
      const { data } = await paymentsApi.initiate({ type: 'reservation', reference_id: reservationId, method: 'chapa' })
      if (data.data.checkout_url) {
        window.location.href = data.data.checkout_url
      } else {
        toast.success('Payment initiated')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Payment failed')
    } finally {
      setPaying(null)
    }
  }

  const handleCancel = async (id: string) => {
    if (!confirm('Cancel this reservation?')) return
    try {
      await reservationsApi.updateStatus(id, 'cancelled')
      toast.success('Reservation cancelled')
      load()
    } catch { toast.error('Failed to cancel') }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">My Reservations</h2>
      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && reservations.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <ShoppingBag className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No reservations yet</p>
        </div>
      )}
      <div className="space-y-3">
        {reservations.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold">#{r.reservation_number}</span>
                    <Badge className={getStatusColor(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
                  </div>
                  <p className="text-sm font-medium">{r.pharmacy_name}</p>
                  <p className="text-sm text-muted-foreground">{r.pharmacy_phone}</p>
                  <p className="text-sm text-muted-foreground">Created: {formatDate(r.created_at)}</p>
                  {r.pickup_date && <p className="text-sm text-muted-foreground">Pickup: {formatDate(r.pickup_date)}</p>}
                  <p className="text-base font-semibold text-primary mt-1">{formatCurrency(r.total_amount)}</p>
                </div>
                <div className="flex flex-col gap-2">
                  {r.status === 'confirmed' && (
                    <Button size="sm" className="gap-1" onClick={() => handlePay(r.id)} disabled={paying === r.id}>
                      {paying === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CreditCard className="h-3 w-3" />}
                      Pay Now
                    </Button>
                  )}
                  {r.status === 'pending' && (
                    <Button size="sm" variant="outline" className="text-red-600 border-red-200" onClick={() => handleCancel(r.id)}>
                      <XCircle className="h-3 w-3 mr-1" />Cancel
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

