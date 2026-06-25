'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { pharmaciesApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, Save, CheckCircle, Clock, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'

const LocationPickerMap = dynamic(() => import('@/components/map/LocationPickerMap'), { ssr: false })

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const STEPS = ['Profile', 'Documents', 'Location', 'Hours', 'Submit']

const statusLabel = (status?: string) => {
  if (status === 'verified') return 'Verified'
  if (status === 'suspended') return 'Suspended'
  if (status === 'rejected') return 'Rejected'
  return 'Pending Verification'
}

export default function PharmacyProfilePage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingLicense, setUploadingLicense] = useState(false)
  const [pharmacy, setPharmacy] = useState<any>(null)
  const [step, setStep] = useState(1)

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    description: '',
    opening_time: '',
    closing_time: '',
    open_days: [] as string[],
    is_open: true,
    address: '',
    city: 'Addis Ababa',
    sub_city: '',
    latitude: '',
    longitude: '',
    license_number: '',
    tin_number: '',
  })

  const lat = Number(form.latitude)
  const lng = Number(form.longitude)

  const canContinueStep1 = useMemo(() => {
    return !!(form.name.trim() && /^\+251\d{9}$/.test(form.phone.trim()) && form.license_number.trim())
  }, [form.name, form.phone, form.license_number])

  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await pharmaciesApi.myPharmacy()
      const p = data.data
      setPharmacy(p)
      if (!p) return

      setForm({
        name: p.name || '',
        phone: p.phone || '',
        email: p.email || '',
        description: p.description || '',
        opening_time: p.opening_time || '',
        closing_time: p.closing_time || '',
        open_days: p.open_days || [],
        is_open: p.is_open ?? true,
        address: p.address || '',
        city: p.city || 'Addis Ababa',
        sub_city: p.sub_city || '',
        latitude: p.latitude?.toString() || '',
        longitude: p.longitude?.toString() || '',
        license_number: p.license_number || '',
        tin_number: p.tin_number || '',
      })
    } catch {
      setPharmacy(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const toggleDay = (day: string) => {
    setForm((prev) => ({
      ...prev,
      open_days: prev.open_days.includes(day)
        ? prev.open_days.filter((d) => d !== day)
        : [...prev.open_days, day],
    }))
  }

  const upsertPharmacy = async () => {
    if (pharmacy) {
      const { data } = await pharmaciesApi.update(pharmacy.id, {
        ...form,
        latitude: form.latitude ? parseFloat(form.latitude) : undefined,
        longitude: form.longitude ? parseFloat(form.longitude) : undefined,
      })
      setPharmacy(data.data)
      return data.data
    }

    const { data } = await pharmaciesApi.create({
      ...form,
      latitude: form.latitude ? parseFloat(form.latitude) : undefined,
      longitude: form.longitude ? parseFloat(form.longitude) : undefined,
    })
    setPharmacy(data.data)
    return data.data
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await upsertPharmacy()
      toast.success('Pharmacy profile saved successfully')
      await load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save pharmacy profile')
    } finally {
      setSaving(false)
    }
  }

  const uploadLogo = async (file?: File) => {
    if (!file) return
    setUploadingLogo(true)
    try {
      const p = pharmacy || (await upsertPharmacy())
      await pharmaciesApi.uploadLogo(p.id, file)
      toast.success('Logo uploaded')
      await load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload logo')
    } finally {
      setUploadingLogo(false)
    }
  }

  const uploadLicense = async (file?: File) => {
    if (!file) return
    setUploadingLicense(true)
    try {
      const p = pharmacy || (await upsertPharmacy())
      await pharmaciesApi.uploadLicense(p.id, file)
      toast.success('License uploaded')
      await load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload license')
    } finally {
      setUploadingLicense(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Pharmacy Setup</h2>
        <Badge className={
          pharmacy?.verification_status === 'verified'
            ? 'bg-green-100 text-green-800'
            : pharmacy?.verification_status === 'suspended'
              ? 'bg-red-100 text-red-800'
              : pharmacy?.verification_status === 'rejected'
                ? 'bg-red-100 text-red-800'
                : 'bg-yellow-100 text-yellow-800'
        }>
          {pharmacy?.verification_status === 'verified' ? <CheckCircle className="h-3 w-3 mr-1" /> : <Clock className="h-3 w-3 mr-1" />}
          {statusLabel(pharmacy?.verification_status)}
        </Badge>
      </div>

      {!pharmacy && (
        <Card>
          <CardContent className="p-4 text-sm text-slate-700">
            Complete onboarding to activate pharmacy operations. Lifecycle: pending - verified - rejected - suspended.
          </CardContent>
        </Card>
      )}

      {!pharmacy && (
        <div className="grid grid-cols-5 gap-2">
          {STEPS.map((s, i) => (
            <button
              key={s}
              type="button"
              className={`rounded-md border px-2 py-2 text-xs md:text-sm ${step === i + 1 ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 text-slate-600'}`}
              onClick={() => setStep(i + 1)}
            >
              {i + 1}. {s}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {(pharmacy || step === 1) && (
          <Card>
            <CardHeader><CardTitle className="text-base">Step 1: Pharmacy Profile</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className="text-sm font-medium mb-1 block">Pharmacy Name *</label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
              <div><label className="text-sm font-medium mb-1 block">License Number *</label><Input value={form.license_number} onChange={(e) => setForm({ ...form, license_number: e.target.value })} required /></div>
              <div><label className="text-sm font-medium mb-1 block">Phone (+251...) *</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+251911234567" required /></div>
              <div><label className="text-sm font-medium mb-1 block">Email</label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><label className="text-sm font-medium mb-1 block">TIN (optional)</label><Input value={form.tin_number} onChange={(e) => setForm({ ...form, tin_number: e.target.value })} placeholder="Tax identification number" /></div>
              <div className="md:col-span-2"><label className="text-sm font-medium mb-1 block">Description</label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              {!pharmacy && step === 1 && (
                <div className="md:col-span-2 flex justify-end">
                  <Button type="button" disabled={!canContinueStep1} onClick={() => setStep(2)}>Continue</Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(pharmacy || step === 2) && (
          <Card>
            <CardHeader><CardTitle className="text-base">Step 2: Upload License and Logo</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium block">Upload Logo</label>
                <Input type="file" accept="image/*" onChange={(e) => uploadLogo(e.target.files?.[0])} />
                <Button type="button" variant="outline" disabled={uploadingLogo}><UploadCloud className="h-4 w-4 mr-2" />{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</Button>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium block">Upload License (PDF/Image)</label>
                <Input type="file" accept="image/*,application/pdf" onChange={(e) => uploadLicense(e.target.files?.[0])} />
                <Button type="button" variant="outline" disabled={uploadingLicense}><UploadCloud className="h-4 w-4 mr-2" />{uploadingLicense ? 'Uploading...' : 'Upload License'}</Button>
              </div>
              {!pharmacy && step === 2 && (
                <div className="md:col-span-2 flex items-center justify-between">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button>
                  <Button type="button" onClick={() => setStep(3)}>Continue</Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(pharmacy || step === 3) && (
          <Card>
            <CardHeader><CardTitle className="text-base">Step 3: Set Location (OpenStreetMap)</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2"><label className="text-sm font-medium mb-1 block">Address</label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
                <div><label className="text-sm font-medium mb-1 block">City</label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
                <div><label className="text-sm font-medium mb-1 block">Sub-City</label><Input value={form.sub_city} onChange={(e) => setForm({ ...form, sub_city: e.target.value })} /></div>
                <div><label className="text-sm font-medium mb-1 block">Latitude</label><Input type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} /></div>
                <div><label className="text-sm font-medium mb-1 block">Longitude</label><Input type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} /></div>
              </div>
              <LocationPickerMap
                lat={Number.isFinite(lat) ? lat : undefined}
                lng={Number.isFinite(lng) ? lng : undefined}
                onPick={(pickedLat, pickedLng) => setForm({ ...form, latitude: String(pickedLat), longitude: String(pickedLng) })}
              />
              {!pharmacy && step === 3 && (
                <div className="flex items-center justify-between">
                  <Button type="button" variant="outline" onClick={() => setStep(2)}>Back</Button>
                  <Button type="button" disabled={!hasCoords} onClick={() => setStep(4)}>Continue</Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(pharmacy || step === 4) && (
          <Card>
            <CardHeader><CardTitle className="text-base">Step 4: Working Hours</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-sm font-medium mb-1 block">Opening Time</label><Input type="time" value={form.opening_time} onChange={(e) => setForm({ ...form, opening_time: e.target.value })} /></div>
                <div><label className="text-sm font-medium mb-1 block">Closing Time</label><Input type="time" value={form.closing_time} onChange={(e) => setForm({ ...form, closing_time: e.target.value })} /></div>
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">Open Days</label>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((day) => (
                    <button key={day} type="button" onClick={() => toggleDay(day)}
                      className={`px-3 py-1.5 rounded-full text-sm border capitalize ${form.open_days.includes(day) ? 'bg-primary text-white border-primary' : 'hover:border-gray-400'}`}>
                      {day.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>
              {!pharmacy && step === 4 && (
                <div className="flex items-center justify-between">
                  <Button type="button" variant="outline" onClick={() => setStep(3)}>Back</Button>
                  <Button type="button" onClick={() => setStep(5)}>Continue</Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(pharmacy || step === 5) && (
          <Card>
            <CardHeader><CardTitle className="text-base">Step 5: Submit for Verification</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              <p>Save your pharmacy profile to submit or update it for admin verification.</p>
              <p>Only verified pharmacies can manage inventory, reservations, prescriptions, and payments.</p>
              {!pharmacy && (
                <div className="flex items-center justify-between">
                  <Button type="button" variant="outline" onClick={() => setStep(4)}>Back</Button>
                  <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}Submit Pharmacy</Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {pharmacy && (
          <Button type="submit" disabled={saving} className="gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Changes
          </Button>
        )}
      </form>
    </div>
  )
}
'use client'
import { type FormEvent, useEffect, useState } from 'react'
import { pharmaciesApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, Save, CheckCircle, Clock, Plus } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

export default function PharmacyProfilePage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pharmacy, setPharmacy] = useState<any>(null)
  const [form, setForm] = useState({
    name: '', phone: '', email: '', description: '',
    opening_time: '', closing_time: '', open_days: [] as string[], is_open: true,
    address: '', city: '', sub_city: '', latitude: '', longitude: '',
    license_number: '',
  })

  useEffect(() => {
    pharmaciesApi.myPharmacy()
      .then(({ data }) => {
        const p = data.data
        setPharmacy(p)
        setForm({
          name: p.name || '', phone: p.phone || '', email: p.email || '',
          description: p.description || '', opening_time: p.opening_time || '',
          closing_time: p.closing_time || '', open_days: p.open_days || [],
          is_open: p.is_open ?? true, address: p.address || '', city: p.city || '',
          sub_city: p.sub_city || '', latitude: p.latitude?.toString() || '',
          longitude: p.longitude?.toString() || '', license_number: p.license_number || '',
        })
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const toggleDay = (day: string) => {
    setForm(prev => ({
      ...prev,
      open_days: prev.open_days.includes(day) ? prev.open_days.filter(d => d !== day) : [...prev.open_days, day],
    }))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (pharmacy) {
        await pharmaciesApi.update(pharmacy.id, form)
      } else {
        await pharmaciesApi.create({ ...form, latitude: parseFloat(form.latitude) || undefined, longitude: parseFloat(form.longitude) || undefined })
      }
      toast.success('Pharmacy saved successfully')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">My Pharmacy</h2>
        {pharmacy && (
          <Badge className={pharmacy.verification_status === 'verified' ? 'bg-green-100 text-green-800' : pharmacy.verification_status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}>
            {pharmacy.verification_status === 'verified' ? <CheckCircle className="h-3 w-3 mr-1" /> : <Clock className="h-3 w-3 mr-1" />}
            {pharmacy.verification_status}
          </Badge>
        )}
      </div>

      {!pharmacy && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-blue-800 text-sm">
          Register your pharmacy below. It will be reviewed and verified by our team.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Pharmacy Information</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="text-sm font-medium mb-1 block">Pharmacy Name *</label><Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required /></div>
            <div><label className="text-sm font-medium mb-1 block">License Number *</label><Input value={form.license_number} onChange={e => setForm({...form, license_number: e.target.value})} required /></div>
            <div><label className="text-sm font-medium mb-1 block">Phone *</label><Input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} placeholder="+251911234567" required /></div>
            <div><label className="text-sm font-medium mb-1 block">Email</label><Input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></div>
            <div className="md:col-span-2"><label className="text-sm font-medium mb-1 block">Description</label><Textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Hours & Availability</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium">Currently Open</label>
              <button type="button" onClick={() => setForm({...form, is_open: !form.is_open})}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.is_open ? 'bg-primary' : 'bg-gray-200'}`}>
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${form.is_open ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="text-sm font-medium mb-1 block">Opening Time</label><Input type="time" value={form.opening_time} onChange={e => setForm({...form, opening_time: e.target.value})} /></div>
              <div><label className="text-sm font-medium mb-1 block">Closing Time</label><Input type="time" value={form.closing_time} onChange={e => setForm({...form, closing_time: e.target.value})} /></div>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Open Days</label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map(day => (
                  <button key={day} type="button" onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-full text-sm border capitalize transition-all ${form.open_days.includes(day) ? 'bg-primary text-white border-primary' : 'hover:border-gray-400'}`}>
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Location</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2"><label className="text-sm font-medium mb-1 block">Address</label><Input value={form.address} onChange={e => setForm({...form, address: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">City</label><Input value={form.city} onChange={e => setForm({...form, city: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">Sub-City</label><Input value={form.sub_city} onChange={e => setForm({...form, sub_city: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">Latitude</label><Input type="number" step="any" value={form.latitude} onChange={e => setForm({...form, latitude: e.target.value})} placeholder="9.0192" /></div>
            <div><label className="text-sm font-medium mb-1 block">Longitude</label><Input type="number" step="any" value={form.longitude} onChange={e => setForm({...form, longitude: e.target.value})} placeholder="38.7525" /></div>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {pharmacy ? 'Save Changes' : 'Register Pharmacy'}
        </Button>
      </form>
    </div>
  )
}
