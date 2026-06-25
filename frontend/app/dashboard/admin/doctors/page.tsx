'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2, Search, CheckCircle, XCircle } from 'lucide-react'
import { getStatusColor, formatDate } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminDoctorsPage() {
  const [doctors, setDoctors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [processing, setProcessing] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    adminApi.doctors({ search, verification_status: status || undefined, limit: 100 })
      .then(({ data }) => setDoctors(data.data))
      .catch(() => toast.error('Failed to load doctors'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const update = async (id: string, next: 'verified' | 'rejected') => {
    const reason = next === 'rejected' ? prompt('Optional rejection reason') || '' : ''
    setProcessing(id)
    try {
      await adminApi.verifyDoctor(id, next, reason || undefined)
      toast.success(`Doctor ${next}`)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setProcessing(null)
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Doctor Management</h2>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10" placeholder="Search doctors..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
        </div>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
        </select>
        <Button onClick={load}>Search</Button>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      <div className="space-y-3">
        {doctors.map((d) => (
          <Card key={d.id}>
            <CardContent className="p-4 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-semibold">Dr. {d.first_name} {d.last_name}</p>
                  <Badge className={getStatusColor(d.verification_status)}>{d.verification_status}</Badge>
                  <Badge className={getStatusColor(d.user_status)}>{d.user_status}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{d.specialization} • {d.license_number}</p>
                <p className="text-sm text-muted-foreground">{d.email} • {d.phone || '—'}</p>
                <p className="text-xs text-muted-foreground mt-1">Applied: {formatDate(d.created_at)}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                {d.verification_status !== 'verified' && (
                  <Button size="sm" onClick={() => update(d.id, 'verified')} disabled={processing === d.id}>
                    {processing === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                  </Button>
                )}
                {d.verification_status !== 'rejected' && (
                  <Button size="sm" variant="outline" className="text-red-600 border-red-200" onClick={() => update(d.id, 'rejected')} disabled={processing === d.id}>
                    <XCircle className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
