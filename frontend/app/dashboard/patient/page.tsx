'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { appointmentsApi, reservationsApi, prescriptionsApi, notificationsApi } from '@/lib/api'
import StatCard from '@/components/dashboard/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar, ShoppingBag, FileText, Bell, Search, Stethoscope } from 'lucide-react'
import { formatDate, formatTime, getStatusColor } from '@/lib/utils'
import Link from 'next/link'

export default function PatientDashboard() {
  const { user } = useAuth()
  const [appointments, setAppointments] = useState<any[]>([])
  const [reservations, setReservations] = useState<any[]>([])
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    Promise.all([
      appointmentsApi.list(),
      reservationsApi.list(),
      prescriptionsApi.list(),
      notificationsApi.list(),
    ]).then(([a, r, p, n]) => {
      setAppointments(a.data.data.slice(0, 3))
      setReservations(r.data.data.slice(0, 3))
      setPrescriptions(p.data.data.slice(0, 3))
      setUnread(n.data.unread_count)
    }).catch(() => {})
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Welcome back, {user?.first_name}</h2>
        <p className="text-muted-foreground">Here's your health overview</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Appointments" value={appointments.length} icon={Calendar} color="text-blue-600 bg-blue-50" />
        <StatCard title="Reservations" value={reservations.length} icon={ShoppingBag} color="text-green-600 bg-green-50" />
        <StatCard title="Prescriptions" value={prescriptions.length} icon={FileText} color="text-purple-600 bg-purple-50" />
        <StatCard title="Notifications" value={unread} icon={Bell} color="text-orange-600 bg-orange-50" description="Unread" />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Button variant="outline" className="h-auto py-4 flex-col gap-2" asChild>
          <Link href="/find-medicine">
            <Search className="h-5 w-5 text-primary" />
            <span className="text-xs">Find Medicine</span>
          </Link>
        </Button>
        <Button variant="outline" className="h-auto py-4 flex-col gap-2" asChild>
          <Link href="/doctors">
            <Stethoscope className="h-5 w-5 text-primary" />
            <span className="text-xs">Book Doctor</span>
          </Link>
        </Button>
        <Button variant="outline" className="h-auto py-4 flex-col gap-2" asChild>
          <Link href="/dashboard/patient/prescriptions">
            <FileText className="h-5 w-5 text-primary" />
            <span className="text-xs">Prescriptions</span>
          </Link>
        </Button>
        <Button variant="outline" className="h-auto py-4 flex-col gap-2" asChild>
          <Link href="/dashboard/patient/reservations">
            <ShoppingBag className="h-5 w-5 text-primary" />
            <span className="text-xs">Reservations</span>
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Appointments */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Recent Appointments</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/patient/appointments">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {appointments.length === 0 && <p className="text-sm text-muted-foreground">No appointments yet</p>}
            {appointments.map((apt) => (
              <div key={apt.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">Dr. {apt.doctor_last}</p>
                  <p className="text-xs text-muted-foreground">{apt.specialization}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(apt.appointment_date)} at {formatTime(apt.appointment_time)}</p>
                </div>
                <Badge className={getStatusColor(apt.status)}>{apt.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recent Prescriptions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Recent Prescriptions</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/patient/prescriptions">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {prescriptions.length === 0 && <p className="text-sm text-muted-foreground">No prescriptions yet</p>}
            {prescriptions.map((rx) => (
              <div key={rx.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">#{rx.prescription_number}</p>
                  <p className="text-xs text-muted-foreground">Dr. {rx.doctor_first} {rx.doctor_last}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(rx.created_at)}</p>
                </div>
                <Badge className={getStatusColor(rx.status)}>{rx.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}


