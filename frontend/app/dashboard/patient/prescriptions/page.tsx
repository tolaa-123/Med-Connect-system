'use client'
import { useEffect, useState } from 'react'
import { prescriptionsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FileText, Eye, Loader2, Upload } from 'lucide-react'
import { formatDate, getStatusColor } from '@/lib/utils'
import Link from 'next/link'

export default function PatientPrescriptionsPage() {
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    prescriptionsApi.list().then(({ data }) => setPrescriptions(data.data)).catch(() => {}).finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">My Prescriptions</h2>
        <Button variant="outline" className="gap-2" asChild>
          <Link href="/dashboard/patient/prescriptions/upload">
            <Upload className="h-4 w-4" /> Upload Prescription
          </Link>
        </Button>
      </div>
      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && prescriptions.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No prescriptions yet</p>
        </div>
      )}
      <div className="space-y-3">
        {prescriptions.map((rx) => (
          <Card key={rx.id}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="h-4 w-4 text-primary" />
                  <span className="font-semibold">#{rx.prescription_number}</span>
                  <Badge className={getStatusColor(rx.status)}>{rx.status.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">Dr. {rx.doctor_first} {rx.doctor_last}</p>
                {rx.diagnosis && <p className="text-sm text-muted-foreground">Diagnosis: {rx.diagnosis}</p>}
                <p className="text-xs text-muted-foreground mt-1">Issued: {formatDate(rx.created_at)} · Valid until: {rx.valid_until ? formatDate(rx.valid_until) : 'N/A'}</p>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link href={`/dashboard/patient/prescriptions/${rx.id}`}><Eye className="h-4 w-4 mr-1" />View</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

