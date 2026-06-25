'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { prescriptionsApi, usersApi, pharmaciesApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Plus, Trash2, Loader2, Search, User, Upload, X, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Suspense } from 'react'
import { z } from 'zod'

interface PrescriptionItem {
  medicine_name: string
  dosage: string
  frequency: string
  duration: string
  quantity: string
  instructions: string
}

const prescriptionSchema = z.object({
  patient_id: z.string().uuid('Select a valid patient'),
  diagnosis: z.string().optional(),
  notes: z.string().optional(),
  valid_days: z.coerce.number().min(1).max(365),
  pharmacy_id: z.string().optional(),
  items: z.array(z.object({
    medicine_name: z.string().min(1),
    dosage: z.string().min(1),
    frequency: z.string().min(1),
    duration: z.string().min(1),
    quantity: z.coerce.number().min(1),
    instructions: z.string().optional(),
  })).min(1),
})

function NewPrescriptionForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const prefillPatientId = searchParams.get('patient_id') || ''

  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    patient_id: prefillPatientId,
    diagnosis: '',
    notes: '',
    valid_days: '30',
    pharmacy_id: '',
  })

  // Patient search
  const [patientQuery, setPatientQuery] = useState('')
  const [patientResults, setPatientResults] = useState<any[]>([])
  const [selectedPatient, setSelectedPatient] = useState<any>(null)
  const [searchingPatient, setSearchingPatient] = useState(false)
  const patientSearchTimeout = useRef<NodeJS.Timeout>()

  // Pharmacies
  const [pharmacies, setPharmacies] = useState<any[]>([])

  // File upload
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null)
  const [uploadedFileUrl, setUploadedFileUrl] = useState('')
  const [uploadingFile, setUploadingFile] = useState(false)

  const [items, setItems] = useState<PrescriptionItem[]>([
    { medicine_name: '', dosage: '', frequency: '', duration: '', quantity: '1', instructions: '' },
  ])

  useEffect(() => {
    pharmaciesApi.list({ limit: 100 }).then(({ data }) => setPharmacies(data.data)).catch(() => {})
    // If prefilled patient_id, try to load patient info
    if (prefillPatientId) {
      setForm(f => ({ ...f, patient_id: prefillPatientId }))
    }
  }, [])

  // Patient search with debounce
  useEffect(() => {
    if (!patientQuery || patientQuery.length < 2) {
      setPatientResults([])
      return
    }
    clearTimeout(patientSearchTimeout.current)
    patientSearchTimeout.current = setTimeout(async () => {
      setSearchingPatient(true)
      try {
        const { data } = await usersApi.searchPatients(patientQuery)
        setPatientResults(data.data)
      } catch {
        setPatientResults([])
      } finally {
        setSearchingPatient(false)
      }
    }, 300)
  }, [patientQuery])

  const selectPatient = (patient: any) => {
    setSelectedPatient(patient)
    setForm(f => ({ ...f, patient_id: patient.id }))
    setPatientQuery('')
    setPatientResults([])
  }

  const clearPatient = () => {
    setSelectedPatient(null)
    setForm(f => ({ ...f, patient_id: '' }))
  }

  const handleFileUpload = async (file: File) => {
    setPrescriptionFile(file)
    setUploadingFile(true)
    try {
      const { data } = await prescriptionsApi.upload(file)
      setUploadedFileUrl(data.data.file_url)
      toast.success('File uploaded')
    } catch {
      toast.error('File upload failed')
      setPrescriptionFile(null)
    } finally {
      setUploadingFile(false)
    }
  }

  const addItem = () => setItems([...items, { medicine_name: '', dosage: '', frequency: '', duration: '', quantity: '1', instructions: '' }])
  const removeItem = (i: number) => setItems(items.filter((_, idx) => idx !== i))
  const updateItem = (i: number, field: keyof PrescriptionItem, value: string) => {
    setItems(items.map((item, idx) => idx === i ? { ...item, [field]: value } : item))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const validation = prescriptionSchema.safeParse({ ...form, items })
    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Please fill all required fields')
      return
    }
    setLoading(true)
    try {
      const payload: any = { ...form, items }
      if (uploadedFileUrl) payload.file_url = uploadedFileUrl
      await prescriptionsApi.create(payload)
      toast.success('Prescription issued successfully')
      router.push('/dashboard/doctor/prescriptions')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create prescription')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="text-2xl font-bold">New Prescription</h2>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Patient Selection */}
        <Card>
          <CardHeader><CardTitle className="text-base">Patient</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {selectedPatient ? (
              <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                    {selectedPatient.first_name?.[0]}{selectedPatient.last_name?.[0]}
                  </div>
                  <div>
                    <p className="font-medium text-sm">{selectedPatient.first_name} {selectedPatient.last_name}</p>
                    <p className="text-xs text-muted-foreground">{selectedPatient.email} · {selectedPatient.phone}</p>
                  </div>
                </div>
                <Button type="button" size="sm" variant="ghost" onClick={clearPatient}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="relative">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search patient by name, email or phone..."
                    className="pl-10"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                  />
                  {searchingPatient && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
                </div>
                {patientResults.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {patientResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 text-left"
                        onClick={() => selectPatient(p)}
                      >
                        <User className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div>
                          <p className="text-sm font-medium">{p.first_name} {p.last_name}</p>
                          <p className="text-xs text-muted-foreground">{p.email} · {p.phone}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {patientQuery.length >= 2 && !searchingPatient && patientResults.length === 0 && (
                  <p className="text-sm text-muted-foreground mt-2 px-1">No patients found</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Diagnosis */}
        <Card>
          <CardHeader><CardTitle className="text-base">Diagnosis & Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-1 block">Diagnosis</label>
              <textarea
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                placeholder="Patient diagnosis..."
                value={form.diagnosis}
                onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-1 block">Valid for (days)</label>
                <Input type="number" min="1" max="365" value={form.valid_days} onChange={(e) => setForm({ ...form, valid_days: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Send to Pharmacy (optional)</label>
                <select
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.pharmacy_id}
                  onChange={(e) => setForm({ ...form, pharmacy_id: e.target.value })}
                >
                  <option value="">Select pharmacy...</option>
                  {pharmacies.map((ph) => (
                    <option key={ph.id} value={ph.id}>{ph.name} — {ph.city}</option>
                  ))}
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Medicines */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Medicines</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={addItem}>
              <Plus className="h-4 w-4 mr-1" /> Add Medicine
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {items.map((item, i) => (
              <div key={i} className="p-4 border rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-primary">Medicine {i + 1}</span>
                  {items.length > 1 && (
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-red-500" onClick={() => removeItem(i)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium mb-1 block">Medicine Name *</label>
                    <Input placeholder="e.g. Amoxicillin 500mg" value={item.medicine_name} onChange={(e) => updateItem(i, 'medicine_name', e.target.value)} required />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">Dosage *</label>
                    <Input placeholder="e.g. 500mg" value={item.dosage} onChange={(e) => updateItem(i, 'dosage', e.target.value)} required />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">Frequency *</label>
                    <Input placeholder="e.g. 3 times daily" value={item.frequency} onChange={(e) => updateItem(i, 'frequency', e.target.value)} required />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">Duration *</label>
                    <Input placeholder="e.g. 7 days" value={item.duration} onChange={(e) => updateItem(i, 'duration', e.target.value)} required />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">Quantity</label>
                    <Input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(i, 'quantity', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs font-medium mb-1 block">Instructions</label>
                    <Input placeholder="e.g. Take after meals" value={item.instructions} onChange={(e) => updateItem(i, 'instructions', e.target.value)} />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* File Upload */}
        <Card>
          <CardHeader><CardTitle className="text-base">Attach Prescription File (optional)</CardTitle></CardHeader>
          <CardContent>
            {uploadedFileUrl ? (
              <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm text-green-700">File uploaded successfully</p>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setPrescriptionFile(null); setUploadedFileUrl('') }}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
                {uploadingFile ? (
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">Upload PDF or image (max 5MB)</p>
                    <p className="text-xs text-muted-foreground">JPEG, PNG, WebP, PDF</p>
                  </>
                )}
                <input
                  type="file"
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                />
              </label>
            )}
          </CardContent>
        </Card>

        {/* Notes */}
        <Card>
          <CardContent className="p-4">
            <label className="text-sm font-medium mb-1 block">Additional Notes</label>
            <textarea
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
              placeholder="Additional notes for the patient or pharmacist..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button type="submit" disabled={loading} className="gap-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Issue Prescription
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  )
}

export default function NewPrescriptionPage() {
  return (
    <Suspense>
      <NewPrescriptionForm />
    </Suspense>
  )
}
