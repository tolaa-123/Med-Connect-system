'use client'
import { useEffect, useState } from 'react'
import { appointmentsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Calendar, Loader2, CheckCircle, XCircle, RotateCw, Clock3 } from 'lucide-react'
import { formatDate, formatTime, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function DoctorAppointmentsPage() {
  const [appointments, setAppointments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming' | 'date'>('today')
  const [calendarDate, setCalendarDate] = useState(new Date().toISOString().split('T')[0])
  const [rescheduleModal, setRescheduleModal] = useState<{ id: string; number: string } | null>(null)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleTime, setRescheduleTime] = useState('')

  const load = () => {
    appointmentsApi.list()
      .then(({ data }) => setAppointments(data.data))
      .catch(() => toast.error('Failed to load appointments'))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const updateStatus = async (id: string, status: string) => {
    try {
      await appointmentsApi.updateStatus(id, status)
      toast.success(`Appointment ${status.replace(/_/g, ' ')}`)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update')
    }
  }

  const reschedule = async () => {
    if (!rescheduleModal) return
    if (!rescheduleDate || !rescheduleTime) {
      toast.error('Please select both date and time')
      return
    }
    try {
      await appointmentsApi.reschedule(rescheduleModal.id, {
        appointment_date: rescheduleDate,
        appointment_time: rescheduleTime,
      })
      toast.success('Appointment rescheduled')
      setRescheduleModal(null)
      setRescheduleDate('')
      setRescheduleTime('')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reschedule')
    }
  }

  const today = new Date().toISOString().split('T')[0]
  const filtered = appointments.filter(a => {
    if (filter === 'today') return a.appointment_date === today
    if (filter === 'date') return a.appointment_date === calendarDate
    if (filter === 'upcoming') return a.appointment_date > today && a.status !== 'cancelled'
    return true
  })

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Appointments</h2>

      {rescheduleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-sm mx-4">
            <CardContent className="p-6 space-y-4">
              <h3 className="font-semibold">Reschedule #{rescheduleModal.number}</h3>
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium mb-1 block">New Date</label>
                  <Input type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">New Time</label>
                  <Input type="time" step="1800" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} />
                </div>
              </div>
              <div className="flex gap-3">
                <Button className="flex-1" onClick={reschedule}>Save</Button>
                <Button variant="outline" className="flex-1" onClick={() => setRescheduleModal(null)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex gap-2">
        {(['today', 'date', 'upcoming', 'all'] as const).map(f => (
          <Button key={f} size="sm" variant={filter === f ? 'default' : 'outline'} onClick={() => setFilter(f)} className="capitalize">{f}</Button>
        ))}
      </div>
      {filter === 'date' && (
        <div className="max-w-xs">
          <Input type="date" value={calendarDate} onChange={(e) => setCalendarDate(e.target.value)} />
        </div>
      )}
      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Calendar className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No appointments for this filter</p>
        </div>
      )}
      <div className="space-y-3">
        {filtered.map((apt) => (
          <Card key={apt.id}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-semibold">#{apt.appointment_number}</span>
                  <Badge className={getStatusColor(apt.status)}>{apt.status}</Badge>
                </div>
                <p className="text-sm font-medium">{apt.patient_first} {apt.patient_last}</p>
                <p className="text-sm text-muted-foreground">{apt.patient_phone}</p>
                <p className="text-sm text-muted-foreground">{formatDate(apt.appointment_date)} at {formatTime(apt.appointment_time)}</p>
                <p className="text-sm text-muted-foreground">Reason: {apt.reason}</p>
              </div>
              {!['completed', 'cancelled', 'no_show'].includes(apt.status) && (
                <div className="flex flex-col gap-2">
                  {apt.status === 'scheduled' && (
                    <Button size="sm" className="gap-1" onClick={() => updateStatus(apt.id, 'confirmed')}>
                      <Clock3 className="h-3 w-3" />Confirm
                    </Button>
                  )}
                  <Button size="sm" className="gap-1 bg-green-600 hover:bg-green-700" onClick={() => updateStatus(apt.id, 'completed')}>
                    <CheckCircle className="h-3 w-3" />Complete
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => updateStatus(apt.id, 'no_show')}>
                    <XCircle className="h-3 w-3" />No Show
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    onClick={() => {
                      setRescheduleModal({ id: apt.id, number: apt.appointment_number })
                      setRescheduleDate(apt.appointment_date?.split('T')[0] || '')
                      setRescheduleTime(apt.appointment_time?.slice(0, 5) || '')
                    }}
                  >
                    <RotateCw className="h-3 w-3" />Reschedule
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1 text-red-600 border-red-200" onClick={() => updateStatus(apt.id, 'cancelled')}>
                    <XCircle className="h-3 w-3" />Cancel
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}



