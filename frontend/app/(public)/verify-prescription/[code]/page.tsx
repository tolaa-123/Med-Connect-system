'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { publicApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react'
import { formatDateTime, getStatusColor } from '@/lib/utils'

export default function VerifyPrescriptionPage() {
  const params = useParams<{ code: string }>()
  const code = params?.code
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!code) return
    setLoading(true)
    publicApi.verifyPrescription(code)
      .then(({ data }) => {
        setResult(data.data)
        setError('')
      })
      .catch((err) => {
        setResult(null)
        setError(err?.response?.data?.message || 'Unable to verify prescription')
      })
      .finally(() => setLoading(false))
  }, [code])

  if (loading) {
    return <div className="container py-16 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  return (
    <div className="container py-16 max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" /> Prescription Verification
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 text-sm flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5" /> {error}
            </div>
          ) : result ? (
            <>
              <div className={`rounded-lg border p-4 text-sm flex items-start gap-2 ${result.integrity_valid && !result.expired ? 'border-green-200 bg-green-50 text-green-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                <CheckCircle2 className="h-4 w-4 mt-0.5" />
                {result.integrity_valid
                  ? result.expired
                    ? 'Signature is valid, but the prescription is expired.'
                    : 'Prescription signature is valid and authentic.'
                  : 'Prescription record found, but signature integrity validation failed.'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground">Prescription Number</p>
                  <p className="font-medium">{result.prescription_number}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <Badge className={getStatusColor(result.status)}>{result.status}</Badge>
                </div>
                <div>
                  <p className="text-muted-foreground">Doctor</p>
                  <p className="font-medium">{result.doctor_name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Patient</p>
                  <p className="font-medium">{result.patient_name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Issued</p>
                  <p className="font-medium">{formatDateTime(result.issued_at)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Valid Until</p>
                  <p className="font-medium">{result.valid_until ? formatDateTime(result.valid_until) : '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Signed At</p>
                  <p className="font-medium">{formatDateTime(result.signed_at)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Verification Code</p>
                  <p className="font-mono text-xs break-all">{result.verification_code}</p>
                </div>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
