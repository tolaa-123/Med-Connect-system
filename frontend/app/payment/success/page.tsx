'use client'
import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { paymentsApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { CheckCircle, XCircle, Loader2 } from 'lucide-react'
import Link from 'next/link'

function PaymentSuccessContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const ref = searchParams.get('ref') || ''
  const [status, setStatus] = useState<'loading' | 'success' | 'failed'>('loading')

  useEffect(() => {
    if (!ref) { setStatus('failed'); return }
    paymentsApi.verify(ref)
      .then(({ data }) => setStatus(data.data.status === 'completed' ? 'success' : 'failed'))
      .catch(() => setStatus('failed'))
  }, [ref])

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="text-center max-w-md">
        {status === 'loading' && (
          <>
            <Loader2 className="h-16 w-16 animate-spin text-primary mx-auto mb-4" />
            <p className="text-lg font-medium">Verifying payment...</p>
          </>
        )}
        {status === 'success' && (
          <>
            <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold mb-2">Payment Successful!</h1>
            <p className="text-muted-foreground mb-6">Your payment has been confirmed. Reference: {ref}</p>
            <div className="flex gap-3 justify-center">
              <Button asChild><Link href="/dashboard">Go to Dashboard</Link></Button>
              <Button variant="outline" asChild><Link href="/dashboard/patient/payments">View Payments</Link></Button>
            </div>
          </>
        )}
        {status === 'failed' && (
          <>
            <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold mb-2">Payment Failed</h1>
            <p className="text-muted-foreground mb-6">Something went wrong with your payment. Please try again.</p>
            <Button asChild><Link href="/dashboard">Back to Dashboard</Link></Button>
          </>
        )}
      </div>
    </div>
  )
}

export default function PaymentSuccessPage() {
  return <Suspense><PaymentSuccessContent /></Suspense>
}
