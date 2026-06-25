'use client'
import { useEffect, useState } from 'react'
import { prescriptionsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FileText, Loader2, CheckCircle, XCircle, Pill } from 'lucide-react'
import { formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function PharmacistPrescriptionsPage() {
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [rejectModal, setRejectModal] = useState<{ id: string; number: string } | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const load = () => {
    prescriptionsApi.list()
      .then(({ data }) => setPrescriptions(data.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const accept = async (id: string) => {
    try {
      await prescriptionsApi.accept(id)
      toast.success('Prescription accepted')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    }
  }

  const dispense = async (id: string) => {
    try {
      await prescriptionsApi.dispense(id)
      toast.success('Prescription marked as dispensed')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    }
  }

  const handleReject = async () => {
    if (!rejectModal) return
    try {
      await prescriptionsApi.reject(rejectModal.id, rejectReason)
      toast.success('Prescription rejected')
      setRejectModal(null)
      setRejectReason('')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reject')
    }
  }

  const isExpired = (validUntil: string) => validUntil && new Date(validUntil) < new Date()

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Incoming Prescriptions</h2>

      {/* Reject modal */}
      {rejectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-sm mx-4">
            <CardContent className="p-6 space-y-4">
              <h3 className="font-semibold">Reject Prescription #{rejectModal.number}</h3>
              <div>
                <label className="text-sm font-medium mb-1 block">Reason (optional)</label>
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Expired, illegible, wrong pharmacy..."
                />
              </div>
              <div className="flex gap-3">
                <Button variant="destructive" className="flex-1" onClick={handleReject}>Reject</Button>
                <Button variant="outline" className="flex-1" onClick={() => { setRejectModal(null); setRejectReason('') }}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && prescriptions.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No prescriptions received</p>
        </div>
      )}

      <div className="space-y-3">
        {prescriptions.map((rx) => {
          const expired = isExpired(rx.valid_until)
          return (
            <Card key={rx.id}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-semibold">#{rx.prescription_number}</span>
                    <Badge className={getStatusColor(rx.status)}>{rx.status.replace(/_/g, ' ')}</Badge>
                    {expired && <Badge variant="destructive" className="text-xs">Expired</Badge>}
                  </div>
                  <p className="text-sm font-medium">Patient: {rx.patient_first} {rx.patient_last}</p>
                  <p className="text-sm text-muted-foreground">Dr. {rx.doctor_first} {rx.doctor_last}</p>
                  {rx.diagnosis && <p className="text-sm text-muted-foreground">{rx.diagnosis}</p>}
                  {rx.valid_until && (
                    <p className={`text-xs mt-0.5 ${expired ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}>
                      Valid until: {formatDate(rx.valid_until)}
                    </p>
                  )}
                  {rx.rejection_reason && (
                    <p className="text-xs text-red-600 mt-1">Reason: {rx.rejection_reason}</p>
                  )}
                  <p className="text-xs text-muted-foreground">{formatDate(rx.created_at)}</p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  {rx.status === 'sent_to_pharmacy' && !expired && (
                    <>
                      <Button size="sm" className="gap-1 bg-blue-600 hover:bg-blue-700" onClick={() => accept(rx.id)}>
                        <CheckCircle className="h-3 w-3" />Accept
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1 text-red-600 border-red-300 hover:bg-red-50"
                        onClick={() => setRejectModal({ id: rx.id, number: rx.prescription_number })}>
                        <XCircle className="h-3 w-3" />Reject
                      </Button>
                    </>
                  )}
                  {rx.status === 'accepted' && !expired && (
                    <>
                      <Button size="sm" className="gap-1 bg-green-600 hover:bg-green-700" onClick={() => dispense(rx.id)}>
                        <Pill className="h-3 w-3" />Dispense
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1 text-red-600 border-red-300 hover:bg-red-50"
                        onClick={() => setRejectModal({ id: rx.id, number: rx.prescription_number })}>
                        <XCircle className="h-3 w-3" />Reject
                      </Button>
                    </>
                  )}
                  {rx.status === 'sent_to_pharmacy' && expired && (
                    <Button size="sm" variant="outline" className="gap-1 text-red-600 border-red-300 hover:bg-red-50"
                      onClick={() => setRejectModal({ id: rx.id, number: rx.prescription_number })}>
                      <XCircle className="h-3 w-3" />Reject
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
