'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

const statuses: Array<'new' | 'contacted' | 'qualified' | 'closed_won' | 'closed_lost'> = [
  'new',
  'contacted',
  'qualified',
  'closed_won',
  'closed_lost',
]

export default function AdminDemoRequestsPage() {
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)

  const refresh = async () => {
    setLoading(true)
    try {
      const { data } = await adminApi.demoRequests()
      setRows(data.data || [])
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to load demo requests')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const updateStatus = async (id: string, status: 'new' | 'contacted' | 'qualified' | 'closed_won' | 'closed_lost') => {
    setProcessing(id)
    try {
      await adminApi.updateDemoRequestStatus(id, status)
      toast.success('Demo request updated')
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update status')
    } finally {
      setProcessing(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Demo Requests Pipeline</h2>
        <p className="text-muted-foreground">Track and convert inbound demo leads into paid customers.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Leads</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No demo requests yet.</p>
          ) : (
            <div className="space-y-3">
              {rows.map((r) => (
                <div key={r.id} className="border rounded-lg p-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{r.full_name} • {r.company_name}</p>
                      <p className="text-xs text-muted-foreground">{r.email} • {r.phone}</p>
                      <p className="text-xs text-muted-foreground">Type: {r.business_type} • Branches: {r.branches || 1}</p>
                      <p className="text-xs text-muted-foreground">Created: {formatDateTime(r.created_at)}</p>
                    </div>
                    <Badge className={getStatusColor(r.status)}>{r.status}</Badge>
                  </div>

                  {r.notes && <p className="text-sm text-muted-foreground">{r.notes}</p>}

                  <div className="flex flex-wrap gap-2">
                    {statuses.map((status) => (
                      <Button
                        key={status}
                        size="sm"
                        variant={r.status === status ? 'default' : 'outline'}
                        disabled={processing === r.id || r.status === status}
                        onClick={() => updateStatus(r.id, status)}
                      >
                        {status.replace('_', ' ')}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
