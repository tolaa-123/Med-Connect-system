'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2, Search, CheckCircle, XCircle, Ban } from 'lucide-react'
import { getStatusColor, formatDate } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminPharmaciesPage() {
  const [pharmacies, setPharmacies] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [processing, setProcessing] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    adminApi.pharmacies({ search, verification_status: status || undefined, limit: 100 })
      .then(({ data }) => setPharmacies(data.data))
      .catch(() => toast.error('Failed to load pharmacies'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const verify = async (id: string, next: 'verified' | 'rejected') => {
    const reason = next === 'rejected' ? prompt('Optional rejection reason') || '' : ''
    setProcessing(id)
    try {
      await adminApi.verifyPharmacy(id, next, reason || undefined)
      toast.success(`Pharmacy ${next}`)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setProcessing(null)
    }
  }

  const suspend = async (id: string) => {
    const reason = prompt('Optional suspension reason') || ''
    setProcessing(id)
    try {
      await adminApi.suspendPharmacy(id, reason || undefined)
      toast.success('Pharmacy suspended')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally {
      setProcessing(null)
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Pharmacy Management</h2>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10" placeholder="Search pharmacies..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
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
        {pharmacies.map((p) => (
          <Card key={p.id}>
            <CardContent className="p-4 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-semibold">{p.name}</p>
                  <Badge className={getStatusColor(p.verification_status)}>{p.verification_status}</Badge>
                  <Badge className={getStatusColor(p.owner_status)}>{p.owner_status}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">Owner: {p.owner_first_name} {p.owner_last_name} ({p.owner_email})</p>
                <p className="text-sm text-muted-foreground">License: {p.license_number} • {p.phone || '—'}</p>
                <p className="text-xs text-muted-foreground mt-1">Created: {formatDate(p.created_at)}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                {p.verification_status !== 'verified' && (
                  <Button size="sm" onClick={() => verify(p.id, 'verified')} disabled={processing === p.id}><CheckCircle className="h-4 w-4" /></Button>
                )}
                {p.verification_status !== 'rejected' && (
                  <Button size="sm" variant="outline" className="text-red-600 border-red-200" onClick={() => verify(p.id, 'rejected')} disabled={processing === p.id}><XCircle className="h-4 w-4" /></Button>
                )}
                <Button size="sm" variant="outline" className="text-amber-700 border-amber-200" onClick={() => suspend(p.id)} disabled={processing === p.id}>
                  {processing === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
