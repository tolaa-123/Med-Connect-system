'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { paymentsApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Loader2, Printer, ShieldCheck } from 'lucide-react'
import { formatCurrency, formatDateTime, getStatusColor } from '@/lib/utils'

export default function PaymentReceiptPage() {
  const params = useParams<{ paymentId: string }>()
  const paymentId = params?.paymentId
  const [loading, setLoading] = useState(true)
  const [receipt, setReceipt] = useState<any>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!paymentId) return
    setLoading(true)
    paymentsApi.receipt(paymentId)
      .then(({ data }) => {
        setReceipt(data.data)
        setError('')
      })
      .catch((err) => {
        setReceipt(null)
        setError(err?.response?.data?.message || 'Unable to load receipt')
      })
      .finally(() => setLoading(false))
  }, [paymentId])

  if (loading) {
    return <div className="container py-16 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  if (error) {
    return <div className="container py-16 text-sm text-red-600">{error}</div>
  }

  if (!receipt) return null

  return (
    <div className="container py-10 max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Payment Receipt</h1>
          <p className="text-muted-foreground text-sm">Receipt #{receipt.receipt_number}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={getStatusColor(receipt.status)}>{receipt.status}</Badge>
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4 mr-2" />Print</Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Transaction Details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-muted-foreground">Payment Reference</p>
            <p className="font-medium">{receipt.payment_reference}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Amount</p>
            <p className="font-medium">{formatCurrency(receipt.amount, receipt.currency)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Method</p>
            <p className="font-medium">{receipt.method}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Paid At</p>
            <p className="font-medium">{formatDateTime(receipt.paid_at || receipt.created_at)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Issued To</p>
            <p className="font-medium">{receipt.first_name} {receipt.last_name}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Email</p>
            <p className="font-medium">{receipt.email}</p>
          </div>
          {receipt.reservation_number && (
            <div>
              <p className="text-muted-foreground">Reservation</p>
              <p className="font-medium">{receipt.reservation_number}</p>
            </div>
          )}
          {receipt.appointment_number && (
            <div>
              <p className="text-muted-foreground">Appointment</p>
              <p className="font-medium">{receipt.appointment_number}</p>
            </div>
          )}
          {receipt.pharmacy_name && (
            <div>
              <p className="text-muted-foreground">Pharmacy</p>
              <p className="font-medium">{receipt.pharmacy_name}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Verification</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-muted-foreground">Verification Code</p>
          <p className="font-mono text-xs break-all">{receipt.receipt_verification_code}</p>
          <Button asChild className="mt-2">
            <Link href={`/verify-receipt/${receipt.receipt_verification_code}`}>
              <ShieldCheck className="h-4 w-4 mr-2" />Verify This Receipt
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
