'use client'

import { useEffect, useState } from 'react'
import { inventoryApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Loader2, History } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'

const typeColors: Record<string, string> = {
  add: 'bg-green-100 text-green-700',
  remove: 'bg-red-100 text-red-700',
  sale: 'bg-blue-100 text-blue-700',
  return: 'bg-purple-100 text-purple-700',
  correction: 'bg-yellow-100 text-yellow-700',
  expiry_write_off: 'bg-orange-100 text-orange-700',
}

export default function InventoryHistoryPage() {
  const [adjustments, setAdjustments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  const load = async (p = 1) => {
    setLoading(true)
    try {
      const { data } = await inventoryApi.history({ page: p, limit: 50 })
      setAdjustments(data.data)
    } catch {
      setAdjustments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load(page) }, [page])

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/pharmacist/inventory"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <h2 className="text-2xl font-bold">Stock Adjustment History</h2>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      {!loading && adjustments.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <History className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No adjustment history yet</p>
        </div>
      )}

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Medicine</th>
              <th className="text-left px-4 py-3 font-medium">Type</th>
              <th className="text-right px-4 py-3 font-medium">Before</th>
              <th className="text-right px-4 py-3 font-medium">Change</th>
              <th className="text-right px-4 py-3 font-medium">After</th>
              <th className="text-left px-4 py-3 font-medium">By</th>
              <th className="text-left px-4 py-3 font-medium">Reason</th>
              <th className="text-left px-4 py-3 font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {adjustments.map((a) => (
              <tr key={a.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{a.medicine_name}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeColors[a.adjustment_type] || 'bg-gray-100 text-gray-700'}`}>
                    {a.adjustment_type.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-muted-foreground">{a.quantity_before}</td>
                <td className="px-4 py-3 text-right">
                  <span className={a.quantity_change > 0 ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
                    {a.quantity_change > 0 ? '+' : ''}{a.quantity_change}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-medium">{a.quantity_after}</td>
                <td className="px-4 py-3 text-muted-foreground">{a.adjusted_by_first} {a.adjusted_by_last}</td>
                <td className="px-4 py-3 text-muted-foreground max-w-[200px] truncate">{a.reason || '—'}</td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(a.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {adjustments.length === 50 && (
        <div className="flex justify-center gap-3">
          {page > 1 && <Button variant="outline" onClick={() => setPage(p => p - 1)}>Previous</Button>}
          <Button variant="outline" onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}
