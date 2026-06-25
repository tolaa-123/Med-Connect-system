'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle, XCircle, Stethoscope, Building2, Mail, Phone, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { formatDate } from '@/lib/utils'

export default function VerificationsPage() {
  const [pending, setPending] = useState<any>({ doctors: [], pharmacies: [] })
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await adminApi.pendingVerifications()
      setPending(data.data)
    } catch {
      toast.error('Failed to load verifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const verifyDoctor = async (id: string, status: 'verified' | 'rejected') => {
    setProcessing(id)
    try {
      await adminApi.verifyDoctor(id, status)
      toast.success(`Doctor ${status === 'verified' ? 'verified and activated' : 'rejected'}`)
      load()
    } catch {
      toast.error('Action failed')
    } finally {
      setProcessing(null)
    }
  }

  const verifyPharmacy = async (id: string, status: 'verified' | 'rejected') => {
    setProcessing(id)
    try {
      await adminApi.verifyPharmacy(id, status)
      toast.success(`Pharmacy ${status === 'verified' ? 'verified and activated' : 'rejected'}`)
      load()
    } catch {
      toast.error('Action failed')
    } finally {
      setProcessing(null)
    }
  }

  const totalPending = (pending.doctors?.length || 0) + (pending.pharmacies?.length || 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Pending Verifications</h2>
          <p className="text-muted-foreground text-sm mt-1">
            Review and verify doctor and pharmacy applications
          </p>
        </div>
        <div className="flex items-center gap-3">
          {totalPending > 0 && (
            <Badge variant="destructive" className="text-sm px-3 py-1">
              {totalPending} pending
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      {!loading && totalPending === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <CheckCircle className="h-12 w-12 mx-auto mb-3 text-green-400" />
          <p className="font-medium text-gray-700">All caught up!</p>
          <p className="text-sm">No pending verifications at this time.</p>
        </div>
      )}

      {/* Doctor Verifications */}
      {!loading && pending.doctors?.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-green-600" />
              Doctor Applications
              <Badge variant="secondary">{pending.doctors.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pending.doctors.map((d: any) => (
              <div key={d.id} className="p-4 border rounded-xl bg-white hover:bg-gray-50 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center text-xs font-bold text-green-700">
                        {d.first_name?.[0]}{d.last_name?.[0]}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">Dr. {d.first_name} {d.last_name}</p>
                        <p className="text-xs text-muted-foreground">{d.specialization}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-2">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3" />{d.email}
                      </div>
                      {d.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" />{d.phone}
                        </div>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-full">
                        License: <strong>{d.license_number}</strong>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Applied: {formatDate(d.created_at)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <Button
                      size="sm"
                      className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => verifyDoctor(d.id, 'verified')}
                      disabled={processing === d.id}
                    >
                      {processing === d.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                      Verify
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => verifyDoctor(d.id, 'rejected')}
                      disabled={processing === d.id}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Pharmacy Verifications */}
      {!loading && pending.pharmacies?.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="h-5 w-5 text-purple-600" />
              Pharmacy Applications
              <Badge variant="secondary">{pending.pharmacies.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pending.pharmacies.map((p: any) => (
              <div key={p.id} className="p-4 border rounded-xl bg-white hover:bg-gray-50 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center text-xs font-bold text-purple-700">
                        {p.name?.[0]}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{p.name}</p>
                        <p className="text-xs text-muted-foreground">Owner: {p.owner_first} {p.owner_last}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-2">
                      {p.owner_email && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Mail className="h-3 w-3" />{p.owner_email}
                        </div>
                      )}
                      {p.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" />{p.phone}
                        </div>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1 text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded-full">
                        License: <strong>{p.license_number}</strong>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Applied: {formatDate(p.created_at)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <Button
                      size="sm"
                      className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
                      onClick={() => verifyPharmacy(p.id, 'verified')}
                      disabled={processing === p.id}
                    >
                      {processing === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                      Verify
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => verifyPharmacy(p.id, 'rejected')}
                      disabled={processing === p.id}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
