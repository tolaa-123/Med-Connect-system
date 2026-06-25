'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { appointmentsApi, prescriptionsApi, doctorsApi } from '@/lib/api'
import StatCard from '@/components/dashboard/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar, FileText, Users, Plus, AlertCircle } from 'lucide-react'
import { formatDate, formatTime, getStatusColor } from '@/lib/utils'
import Link from 'next/link'
import { toast } from 'sonner'

export default function DoctorDashboard() {
  const { user } = useAuth()
  const [appointments, setAppointments] = useState<any[]>([])
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [patients, setPatients] = useState<any[]>([])
  const [profile, setProfile] = useState<any>(null)

  useEffect(() => {
    Promise.all([
      appointmentsApi.list(),
      prescriptionsApi.list(),
      doctorsApi.myPatients(),
      doctorsApi.myProfile().catch(() => ({ data: { data: null } })),
    ]).then(([a, p, pts, prof]) => {
      setAppointments(a.data.data)
      setPrescriptions(p.data.data)
      setPatients(pts.data.data)
      setProfile(prof.data.data)
    }).catch(() => {
      toast.error('Failed to load doctor dashboard data')
    })
  }, [])

  const todayApts = appointments.filter(a => {
    const today = new Date().toISOString().split('T')[0]
    return a.appointment_date === today
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Dr. {user?.first_name} {user?.last_name}</h2>
          <p className="text-muted-foreground">{profile?.specialization || 'Complete your profile'}</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/doctor/prescriptions/new">
            <Plus className="h-4 w-4 mr-2" /> New Prescription
          </Link>
        </Button>
      </div>

      {!profile && (
        <div className="flex items-center gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Complete your profile</p>
            <p className="text-sm">Add your license number and specialization to get verified.</p>
          </div>
          <Button size="sm" variant="outline" asChild className="ml-auto shrink-0">
            <Link href="/dashboard/doctor/profile">Complete Profile</Link>
          </Button>
        </div>
      )}

      {profile && profile.verification_status === 'pending' && (
        <div className="flex items-center gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Account pending verification</p>
            <p className="text-sm">Our team is reviewing your medical license. You'll be notified once verified (1-2 business days).</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Today's Appointments" value={todayApts.length} icon={Calendar} color="text-blue-600 bg-blue-50" />
        <StatCard title="Total Patients" value={patients.length} icon={Users} color="text-green-600 bg-green-50" />
        <StatCard title="Prescriptions Issued" value={prescriptions.length} icon={FileText} color="text-purple-600 bg-purple-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Today's Appointments</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/doctor/appointments">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {todayApts.length === 0 && <p className="text-sm text-muted-foreground">No appointments today</p>}
            {todayApts.map((apt) => (
              <div key={apt.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">{apt.patient_first} {apt.patient_last}</p>
                  <p className="text-xs text-muted-foreground">{formatTime(apt.appointment_time)} — {apt.reason}</p>
                </div>
                <Badge className={getStatusColor(apt.status)}>{apt.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Recent Prescriptions</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/doctor/prescriptions">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {prescriptions.slice(0, 5).map((rx) => (
              <div key={rx.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div>
                  <p className="text-sm font-medium">#{rx.prescription_number}</p>
                  <p className="text-xs text-muted-foreground">{rx.patient_first} {rx.patient_last}</p>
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


