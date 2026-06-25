'use client'
import { type FormEvent, useEffect, useState } from 'react'
import { doctorsApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, Save, CheckCircle, Clock } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

const profileSchema = z.object({
  license_number: z.string().min(3, 'License number is required'),
  specialization: z.string().min(2, 'Specialization is required'),
  consultation_fee: z.coerce.number().min(0, 'Consultation fee must be 0 or greater'),
  years_of_experience: z.coerce.number().min(0, 'Experience must be 0 or greater'),
  available_days: z.array(z.string()).optional(),
  available_from: z.string().optional(),
  available_to: z.string().optional(),
})

export default function DoctorProfilePage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    license_number: '', specialization: '', qualification: '', years_of_experience: '',
    bio: '', consultation_fee: '', clinic_name: '', clinic_address: '',
    available_days: [] as string[], available_from: '', available_to: '',
    address: '', city: '', sub_city: '', latitude: '', longitude: '',
  })
  const [verificationStatus, setVerificationStatus] = useState('pending')

  useEffect(() => {
    doctorsApi.myProfile()
      .then(({ data }) => {
        const d = data.data
        setVerificationStatus(d.verification_status)
        setForm({
          license_number: d.license_number || '',
          specialization: d.specialization || '',
          qualification: d.qualification || '',
          years_of_experience: d.years_of_experience?.toString() || '',
          bio: d.bio || '',
          consultation_fee: d.consultation_fee?.toString() || '',
          clinic_name: d.clinic_name || '',
          clinic_address: d.clinic_address || '',
          available_days: d.available_days || [],
          available_from: d.available_from || '',
          available_to: d.available_to || '',
          address: d.address || '',
          city: d.city || '',
          sub_city: d.sub_city || '',
          latitude: d.latitude?.toString() || '',
          longitude: d.longitude?.toString() || '',
        })
      })
      .catch((err: any) => {
        // 404 = no profile yet, that's fine — show empty form
        if (err?.response?.status !== 404) console.error(err)
      })
      .finally(() => setLoading(false))
  }, [])

  const toggleDay = (day: string) => {
    setForm(prev => ({
      ...prev,
      available_days: prev.available_days.includes(day)
        ? prev.available_days.filter(d => d !== day)
        : [...prev.available_days, day],
    }))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = profileSchema.safeParse(form)
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Please check your form fields')
      return
    }
    setSaving(true)
    try {
      await doctorsApi.saveProfile({ ...form, years_of_experience: parseInt(form.years_of_experience) || 0, consultation_fee: parseFloat(form.consultation_fee) || 0, latitude: parseFloat(form.latitude) || undefined, longitude: parseFloat(form.longitude) || undefined })
      toast.success('Profile saved successfully')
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
        <h2 className="text-2xl font-bold">Doctor Profile</h2>
        <Badge className={verificationStatus === 'verified' ? 'bg-green-100 text-green-800' : verificationStatus === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}>
          {verificationStatus === 'verified' ? <CheckCircle className="h-3 w-3 mr-1" /> : <Clock className="h-3 w-3 mr-1" />}
          {verificationStatus}
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Professional Information</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="text-sm font-medium mb-1 block">License Number *</label><Input value={form.license_number} onChange={e => setForm({...form, license_number: e.target.value})} required /></div>
            <div><label className="text-sm font-medium mb-1 block">Specialization *</label><Input value={form.specialization} onChange={e => setForm({...form, specialization: e.target.value})} required /></div>
            <div><label className="text-sm font-medium mb-1 block">Qualification</label><Input value={form.qualification} onChange={e => setForm({...form, qualification: e.target.value})} placeholder="MBBS, MD..." /></div>
            <div><label className="text-sm font-medium mb-1 block">Years of Experience</label><Input type="number" min="0" value={form.years_of_experience} onChange={e => setForm({...form, years_of_experience: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">Consultation Fee (ETB)</label><Input type="number" min="0" value={form.consultation_fee} onChange={e => setForm({...form, consultation_fee: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">Clinic Name</label><Input value={form.clinic_name} onChange={e => setForm({...form, clinic_name: e.target.value})} /></div>
            <div className="md:col-span-2"><label className="text-sm font-medium mb-1 block">Clinic Address</label><Input value={form.clinic_address} onChange={e => setForm({...form, clinic_address: e.target.value})} /></div>
            <div className="md:col-span-2"><label className="text-sm font-medium mb-1 block">Bio</label><Textarea value={form.bio} onChange={e => setForm({...form, bio: e.target.value})} placeholder="Tell patients about yourself..." /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Availability</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Available Days</label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map(day => (
                  <button key={day} type="button" onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-full text-sm border capitalize transition-all ${form.available_days.includes(day) ? 'bg-primary text-white border-primary' : 'hover:border-gray-400'}`}>
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="text-sm font-medium mb-1 block">From</label><Input type="time" value={form.available_from} onChange={e => setForm({...form, available_from: e.target.value})} /></div>
              <div><label className="text-sm font-medium mb-1 block">To</label><Input type="time" value={form.available_to} onChange={e => setForm({...form, available_to: e.target.value})} /></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Location</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="text-sm font-medium mb-1 block">City</label><Input value={form.city} onChange={e => setForm({...form, city: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">Sub-City</label><Input value={form.sub_city} onChange={e => setForm({...form, sub_city: e.target.value})} /></div>
            <div><label className="text-sm font-medium mb-1 block">Latitude</label><Input type="number" step="any" value={form.latitude} onChange={e => setForm({...form, latitude: e.target.value})} placeholder="9.0192" /></div>
            <div><label className="text-sm font-medium mb-1 block">Longitude</label><Input type="number" step="any" value={form.longitude} onChange={e => setForm({...form, longitude: e.target.value})} placeholder="38.7525" /></div>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Profile
        </Button>
      </form>
    </div>
  )
}
