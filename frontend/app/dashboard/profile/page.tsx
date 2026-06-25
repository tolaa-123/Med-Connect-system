'use client'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { usersApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, Save, Camera, Shield } from 'lucide-react'
import { toast } from 'sonner'
import { getInitials } from '@/lib/utils'

export default function ProfilePage() {
  const { user, refreshUser } = useAuth()
  const [saving, setSaving] = useState(false)
  const [changingPw, setChangingPw] = useState(false)
  const [form, setForm] = useState({ first_name: user?.first_name || '', last_name: user?.last_name || '', phone: user?.phone || '' })
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm: '' })

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await usersApi.updateProfile(form)
      await refreshUser()
      toast.success('Profile updated')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update')
    } finally { setSaving(false) }
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (pwForm.new_password !== pwForm.confirm) { toast.error('Passwords do not match'); return }
    setChangingPw(true)
    try {
      await usersApi.changePassword({ current_password: pwForm.current_password, new_password: pwForm.new_password })
      toast.success('Password changed successfully')
      setPwForm({ current_password: '', new_password: '', confirm: '' })
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to change password')
    } finally { setChangingPw(false) }
  }

  const uploadAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      await usersApi.uploadAvatar(file)
      await refreshUser()
      toast.success('Avatar updated')
    } catch { toast.error('Failed to upload avatar') }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-2xl font-bold">My Profile</h2>

      {/* Avatar */}
      <Card>
        <CardContent className="p-6 flex items-center gap-6">
          <div className="relative">
            <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary">
              {user ? getInitials(user.first_name, user.last_name) : '?'}
            </div>
            <label className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-primary flex items-center justify-center cursor-pointer hover:bg-primary/90">
              <Camera className="h-3.5 w-3.5 text-white" />
              <input type="file" accept="image/*" className="hidden" onChange={uploadAvatar} />
            </label>
          </div>
          <div>
            <p className="font-semibold text-lg">{user?.first_name} {user?.last_name}</p>
            <p className="text-muted-foreground capitalize">{user?.role}</p>
            <div className="flex gap-3 mt-1 text-xs text-muted-foreground">
              <span className={user?.email_verified ? 'text-green-600' : 'text-orange-500'}>
                {user?.email_verified ? '✓ Email verified' : '⚠ Email not verified'}
              </span>
              <span className={user?.phone_verified ? 'text-green-600' : 'text-orange-500'}>
                {user?.phone_verified ? '✓ Phone verified' : '⚠ Phone not verified'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Profile form */}
      <Card>
        <CardHeader><CardTitle className="text-base">Personal Information</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><label className="text-sm font-medium mb-1 block">First Name</label><Input value={form.first_name} onChange={e => setForm({...form, first_name: e.target.value})} /></div>
              <div><label className="text-sm font-medium mb-1 block">Last Name</label><Input value={form.last_name} onChange={e => setForm({...form, last_name: e.target.value})} /></div>
            </div>
            <div><label className="text-sm font-medium mb-1 block">Email</label><Input value={user?.email} disabled className="bg-gray-50" /></div>
            <div><label className="text-sm font-medium mb-1 block">Phone</label><Input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} placeholder="+251911234567" /></div>
            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Change password */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4" />Change Password</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="space-y-4">
            <div><label className="text-sm font-medium mb-1 block">Current Password</label><Input type="password" value={pwForm.current_password} onChange={e => setPwForm({...pwForm, current_password: e.target.value})} required /></div>
            <div><label className="text-sm font-medium mb-1 block">New Password</label><Input type="password" value={pwForm.new_password} onChange={e => setPwForm({...pwForm, new_password: e.target.value})} required /></div>
            <div><label className="text-sm font-medium mb-1 block">Confirm New Password</label><Input type="password" value={pwForm.confirm} onChange={e => setPwForm({...pwForm, confirm: e.target.value})} required /></div>
            <Button type="submit" variant="outline" disabled={changingPw} className="gap-2">
              {changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
              Change Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
