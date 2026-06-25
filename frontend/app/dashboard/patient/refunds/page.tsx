'use client'

import { useEffect, useState } from 'react'
import { paymentsApi, refundsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, RotateCcw } from 'lucide-react'
import { formatCurrency, formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function PatientRefundsPage() {
  const [payments, setPayments] = useState<any[]>([])
  const [refunds, setRefunds] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const [p, r] = await Promise.all([paymentsApi.history(), refundsApi.my()])
      setPayments(p.data.data || [])
      setRefunds(r.data.data || [])
    } catch {
      toast.error('Failed to load refunds data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const refundByPayment = new Map(refunds.map((r: any) => [r.payment_id, r]))

  const requestRefund = async (paymentId: string) => {
    const reason = prompt('Reason for refund request') || ''
    if (!reason.trim()) {
      toast.error('Refund reason is required')
      return
    }

    setProcessing(paymentId)
    try {
      await refundsApi.request(paymentId, reason.trim())
      toast.success('Refund request submitted')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to request refund')
    } finally {
      setProcessing(null)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Refund Requests</h2>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Payment Ref</th>
                <th className="text-left px-4 py-3 font-medium">Amount</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Paid At</th>
                <th className="text-left px-4 py-3 font-medium">Refund</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payments.map((p) => {
                const rr = refundByPayment.get(p.id)
                return (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{p.payment_reference}</td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-3"><Badge className={getStatusColor(p.status)}>{p.status}</Badge></td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(p.paid_at || p.created_at)}</td>
                    <td className="px-4 py-3">
                      {rr ? (
                        <Badge className={getStatusColor(rr.status)}>{rr.status}</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-amber-700 border-amber-200"
                          onClick={() => requestRefund(p.id)}
                          disabled={processing === p.id || p.status !== 'completed'}
                        >
                          {processing === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {refunds.length > 0 && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <h3 className="font-semibold">My Refund Timeline</h3>
            {refunds.map((r: any) => (
              <div key={r.id} className="border rounded-lg p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-sm">{r.payment_reference}</p>
                  <Badge className={getStatusColor(r.status)}>{r.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">Requested: {formatDate(r.requested_at || r.created_at)}</p>
                {r.admin_note && <p className="text-xs mt-1">Admin note: {r.admin_note}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
