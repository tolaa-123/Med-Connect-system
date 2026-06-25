'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Loader2, Search, RotateCcw, Download } from 'lucide-react'
import { formatCurrency, formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

const downloadBlob = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.URL.revokeObjectURL(url)
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [method, setMethod] = useState('')
  const [processing, setProcessing] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    adminApi.payments({ search, status: status || undefined, method: method || undefined, limit: 100 })
      .then(({ data }) => setPayments(data.data))
      .catch(() => toast.error('Failed to load payments'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const refund = async (id: string) => {
    const reason = prompt('Refund reason (optional)') || ''
    setProcessing(id)
    try {
      await adminApi.refundPayment(id, reason || undefined)
      toast.success('Payment refunded')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setProcessing(null)
    }
  }

  const exportReport = async (type: 'csv' | 'pdf') => {
    try {
      const response = type === 'csv' ? await adminApi.exportCsv('payments') : await adminApi.exportPdf('payments')
      const filename = `payments-report.${type}`
      downloadBlob(response.data, filename)
    } catch {
      toast.error('Export failed')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Payment Monitoring</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportReport('csv')}><Download className="h-4 w-4 mr-1" />CSV</Button>
          <Button variant="outline" onClick={() => exportReport('pdf')}><Download className="h-4 w-4 mr-1" />PDF</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by ref/email" onKeyDown={e => e.key === 'Enter' && load()} />
        </div>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All status</option>
          <option value="pending">pending</option>
          <option value="completed">completed</option>
          <option value="failed">failed</option>
          <option value="refunded">refunded</option>
        </select>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={method} onChange={e => setMethod(e.target.value)}>
          <option value="">All methods</option>
          <option value="chapa">chapa</option>
          <option value="pay_at_pharmacy">pay_at_pharmacy</option>
          <option value="pay_at_clinic">pay_at_clinic</option>
          <option value="telebirr">telebirr</option>
          <option value="cbe_birr">cbe_birr</option>
        </select>
        <Button onClick={load}>Search</Button>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Reference</th>
              <th className="text-left px-4 py-3 font-medium">User</th>
              <th className="text-left px-4 py-3 font-medium">Method</th>
              <th className="text-right px-4 py-3 font-medium">Amount</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Date</th>
              <th className="text-left px-4 py-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono text-xs">{p.payment_reference}</td>
                <td className="px-4 py-3">{p.first_name} {p.last_name}<div className="text-xs text-muted-foreground">{p.email}</div></td>
                <td className="px-4 py-3">{p.method}</td>
                <td className="px-4 py-3 text-right font-semibold">{formatCurrency(p.amount)}</td>
                <td className="px-4 py-3"><Badge className={getStatusColor(p.status)}>{p.status}</Badge></td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(p.created_at)}</td>
                <td className="px-4 py-3">
                  {p.status === 'completed' && (
                    <Button size="sm" variant="outline" className="text-amber-700 border-amber-200" onClick={() => refund(p.id)} disabled={processing === p.id}>
                      {processing === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
