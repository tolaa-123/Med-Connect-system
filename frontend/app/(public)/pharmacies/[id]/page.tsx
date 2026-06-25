'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { pharmaciesApi, reservationsApi, reviewsApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { MapPin, Phone, Clock, Star, Package, ShoppingCart, Loader2, ChevronLeft, Plus, Minus } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'sonner'
import dynamic from 'next/dynamic'

const PharmacyMap = dynamic(() => import('@/components/map/PharmacyMap'), { ssr: false })

export default function PharmacyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const [pharmacy, setPharmacy] = useState<any>(null)
  const [cart, setCart] = useState<Record<string, number>>({})
  const [reserving, setReserving] = useState(false)
  const [reviews, setReviews] = useState<any[]>([])
  const [reviewStats, setReviewStats] = useState<any>(null)
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' })
  const [submittingReview, setSubmittingReview] = useState(false)

  useEffect(() => {
    pharmaciesApi.get(id).then(({ data }) => setPharmacy(data.data)).catch(() => router.push('/pharmacies'))
    reviewsApi.forPharmacy(id).then(({ data }) => { setReviews(data.data); setReviewStats(data.stats) }).catch(() => {})
  }, [id])

  const submitReview = async () => {
    if (!user) { router.push('/login'); return }
    setSubmittingReview(true)
    try {
      await reviewsApi.reviewPharmacy(id, reviewForm)
      toast.success('Review submitted!')
      const { data } = await reviewsApi.forPharmacy(id)
      setReviews(data.data); setReviewStats(data.stats)
      setReviewForm({ rating: 5, comment: '' })
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit review')
    } finally { setSubmittingReview(false) }
  }

  const updateCart = (inventoryId: string, delta: number) => {
    setCart(prev => {
      const current = prev[inventoryId] || 0
      const next = Math.max(0, current + delta)
      if (next === 0) { const { [inventoryId]: _, ...rest } = prev; return rest }
      return { ...prev, [inventoryId]: next }
    })
  }

  const cartTotal = pharmacy?.inventory?.reduce((sum: number, item: any) => {
    return sum + (cart[item.id] || 0) * item.unit_price
  }, 0) || 0

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0)

  const handleReserve = async () => {
    if (!user) { router.push('/login'); return }
    if (cartCount === 0) { toast.error('Add items to cart first'); return }
    setReserving(true)
    try {
      const items = Object.entries(cart).map(([inventory_id, quantity]) => ({ inventory_id, quantity }))
      await reservationsApi.create({ pharmacy_id: id, items })
      toast.success('Reservation created! Check your dashboard.')
      router.push('/dashboard/patient/reservations')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Reservation failed')
    } finally {
      setReserving(false)
    }
  }

  if (!pharmacy) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  )

  return (
    <div className="container py-8 max-w-5xl">
      <Button variant="ghost" className="mb-6 gap-2" onClick={() => router.back()}>
        <ChevronLeft className="h-4 w-4" /> Back
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Pharmacy Info */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-2xl font-bold">{pharmacy.name}</h1>
                  <div className="flex items-center gap-1 text-muted-foreground mt-1">
                    <MapPin className="h-4 w-4" />
                    <span className="text-sm">{pharmacy.address}, {pharmacy.city}</span>
                  </div>
                </div>
                <Badge variant={pharmacy.is_open ? 'success' : 'destructive'} className="shrink-0">
                  {pharmacy.is_open ? 'Open Now' : 'Closed'}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                {pharmacy.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{pharmacy.phone}</span>}
                {pharmacy.opening_time && <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{pharmacy.opening_time} – {pharmacy.closing_time}</span>}
                {pharmacy.rating > 0 && <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{pharmacy.rating} ({pharmacy.total_reviews} reviews)</span>}
              </div>
              {pharmacy.description && <p className="mt-3 text-sm text-muted-foreground">{pharmacy.description}</p>}
            </CardContent>
          </Card>

          {/* Map */}
          {pharmacy.latitude && (
            <div className="h-48 rounded-xl overflow-hidden border">
              <PharmacyMap
                pharmacies={[pharmacy]}
                center={[pharmacy.latitude, pharmacy.longitude]}
              />
            </div>
          )}

          {/* Inventory */}
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Package className="h-4 w-4" />Available Medicines</CardTitle></CardHeader>
            <CardContent>
              {pharmacy.inventory?.length === 0 && (
                <p className="text-sm text-muted-foreground">No medicines listed</p>
              )}
              <div className="space-y-3">
                {pharmacy.inventory?.map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.dosage_form} {item.strength} · {item.quantity} in stock</p>
                      <p className="text-xs text-muted-foreground">Expires: {formatDate(item.expiration_date)}</p>
                    </div>
                    <div className="flex items-center gap-3 ml-4">
                      <span className="font-semibold text-primary text-sm">{formatCurrency(item.unit_price)}</span>
                      <div className="flex items-center gap-1">
                        <button onClick={() => updateCart(item.id, -1)} className="h-7 w-7 rounded-full border flex items-center justify-center hover:bg-gray-50 disabled:opacity-40" disabled={!cart[item.id]}>
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium">{cart[item.id] || 0}</span>
                        <button onClick={() => updateCart(item.id, 1)} className="h-7 w-7 rounded-full border flex items-center justify-center hover:bg-gray-50 disabled:opacity-40" disabled={(cart[item.id] || 0) >= item.quantity}>
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Cart */}
        <div>
          <Card className="sticky top-20">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><ShoppingCart className="h-4 w-4" />Your Cart</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {cartCount === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Add medicines to reserve</p>
              ) : (
                <>
                  <div className="space-y-2">
                    {pharmacy.inventory?.filter((item: any) => cart[item.id]).map((item: any) => (
                      <div key={item.id} className="flex justify-between text-sm">
                        <span className="truncate flex-1">{item.name} ×{cart[item.id]}</span>
                        <span className="font-medium ml-2">{formatCurrency(item.unit_price * cart[item.id])}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t pt-3 flex justify-between font-semibold">
                    <span>Total</span>
                    <span className="text-primary">{formatCurrency(cartTotal)}</span>
                  </div>
                </>
              )}
              <Button className="w-full" onClick={handleReserve} disabled={reserving || cartCount === 0}>
                {reserving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {user ? `Reserve (${cartCount} items)` : 'Login to Reserve'}
              </Button>
              <p className="text-xs text-muted-foreground text-center">Pay online or at the pharmacy</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reviews */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
              Customer Reviews
              {reviewStats?.total > 0 && (
                <span className="text-sm font-normal text-muted-foreground">
                  ({reviewStats.avg} avg · {reviewStats.total} reviews)
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {reviews.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet</p>}
            {reviews.map((r: any) => (
              <div key={r.id} className="border-b pb-3 last:border-0">
                <div className="flex items-center gap-2 mb-1">
                  <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                    {r.first_name?.[0]}{r.last_name?.[0]}
                  </div>
                  <span className="text-sm font-medium">{r.first_name} {r.last_name}</span>
                  <div className="flex">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`h-3 w-3 ${i < r.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-200'}`} />
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground ml-auto">{formatDate(r.created_at)}</span>
                </div>
                {r.comment && <p className="text-sm text-muted-foreground pl-9">{r.comment}</p>}
              </div>
            ))}
          </CardContent>
        </Card>

        {user?.role === 'patient' && (
          <Card>
            <CardHeader><CardTitle className="text-base">Leave a Review</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Rating</label>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map((star) => (
                    <button key={star} type="button" onClick={() => setReviewForm(f => ({ ...f, rating: star }))}>
                      <Star className={`h-6 w-6 transition-colors ${star <= reviewForm.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300 hover:text-yellow-300'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Comment (optional)</label>
                <textarea
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                  placeholder="Share your experience..."
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm(f => ({ ...f, comment: e.target.value }))}
                />
              </div>
              <Button onClick={submitReview} disabled={submittingReview} className="w-full">
                {submittingReview && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Review
              </Button>
              <p className="text-xs text-muted-foreground">Only patients with completed reservations can review</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
