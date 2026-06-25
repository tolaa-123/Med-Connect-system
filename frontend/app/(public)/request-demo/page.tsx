'use client'

import { FormEvent, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { publicApi } from '@/lib/api'
import { toast } from 'sonner'

const emptyForm = {
  full_name: '',
  company_name: '',
  email: '',
  phone: '',
  business_type: 'pharmacy',
  branches: '1',
  notes: '',
}

export default function RequestDemoPage() {
  const [form, setForm] = useState(emptyForm)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await publicApi.requestDemo({
        full_name: form.full_name.trim(),
        company_name: form.company_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        business_type: form.business_type as 'pharmacy' | 'clinic' | 'hospital' | 'other',
        branches: parseInt(form.branches, 10) || 1,
        notes: form.notes.trim() || undefined,
      })
      toast.success('Demo request submitted. Our team will contact you shortly.')
      setForm(emptyForm)
    } catch (error: any) {
      const message = error?.response?.data?.message || 'Unable to submit request right now.'
      toast.error(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="container py-16 max-w-2xl">
      <h1 className="text-4xl font-bold text-gray-900 mb-4">Request a Product Demo</h1>
      <p className="text-muted-foreground mb-8">
        Tell us about your healthcare operation and we will schedule a guided walkthrough tailored to your workflow.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border bg-white p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">Full name</label>
            <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Company name</label>
            <Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} required />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">Work email</label>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Phone (+251XXXXXXXXX)</label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">Business type</label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.business_type}
              onChange={(e) => setForm({ ...form, business_type: e.target.value })}
            >
              <option value="pharmacy">Pharmacy</option>
              <option value="clinic">Clinic</option>
              <option value="hospital">Hospital</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Number of branches</label>
            <Input
              type="number"
              min={1}
              max={500}
              value={form.branches}
              onChange={(e) => setForm({ ...form, branches: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium block mb-1">Notes (optional)</label>
          <textarea
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[110px]"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Submitting...' : 'Submit Demo Request'}
        </Button>
      </form>
    </div>
  )
}
