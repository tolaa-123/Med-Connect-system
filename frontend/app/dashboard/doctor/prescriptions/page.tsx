'use client'
import { useEffect, useState } from 'react'
import { prescriptionsApi, pharmaciesApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FileText, Plus, Send, Loader2, Eye } from 'lucide-react'
import { formatDate, getStatusColor } from '@/lib/utils'
import Link from 'next/link'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export default function DoctorPrescriptionsPage() {
  const [prescriptions, setPrescriptions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [pharmacies, setPharmacies] = useState<any[]>([])
  const [sendDialog, setSendDialog] = useState<{ open: boolean; prescriptionId: string }>({ open: false, prescriptionId: '' })
  const [selectedPharmacy, setSelectedPharmacy] = useState('')
  const [sending, setSending] = useState(false)

  const load = () => {
    prescriptionsApi.list().then(({ data }) => setPrescriptions(data.data)).finally(() => setLoading(false))
  }
  useEffect(() => {
    load()
    pharmaciesApi.list({ limit: 100 }).then(({ data }) => setPharmacies(data.data))
  }, [])

  const handleSend = async () => {
    if (!selectedPharmacy) { toast.error('Select a pharmacy'); return }
    setSending(true)
    try {
      await prescriptionsApi.sendToPharmacy(sendDialog.prescriptionId, selectedPharmacy)
      toast.success('Prescription sent to pharmacy')
      setSendDialog({ open: false, prescriptionId: '' })
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to send')
    } finally {
      setSending(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Prescriptions</h2>
        <Button asChild><Link href="/dashboard/doctor/prescriptions/new"><Plus className="h-4 w-4 mr-2" />New Prescription</Link></Button>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      <div className="space-y-3">
        {prescriptions.map((rx) => (
          <Card key={rx.id}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="h-4 w-4 text-primary" />
                  <span className="font-semibold">#{rx.prescription_number}</span>
                  <Badge className={getStatusColor(rx.status)}>{rx.status.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="text-sm font-medium">Patient: {rx.patient_first} {rx.patient_last}</p>
                {rx.diagnosis && <p className="text-sm text-muted-foreground">{rx.diagnosis}</p>}
                <p className="text-xs text-muted-foreground">{formatDate(rx.created_at)}</p>
              </div>
              {rx.status === 'issued' && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="gap-1" asChild>
                    <Link href={`/dashboard/doctor/prescriptions/${rx.id}`}>
                      <Eye className="h-3 w-3" />View
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => { setSendDialog({ open: true, prescriptionId: rx.id }); setSelectedPharmacy('') }}>
                    <Send className="h-3 w-3" />Send to Pharmacy
                  </Button>
                </div>
              )}
              {rx.status !== 'issued' && (
                <Button size="sm" variant="outline" className="gap-1" asChild>
                  <Link href={`/dashboard/doctor/prescriptions/${rx.id}`}>
                    <Eye className="h-3 w-3" />View
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={sendDialog.open} onOpenChange={(o) => setSendDialog({ open: o, prescriptionId: '' })}>
        <DialogContent>
          <DialogHeader><DialogTitle>Send Prescription to Pharmacy</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Select Pharmacy</label>
              <select className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm" value={selectedPharmacy} onChange={(e) => setSelectedPharmacy(e.target.value)}>
                <option value="">Choose pharmacy...</option>
                {pharmacies.map((ph) => <option key={ph.id} value={ph.id}>{ph.name} — {ph.city}</option>)}
              </select>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setSendDialog({ open: false, prescriptionId: '' })}>Cancel</Button>
              <Button onClick={handleSend} disabled={sending}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
