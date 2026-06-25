'use client'
import { useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

function CallbackContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  useEffect(() => {
    const ref = searchParams.get('trx_ref') || searchParams.get('ref') || ''
    if (ref) {
      router.replace(`/payment/success?ref=${ref}`)
    } else {
      router.replace('/dashboard')
    }
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto mb-3" />
        <p className="text-muted-foreground">Processing payment...</p>
      </div>
    </div>
  )
}

export default function PaymentCallbackPage() {
  return <Suspense><CallbackContent /></Suspense>
}
