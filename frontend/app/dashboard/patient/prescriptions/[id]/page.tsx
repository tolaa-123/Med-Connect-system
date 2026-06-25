'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { prescriptionsApi, pharmaciesApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ChevronLeft, FileText, Pill, Send, Loader2, Download, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function PrescriptionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [rx, setRx] = useState<any>(null)
  const [pharmacies, setPharmacies] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    prescriptionsApi.get(id)
      .then(({ data }) => setRx(data.data))
      .catch(() => router.push('/dashboard/patient/prescriptions'))
      .finally(() => setLoading(false))
    pharmaciesApi.list({ limit: 100 }).then(({ data }) => setPharmacies(data.data))
  }, [id])

  if (loading) return (
    <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  )
  if (!rx) return null

  return (
    <div className="max-w-2xl space-y-6">
      <Button variant="ghost" className="gap-2" onClick={() => router.back()}>
        <ChevronLeft className="h-4 w-4" /> Back
      </Button>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              Prescription #{rx.prescription_number}
            </CardTitle>
            <Badge className={getStatusColor(rx.status)}>{rx.status.replace(/_/g, ' ')}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Doctor</p>
              <p className="font-medium">Dr. {rx.doctor_first} {rx.doctor_last}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Issued</p>
              <p className="font-medium">{formatDate(rx.issued_at || rx.created_at)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Valid Until</p>
              <p className="font-medium">{rx.valid_until ? formatDate(rx.valid_until) : '—'}</p>
            </div>
            {rx.pharmacy_name && (
              <div>
                <p className="text-muted-foreground">Pharmacy</p>
                <p className="font-medium">{rx.pharmacy_name}</p>
              </div>
            )}
            <div>
              <p className="text-muted-foreground">Digital Signature</p>
              <p className="font-medium">{rx.signed_at ? 'Signed' : 'Not signed yet'}</p>
            </div>
          </div>

          {rx.diagnosis && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Diagnosis</p>
              <p className="text-sm bg-gray-50 rounded-lg p-3">{rx.diagnosis}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Pill className="h-4 w-4" />Prescribed Medicines</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {rx.items?.map((item: any, i: number) => (
            <div key={item.id} className="p-4 border rounded-lg">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="font-semibold">{item.medicine_name}</p>
                  {item.dosage_form && <p className="text-xs text-muted-foreground">{item.dosage_form} {item.strength}</p>}
                </div>
                <span className="text-sm text-muted-foreground">Qty: {item.quantity}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div><span className="text-muted-foreground">Dosage: </span>{item.dosage}</div>
                <div><span className="text-muted-foreground">Frequency: </span>{item.frequency}</div>
                <div><span className="text-muted-foreground">Duration: </span>{item.duration}</div>
              </div>
              {item.instructions && (
                <p className="text-sm text-muted-foreground mt-2 italic">{item.instructions}</p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {rx.notes && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground mb-1">Doctor's Notes</p>
            <p className="text-sm">{rx.notes}</p>
          </CardContent>
        </Card>
      )}

      {rx.file_url && (
        <Button variant="outline" className="gap-2 w-full" asChild>
          <a href={rx.file_url} target="_blank" rel="noopener noreferrer">
            <Download className="h-4 w-4" /> Download Prescription File
          </a>
        </Button>
      )}

      {rx.verification_code && (
        <Button className="gap-2 w-full" asChild>
          <Link href={`/verify-prescription/${rx.verification_code}`}>
            <ShieldCheck className="h-4 w-4" /> Verify Prescription Authenticity
          </Link>
        </Button>
      )}
    </div>
  )
}
