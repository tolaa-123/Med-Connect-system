'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { doctorsApi, appointmentsApi, reviewsApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { MapPin, Clock, Star, Calendar, Stethoscope, Loader2, ChevronLeft } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'sonner'

export default function DoctorDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const [doctor, setDoctor] = useState<any>(null)
  const [slots, setSlots] = useState<any[]>([])
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedTime, setSelectedTime] = useState('')
  const [reason, setReason] = useState('')
  const [booking, setBooking] = useState(false)
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [reviews, setReviews] = useState<any[]>([])
  const [reviewStats, setReviewStats] = useState<any>(null)
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' })
  const [submittingReview, setSubmittingReview] = useState(false)

  useEffect(() => {
    doctorsApi.get(id).then(({ data }) => setDoctor(data.data)).catch(() => router.push('/doctors'))
    reviewsApi.forDoctor(id).then(({ data }) => { setReviews(data.data); setReviewStats(data.stats) }).catch(() => {})
  }, [id])

  const submitReview = async () => {
    if (!user) { router.push('/login'); return }
    setSubmittingReview(true)
    try {
      await reviewsApi.reviewDoctor(id, reviewForm)
      toast.success('Review submitted!')
      const { data } = await reviewsApi.forDoctor(id)
      setReviews(data.data); setReviewStats(data.stats)
      setReviewForm({ rating: 5, comment: '' })
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit review')
    } finally { setSubmittingReview(false) }
  }

  const loadSlots = async (date: string) => {
    setSelectedDate(date)
    setSelectedTime('')
    setLoadingSlots(true)
    try {
      const { data } = await appointmentsApi.slots(id, date)
      setSlots(data.data)
    } finally {
      setLoadingSlots(false)
    }
  }

  const handleBook = async () => {
    if (!user) { router.push('/login'); return }
    if (!selectedDate || !selectedTime || !reason) { toast.error('Please select date, time and enter reason'); return }
    setBooking(true)
    try {
      await appointmentsApi.book({ doctor_id: id, appointment_date: selectedDate, appointment_time: selectedTime, reason })
      toast.success('Appointment booked successfully!')
      router.push('/dashboard/patient/appointments')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Booking failed')
    } finally {
      setBooking(false)
    }
  }

  // Generate next 7 days
  const nextDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() + i + 1)
    return d.toISOString().split('T')[0]
  })

  if (!doctor) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  )

  return (
    <div className="container py-8 max-w-4xl">
      <Button variant="ghost" className="mb-6 gap-2" onClick={() => router.back()}>
        <ChevronLeft className="h-4 w-4" /> Back
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Doctor Info */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary shrink-0">
                  {doctor.first_name?.[0]}{doctor.last_name?.[0]}
                </div>
                <div className="flex-1">
                  <h1 className="text-2xl font-bold">Dr. {doctor.first_name} {doctor.last_name}</h1>
                  <p className="text-primary font-medium">{doctor.specialization}</p>
                  {doctor.qualification && <p className="text-sm text-muted-foreground">{doctor.qualification}</p>}
                  <div className="flex flex-wrap gap-3 mt-3 text-sm text-muted-foreground">
                    {doctor.city && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{doctor.city}</span>}
                    {doctor.years_of_experience > 0 && <span>{doctor.years_of_experience} years experience</span>}
                    {doctor.rating > 0 && <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{doctor.rating} ({doctor.total_reviews})</span>}
                  </div>
                </div>
                <Badge variant={doctor.is_available ? 'success' : 'secondary'}>
                  {doctor.is_available ? 'Available' : 'Unavailable'}
                </Badge>
              </div>
              {doctor.bio && <p className="mt-4 text-muted-foreground text-sm leading-relaxed">{doctor.bio}</p>}
            </CardContent>
          </Card>

          {doctor.clinic_name && (
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-sm">
                  <Stethoscope className="h-4 w-4 text-primary" />
                  <span className="font-medium">{doctor.clinic_name}</span>
                  {doctor.clinic_address && <span className="text-muted-foreground">— {doctor.clinic_address}</span>}
                </div>
              </CardContent>
            </Card>
          )}

          {doctor.available_days?.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">Availability</CardTitle></CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2 mb-2">
                  {doctor.available_days.map((d: string) => (
                    <Badge key={d} variant="secondary" className="capitalize">{d}</Badge>
                  ))}
                </div>
                {doctor.available_from && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />{doctor.available_from} – {doctor.available_to}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Booking Panel */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Calendar className="h-4 w-4" />Book Appointment</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-sm font-medium mb-1">Consultation Fee</p>
                <p className="text-xl font-bold text-primary">{formatCurrency(doctor.consultation_fee)}</p>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Select Date</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {nextDays.map((d) => (
                    <button
                      key={d}
                      onClick={() => loadSlots(d)}
                      className={`p-2 rounded-lg border text-xs text-center transition-all ${selectedDate === d ? 'border-primary bg-primary/5 text-primary font-medium' : 'hover:border-gray-300'}`}
                    >
                      {new Date(d).toLocaleDateString('en-ET', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </button>
                  ))}
                </div>
              </div>

              {selectedDate && (
                <div>
                  <label className="text-sm font-medium mb-2 block">Select Time</label>
                  {loadingSlots ? (
                    <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                      {slots.map((slot) => (
                        <button
                          key={slot.time}
                          disabled={!slot.available}
                          onClick={() => setSelectedTime(slot.time)}
                          className={`p-1.5 rounded border text-xs transition-all ${!slot.available ? 'opacity-40 cursor-not-allowed bg-gray-50' : selectedTime === slot.time ? 'border-primary bg-primary/5 text-primary font-medium' : 'hover:border-gray-300'}`}
                        >
                          {slot.time}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-sm font-medium mb-1 block">Reason for Visit</label>
                <textarea
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px]"
                  placeholder="Describe your symptoms or reason..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              <Button className="w-full" onClick={handleBook} disabled={booking || !selectedDate || !selectedTime || !reason}>
                {booking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {user ? 'Book Appointment' : 'Login to Book'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reviews Section */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
              Patient Reviews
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
              <p className="text-xs text-muted-foreground">Only patients with completed appointments can review</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
