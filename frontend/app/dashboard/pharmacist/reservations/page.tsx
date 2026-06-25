'use client'
import { useEffect, useState } from 'react'
import { reservationsApi, paymentsApi } from '@/lib/api'
import { pharmaciesApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ShoppingBag, Loader2, CheckCircle, Package, XCircle, CreditCard } from 'lucide-react'
import { formatDate, formatCurrency, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'
import Link from 'next/link'

const FILTERS = ['pending', 'confirmed', 'ready_for_pickup', 'completed', 'rejected', 'expired', 'all'] as const
type Filter = typeof FILTERS[number]

export default function PharmacistReservationsPage() {
  const [reservations, setReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [hasPharmacy, setHasPharmacy] = useState(true)
  const [filter, setFilter] = useState<Filter>('pending')
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [rejectModal, setRejectModal] = useState<{ id: string; number: string } | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const ph = await pharmaciesApi.myPharmacy().catch(() => ({ data: { data: null } }))
      const pharmacy = ph.data?.data || null
      setHasPharmacy(!!pharmacy)

      if (!pharmacy) {
        setReservations([])
        return
      }

      const result = await reservationsApi.list({
        status: filter,
        search: search || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      }).catch(() => ({ data: { data: [] } }))
      setReservations(result.data?.data || [])
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void load() }, [filter, search, startDate, endDate])

  const updateStatus = async (id: string, status: string) => {
    try {
      await reservationsApi.updateStatus(id, status)
      toast.success(`Reservation ${status.replace(/_/g, ' ')}`)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update')
    }
  }

  const handleReject = async () => {
    if (!rejectModal) return
    try {
      await reservationsApi.reject(rejectModal.id, rejectReason)
      toast.success('Reservation rejected')
      setRejectModal(null)
      setRejectReason('')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reject')
    }
  }

  const markPaid = async (id: string) => {
    try {
      await paymentsApi.manual({ reservation_id: id, method: 'pay_at_pharmacy' })
      toast.success('Payment recorded')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to record payment')
    }
  }

  const filtered = reservations

  const paymentBadge = (r: any) => {
    if (r.payment_status === 'completed' && r.payment_method === 'pay_at_pharmacy') {
      return <Badge className="bg-emerald-100 text-emerald-700 text-xs"><CreditCard className="h-3 w-3 mr-1" />Cash Paid</Badge>
    }
    if (r.payment_status === 'completed') {
      return <Badge className="bg-green-100 text-green-700 text-xs"><CreditCard className="h-3 w-3 mr-1" />Paid Online</Badge>
    }
    if (r.payment_status === 'pending' && r.payment_method === 'pay_at_pharmacy') {
      return <Badge variant="outline" className="text-xs text-amber-700 border-amber-300">Cash Pending</Badge>
    }
    if (r.payment_status === 'failed') {
      return <Badge variant="destructive" className="text-xs">Failed Payment</Badge>
    }
    return <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">Unpaid</Badge>
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Reservations</h2>

      {!loading && !hasPharmacy && (
        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Register your pharmacy first</p>
              <p className="text-sm text-muted-foreground">You need a linked pharmacy account to manage reservations.</p>
            </div>
            <Button asChild>
              <Link href="/dashboard/pharmacist/pharmacy">Register Pharmacy</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Reject modal */}
      {rejectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-sm mx-4">
            <CardContent className="p-6 space-y-4">
              <h3 className="font-semibold">Reject Reservation #{rejectModal.number}</h3>
              <div>
                <label className="text-sm font-medium mb-1 block">Reason (optional)</label>
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Out of stock, prescription invalid..."
                />
              </div>
              <div className="flex gap-3">
                <Button variant="destructive" className="flex-1" onClick={handleReject}>Reject</Button>
                <Button variant="outline" className="flex-1" onClick={() => { setRejectModal(null); setRejectReason('') }}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(f => (
          <Button key={f} size="sm" variant={filter === f ? 'default' : 'outline'} onClick={() => setFilter(f)} className="capitalize">
            {f.replace(/_/g, ' ')}
            {f !== 'all' && (
              <span className="ml-1.5 bg-white/20 rounded-full px-1.5 text-xs">
                {reservations.filter(r => r.status === f).length}
              </span>
            )}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reservation #, patient phone or name"
        />
        <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && hasPharmacy && filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <ShoppingBag className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No reservations</p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-4 flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="font-semibold">#{r.reservation_number}</span>
                  <Badge className={getStatusColor(r.status)}>{r.status.replace(/_/g, ' ')}</Badge>
                  {/* Payment badge */}
                  {paymentBadge(r)}
                </div>
                <p className="text-sm font-medium">{r.first_name} {r.last_name}</p>
                <p className="text-sm text-muted-foreground">{r.phone}</p>
                <p className="text-sm text-muted-foreground">{formatDate(r.created_at)}</p>
                {r.pickup_date && <p className="text-sm text-muted-foreground">Pickup: {formatDate(r.pickup_date)}</p>}
                {r.rejection_reason && (
                  <p className="text-xs text-red-600 mt-1">Reason: {r.rejection_reason}</p>
                )}
                <p className="text-base font-semibold text-primary mt-1">{formatCurrency(r.total_amount)}</p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                {r.status === 'pending' && (
                  <>
                    <Button size="sm" className="gap-1 bg-green-600 hover:bg-green-700" onClick={() => updateStatus(r.id, 'confirmed')}>
                      <CheckCircle className="h-3 w-3" />Confirm
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1 text-red-600 border-red-300 hover:bg-red-50"
                      onClick={() => setRejectModal({ id: r.id, number: r.reservation_number })}>
                      <XCircle className="h-3 w-3" />Reject
                    </Button>
                  </>
                )}
                {r.status === 'confirmed' && (
                  <Button size="sm" className="gap-1" onClick={() => updateStatus(r.id, 'ready_for_pickup')}>
                    <Package className="h-3 w-3" />Ready
                  </Button>
                )}
                {r.status === 'ready_for_pickup' && (
                  <>
                    {r.payment_status !== 'completed' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                        onClick={() => markPaid(r.id)}
                      >
                        <CreditCard className="h-3 w-3" />Mark Paid
                      </Button>
                    )}
                    <Button
                      size="sm"
                      className="gap-1 bg-green-600 hover:bg-green-700"
                      onClick={() => updateStatus(r.id, 'completed')}
                      disabled={r.payment_status !== 'completed'}
                      title={r.payment_status !== 'completed' ? 'Payment required before completing' : ''}
                    >
                      <CheckCircle className="h-3 w-3" />Complete
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
