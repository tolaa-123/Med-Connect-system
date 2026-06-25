'use client'
import { useEffect, useState } from 'react'
import { paymentsApi } from '@/lib/api'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CreditCard, Loader2 } from 'lucide-react'
import { formatDate, formatCurrency, getStatusColor } from '@/lib/utils'

export default function PatientPaymentsPage() {
  const [payments, setPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    paymentsApi.history().then(({ data }) => setPayments(data.data)).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const methodLabel: Record<string, string> = {
    chapa: 'Chapa', telebirr: 'Telebirr', cbe_birr: 'CBE Birr',
    pay_at_pharmacy: 'Pay at Pharmacy', pay_at_clinic: 'Pay at Clinic',
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Payment History</h2>
      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && payments.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <CreditCard className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No payments yet</p>
        </div>
      )}
      <div className="rounded-lg border overflow-hidden">
        {payments.length > 0 && (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Reference</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">Method</th>
                <th className="text-right px-4 py-3 font-medium">Amount</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Date</th>
                <th className="text-left px-4 py-3 font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{p.payment_reference}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {p.reservation_number ? `Reservation #${p.reservation_number}` : p.appointment_number ? `Appointment #${p.appointment_number}` : '—'}
                  </td>
                  <td className="px-4 py-3">{methodLabel[p.method] || p.method}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatCurrency(p.amount)}</td>
                  <td className="px-4 py-3"><Badge className={getStatusColor(p.status)}>{p.status}</Badge></td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(p.created_at)}</td>
                  <td className="px-4 py-3">
                    {p.status === 'completed' ? (
                      <Link href={`/payment/receipt/${p.id}`} className="text-primary text-xs font-medium hover:underline">
                        View Receipt
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

