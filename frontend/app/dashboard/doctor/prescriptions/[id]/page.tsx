'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { prescriptionsApi, pharmaciesApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ArrowLeft, FileText, Loader2, Printer, Save, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function DoctorPrescriptionDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const prescriptionId = params?.id

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [signing, setSigning] = useState(false)
  const [prescription, setPrescription] = useState<any>(null)
  const [pharmacies, setPharmacies] = useState<any[]>([])
  const [selectedPharmacy, setSelectedPharmacy] = useState('')
  const [form, setForm] = useState({ diagnosis: '', notes: '', valid_days: '30' })

  const load = () => {
    if (!prescriptionId) return
    setLoading(true)
    prescriptionsApi.get(prescriptionId)
      .then(({ data }) => {
        const rx = data.data
        setPrescription(rx)
        setSelectedPharmacy(rx.pharmacy_id || '')
        setForm({
          diagnosis: rx.diagnosis || '',
          notes: rx.notes || '',
          valid_days: rx.valid_until
            ? Math.max(1, Math.ceil((new Date(rx.valid_until).getTime() - Date.now()) / (1000 * 60 * 60 * 24))).toString()
            : '30',
        })
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || 'Prescription not found')
        setPrescription(null)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    pharmaciesApi.list({ limit: 100 }).then(({ data }) => setPharmacies(data.data)).catch(() => {})
  }, [prescriptionId])

  const updatePrescription = async () => {
    if (!prescription) return
    setSaving(true)
    try {
      await prescriptionsApi.update(prescription.id, {
        diagnosis: form.diagnosis,
        notes: form.notes,
        valid_days: parseInt(form.valid_days) || 30,
      })
      toast.success('Prescription updated')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update')
    } finally {
      setSaving(false)
    }
  }

  const sendToPharmacy = async () => {
    if (!prescription || !selectedPharmacy) {
      toast.error('Please select a pharmacy')
      return
    }
    setSending(true)
    try {
      await prescriptionsApi.sendToPharmacy(prescription.id, selectedPharmacy)
      toast.success('Prescription sent to pharmacy')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  const deleteDraft = async () => {
    if (!prescription) return
    setDeleting(true)
    try {
      await prescriptionsApi.remove(prescription.id)
      toast.success('Draft prescription deleted')
      router.push('/dashboard/doctor/prescriptions')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete draft')
    } finally {
      setDeleting(false)
    }
  }

  const signPrescription = async () => {
    if (!prescription) return
    setSigning(true)
    try {
      await prescriptionsApi.sign(prescription.id)
      toast.success('Prescription digitally signed')
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to sign prescription')
    } finally {
      setSigning(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }

  if (!prescription) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" asChild>
          <Link href="/dashboard/doctor/prescriptions"><ArrowLeft className="h-4 w-4 mr-2" />Back</Link>
        </Button>
        <p className="text-sm text-muted-foreground">Prescription not found.</p>
      </div>
    )
  }

  const editable = ['draft', 'issued'].includes(prescription.status)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Button variant="ghost" className="mb-2" asChild>
            <Link href="/dashboard/doctor/prescriptions"><ArrowLeft className="h-4 w-4 mr-2" />Back</Link>
          </Button>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-5 w-5" />#{prescription.prescription_number}
          </h2>
          <p className="text-sm text-muted-foreground">Patient: {prescription.patient_first} {prescription.patient_last}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={getStatusColor(prescription.status)}>{prescription.status}</Badge>
          <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4 mr-2" />Export PDF</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Prescription Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-1 block">Diagnosis</label>
            <textarea
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
              disabled={!editable}
              value={form.diagnosis}
              onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Notes</label>
            <textarea
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
              disabled={!editable}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-sm font-medium mb-1 block">Valid for (days)</label>
              <Input
                type="number"
                min="1"
                max="365"
                disabled={!editable}
                value={form.valid_days}
                onChange={(e) => setForm({ ...form, valid_days: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-sm font-medium mb-1 block">Pharmacy</label>
              <select
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={selectedPharmacy}
                onChange={(e) => setSelectedPharmacy(e.target.value)}
                disabled={!editable}
              >
                <option value="">Select pharmacy...</option>
                {pharmacies.map((ph) => (
                  <option key={ph.id} value={ph.id}>{ph.name} - {ph.city}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs text-muted-foreground">
            Created: {formatDate(prescription.created_at)}
          </div>
          {prescription.verification_code && (
            <div className="text-xs text-muted-foreground">
              Verify URL: {(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin) + `/verify-prescription/${prescription.verification_code}`}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Medicines</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(prescription.items || []).map((item: any) => (
            <div key={item.id} className="p-3 border rounded-md">
              <p className="font-medium text-sm">{item.medicine_name}</p>
              <p className="text-xs text-muted-foreground">{item.dosage} · {item.frequency} · {item.duration} · Qty {item.quantity}</p>
              {item.instructions && <p className="text-xs text-muted-foreground mt-1">{item.instructions}</p>}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        {editable && (
          <Button onClick={updatePrescription} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}Save
          </Button>
        )}
        {prescription.status === 'issued' && (
          <Button onClick={sendToPharmacy} disabled={sending || !selectedPharmacy}>
            {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}Send to Pharmacy
          </Button>
        )}
        {['issued', 'sent_to_pharmacy', 'accepted', 'dispensed'].includes(prescription.status) && (
          <Button variant="outline" onClick={signPrescription} disabled={signing}>
            {signing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}Sign Prescription
          </Button>
        )}
        {prescription.status === 'draft' && (
          <Button variant="destructive" onClick={deleteDraft} disabled={deleting}>
            {deleting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}Delete Draft
          </Button>
        )}
      </div>
    </div>
  )
}
