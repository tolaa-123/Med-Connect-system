'use client'
import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Search, Loader2, UserCheck, UserX, KeyRound, Trash2 } from 'lucide-react'
import { formatDate, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')

  const load = () => {
    setLoading(true)
    adminApi.users({ search, role, status }).then(({ data }) => setUsers(data.data)).catch(() => {}).finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const updateStatus = async (id: string, newStatus: string) => {
    try {
      await adminApi.updateUserStatus(id, newStatus)
      toast.success(`User ${newStatus}`)
      load()
    } catch { toast.error('Failed') }
  }

  const resetPassword = async (id: string) => {
    const custom = prompt('Optional temporary password (leave blank to auto-generate)') || undefined
    try {
      const { data } = await adminApi.resetUserPassword(id, custom)
      const temp = data?.data?.temp_password
      if (temp) {
        await navigator.clipboard.writeText(temp)
        toast.success('Password reset. Temporary password copied to clipboard.')
      } else {
        toast.success('Password reset')
      }
    } catch {
      toast.error('Failed to reset password')
    }
  }

  const deactivateUser = async (id: string) => {
    if (!confirm('Deactivate this user account?')) return
    try {
      await adminApi.deactivateUser(id)
      toast.success('User deactivated')
      load()
    } catch {
      toast.error('Failed to deactivate user')
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">User Management</h2>
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search users..." className="pl-10" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
        </div>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={role} onChange={e => setRole(e.target.value)}>
          <option value="">All Roles</option>
          <option value="patient">Patient</option>
          <option value="doctor">Doctor</option>
          <option value="pharmacist">Pharmacist</option>
          <option value="admin">Admin</option>
        </select>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="pending_verification">Pending</option>
          <option value="suspended">Suspended</option>
        </select>
        <Button onClick={load}>Search</Button>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Name</th>
              <th className="text-left px-4 py-3 font-medium">Email</th>
              <th className="text-left px-4 py-3 font-medium">Role</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{u.first_name} {u.last_name}</td>
                <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                <td className="px-4 py-3"><Badge variant="secondary" className="capitalize">{u.role}</Badge></td>
                <td className="px-4 py-3"><Badge className={getStatusColor(u.status)}>{u.status.replace(/_/g, ' ')}</Badge></td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(u.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {u.status !== 'active' && (
                      <Button size="sm" variant="ghost" className="h-7 text-green-600 hover:text-green-700" onClick={() => updateStatus(u.id, 'active')}>
                        <UserCheck className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {u.status !== 'suspended' && (
                      <Button size="sm" variant="ghost" className="h-7 text-red-600 hover:text-red-700" onClick={() => updateStatus(u.id, 'suspended')}>
                        <UserX className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="h-7 text-blue-600 hover:text-blue-700" onClick={() => resetPassword(u.id)}>
                      <KeyRound className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 text-gray-700 hover:text-gray-900" onClick={() => deactivateUser(u.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

