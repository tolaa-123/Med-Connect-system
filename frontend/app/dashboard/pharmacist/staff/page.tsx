'use client'
import { type FormEvent, useEffect, useState } from 'react'
import { pharmacyStaffApi, subscriptionsApi } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Users, Plus, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

export default function StaffPage() {
  const [staff, setStaff] = useState<any[]>([])
  const [limits, setLimits] = useState<{ staff_count: number; staff_limit: number | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ email: '', role: 'staff' })

  const load = () => {
    Promise.all([
      pharmacyStaffApi.list(),
      subscriptionsApi.me(),
    ])
      .then(([staffRes, subRes]) => {
        setStaff(staffRes.data.data)
        const payload = subRes.data.data
        if (payload) {
          setLimits({
            staff_count: payload.staff_count || 0,
            staff_limit: payload.staff_limit ?? null,
          })
        } else {
          setLimits(null)
        }
      })
      .catch(() => {
        setStaff([])
        setLimits(null)
      })
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault()
    if (limits?.staff_limit && limits.staff_count >= limits.staff_limit) {
      toast.error(`Staff limit reached (${limits.staff_count}/${limits.staff_limit}). Upgrade your plan to add more staff.`)
      return
    }
    try {
      await pharmacyStaffApi.invite(form)
      toast.success('Staff member added')
      setShowForm(false)
      setForm({ email: '', role: 'staff' })
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to add staff')
    }
  }

  const handleRemove = async (id: string) => {
    if (!confirm('Remove this staff member?')) return
    try {
      await pharmacyStaffApi.remove(id)
      toast.success('Staff member removed')
      load()
    } catch {
      toast.error('Failed to remove')
    }
  }

  const toggleActive = async (id: string, current: boolean) => {
    try {
      await pharmacyStaffApi.updateStatus(id, !current)
      toast.success(current ? 'Staff deactivated' : 'Staff activated')
      load()
    } catch {
      toast.error('Failed to update')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Staff Management</h2>
        <Button
          onClick={() => setShowForm(true)}
          disabled={!!(limits?.staff_limit && limits.staff_count >= limits.staff_limit)}
        >
          <Plus className="h-4 w-4 mr-2" />Add Staff
        </Button>
      </div>

      {limits?.staff_limit ? (
        <div className="rounded-lg border bg-amber-50 border-amber-200 px-4 py-3 text-sm text-amber-900">
          Active staff usage: <strong>{limits.staff_count}</strong> / <strong>{limits.staff_limit}</strong>
        </div>
      ) : null}

      {showForm && (
        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">Add Staff Member</h3>
            <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-3">
              <Input
                type="email"
                placeholder="Staff email address"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                className="flex-1"
              />
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="staff">Staff</option>
                <option value="cashier">Cashier</option>
              </select>
              <Button type="submit">Add</Button>
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      {!loading && staff.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No staff members yet</p>
        </div>
      )}

      <div className="space-y-3">
        {staff.map((s) => (
          <Card key={s.id}>
            <CardContent className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium">{s.first_name} {s.last_name}</p>
                <p className="text-sm text-muted-foreground">{s.email}</p>
                {s.phone && <p className="text-sm text-muted-foreground">{s.phone}</p>}
              </div>
              <div className="flex items-center gap-3">
                <Badge variant="outline" className="capitalize">{s.role}</Badge>
                <Badge className={s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}>
                  {s.is_active ? 'Active' : 'Inactive'}
                </Badge>
                <Button size="sm" variant="outline" onClick={() => toggleActive(s.id, s.is_active)}>
                  {s.is_active ? 'Deactivate' : 'Activate'}
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500 hover:text-red-700"
                  onClick={() => handleRemove(s.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
