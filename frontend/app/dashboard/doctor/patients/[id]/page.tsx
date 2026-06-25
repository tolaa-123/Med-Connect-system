'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { doctorsApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Calendar, FileText, Loader2, User } from 'lucide-react'
import { formatDate, formatTime, getStatusColor } from '@/lib/utils'

export default function DoctorPatientHistoryPage() {
  const params = useParams<{ id: string }>()
  const patientId = params?.id

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)

  useEffect(() => {
    if (!patientId) return
    doctorsApi.patientHistory(patientId)
      .then(({ data }) => setData(data.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [patientId])

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  if (!data?.patient) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" asChild>
          <Link href="/dashboard/doctor/patients"><ArrowLeft className="h-4 w-4 mr-2" />Back</Link>
        </Button>
        <p className="text-sm text-muted-foreground">Patient history not found.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Button variant="ghost" className="mb-2" asChild>
            <Link href="/dashboard/doctor/patients"><ArrowLeft className="h-4 w-4 mr-2" />Back to Patients</Link>
          </Button>
          <h2 className="text-2xl font-bold">{data.patient.first_name} {data.patient.last_name}</h2>
          <p className="text-sm text-muted-foreground">{data.patient.email} · {data.patient.phone}</p>
        </div>
        <Button asChild>
          <Link href={`/dashboard/doctor/prescriptions/new?patient_id=${data.patient.id}`}>
            <FileText className="h-4 w-4 mr-2" />New Prescription
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Appointments</p>
            <p className="text-2xl font-bold">{data.appointments?.length || 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Prescriptions</p>
            <p className="text-2xl font-bold">{data.prescriptions?.length || 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Patient ID</p>
            <p className="text-sm font-medium truncate">{data.patient.id}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Calendar className="h-4 w-4" />Appointment History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(!data.appointments || data.appointments.length === 0) && (
            <p className="text-sm text-muted-foreground">No appointments yet.</p>
          )}
          {data.appointments?.map((a: any) => (
            <div key={a.id} className="flex items-center justify-between py-2 border-b last:border-0">
              <div>
                <p className="text-sm font-medium">#{a.appointment_number}</p>
                <p className="text-xs text-muted-foreground">{formatDate(a.appointment_date)} at {formatTime(a.appointment_time)}</p>
                {a.reason && <p className="text-xs text-muted-foreground">Reason: {a.reason}</p>}
              </div>
              <Badge className={getStatusColor(a.status)}>{a.status}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><User className="h-4 w-4" />Prescription History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(!data.prescriptions || data.prescriptions.length === 0) && (
            <p className="text-sm text-muted-foreground">No prescriptions yet.</p>
          )}
          {data.prescriptions?.map((rx: any) => (
            <div key={rx.id} className="flex items-center justify-between py-2 border-b last:border-0">
              <div>
                <p className="text-sm font-medium">#{rx.prescription_number}</p>
                <p className="text-xs text-muted-foreground">{formatDate(rx.created_at)}</p>
                {rx.diagnosis && <p className="text-xs text-muted-foreground">{rx.diagnosis}</p>}
              </div>
              <Badge className={getStatusColor(rx.status)}>{rx.status}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
