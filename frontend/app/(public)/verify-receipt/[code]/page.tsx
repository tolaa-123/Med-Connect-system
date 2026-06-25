'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { publicApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react'
import { formatCurrency, formatDateTime, getStatusColor } from '@/lib/utils'

export default function VerifyReceiptPage() {
  const params = useParams<{ code: string }>()
  const code = params?.code
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!code) return
    setLoading(true)
    publicApi.verifyReceipt(code)
      .then(({ data }) => {
        setResult(data.data)
        setError('')
      })
      .catch((err) => {
        setResult(null)
        setError(err?.response?.data?.message || 'Unable to verify receipt')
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
            <ShieldCheck className="h-5 w-5 text-primary" /> Receipt Verification
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 text-sm flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5" /> {error}
            </div>
          ) : result ? (
            <>
              <div className={`rounded-lg border p-4 text-sm flex items-start gap-2 ${result.integrity_valid ? 'border-green-200 bg-green-50 text-green-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                <CheckCircle2 className="h-4 w-4 mt-0.5" />
                {result.integrity_valid ? 'Receipt signature is valid and authentic.' : 'Receipt found but signature integrity validation failed.'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground">Receipt Number</p>
                  <p className="font-medium">{result.receipt_number}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Payment Status</p>
                  <Badge className={getStatusColor(result.payment_status)}>{result.payment_status}</Badge>
                </div>
                <div>
                  <p className="text-muted-foreground">Customer</p>
                  <p className="font-medium">{result.customer_name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Method</p>
                  <p className="font-medium">{result.payment_method}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Amount</p>
                  <p className="font-medium">{formatCurrency(result.amount, result.currency)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Issued At</p>
                  <p className="font-medium">{formatDateTime(result.issued_at)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Payment Reference</p>
                  <p className="font-medium">{result.payment_reference}</p>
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
