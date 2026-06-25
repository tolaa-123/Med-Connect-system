'use client'
import { useEffect, useState } from 'react'
import { appointmentsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar, Loader2, Plus, XCircle } from 'lucide-react'
import { formatDate, formatCurrency, formatTime, getStatusColor } from '@/lib/utils'
import Link from 'next/link'
import { toast } from 'sonner'

export default function PatientAppointmentsPage() {
  const [appointments, setAppointments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const load = () => {
    appointmentsApi.list().then(({ data }) => setAppointments(data.data)).catch(() => {}).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const cancel = async (id: string) => {
    if (!confirm('Cancel this appointment?')) return
    try {
      await appointmentsApi.updateStatus(id, 'cancelled')
      toast.success('Appointment cancelled')
      load()
    } catch { toast.error('Failed to cancel') }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">My Appointments</h2>
        <Button asChild><Link href="/doctors"><Plus className="h-4 w-4 mr-2" />Book Appointment</Link></Button>
      </div>
      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && appointments.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Calendar className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No appointments yet</p>
          <Button className="mt-4" asChild><Link href="/doctors">Find a Doctor</Link></Button>
        </div>
      )}
      <div className="space-y-3">
        {appointments.map((apt) => (
          <Card key={apt.id}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-semibold">#{apt.appointment_number}</span>
                  <Badge className={getStatusColor(apt.status)}>{apt.status}</Badge>
                </div>
                <p className="text-sm font-medium">Dr. {apt.doctor_first} {apt.doctor_last}</p>
                <p className="text-sm text-muted-foreground">{apt.specialization} · {apt.clinic_name}</p>
                <p className="text-sm text-muted-foreground">{formatDate(apt.appointment_date)} at {formatTime(apt.appointment_time)}</p>
                <p className="text-sm text-muted-foreground">Reason: {apt.reason}</p>
                {apt.consultation_fee > 0 && <p className="text-sm font-medium text-primary">{formatCurrency(apt.consultation_fee)}</p>}
              </div>
              {apt.status === 'scheduled' && (
                <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" onClick={() => cancel(apt.id)}>
                  <XCircle className="h-4 w-4 mr-1" />Cancel
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}


