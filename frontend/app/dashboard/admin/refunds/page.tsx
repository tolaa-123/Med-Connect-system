'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2, CheckCircle, XCircle } from 'lucide-react'
import { formatCurrency, formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminRefundsPage() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [processing, setProcessing] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await adminApi.refunds({ status: status || undefined, limit: 100 })
      setItems(data.data || [])
    } catch {
      toast.error('Failed to load refunds')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const approve = async (id: string) => {
    const note = prompt('Optional approval note') || undefined
    setProcessing(id)
    try {
      await adminApi.approveRefund(id, note)
      toast.success('Refund approved')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setProcessing(null)
    }
  }

  const reject = async (id: string) => {
    const note = prompt('Rejection reason (required)') || ''
    if (!note.trim()) {
      toast.error('Rejection reason is required')
      return
    }

    setProcessing(id)
    try {
      await adminApi.rejectRefund(id, note.trim())
      toast.success('Refund rejected')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setProcessing(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-2xl font-bold">Refund Approval Panel</h2>
        <div className="flex items-center gap-2">
          <Input placeholder="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40" />
          <Button onClick={load}>Search</Button>
        </div>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      {!loading && (
        <div className="rounded-lg border overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium">User</th>
                <th className="text-left px-4 py-3 font-medium">Payment</th>
                <th className="text-left px-4 py-3 font-medium">Amount</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Requested</th>
                <th className="text-left px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50 align-top">
                  <td className="px-4 py-3">
                    <p>{r.first_name} {r.last_name}</p>
                    <p className="text-xs text-muted-foreground">{r.email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{r.payment_reference}</td>
                  <td className="px-4 py-3 font-semibold">{formatCurrency(r.amount)}</td>
                  <td className="px-4 py-3"><Badge className={getStatusColor(r.status)}>{r.status}</Badge></td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(r.requested_at || r.created_at)}</td>
                  <td className="px-4 py-3">
                    {r.status === 'requested' ? (
                      <div className="flex items-center gap-2">
                        <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => approve(r.id)} disabled={processing === r.id}>
                          {processing === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="outline" className="text-red-600 border-red-200" onClick={() => reject(r.id)} disabled={processing === r.id}>
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
