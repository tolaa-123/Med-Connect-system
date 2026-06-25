'use client'

import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, Search, Download } from 'lucide-react'
import { formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

const downloadBlob = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.URL.revokeObjectURL(url)
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')

  const load = () => {
    setLoading(true)
    adminApi.auditLogs({ action: action || undefined, entity_type: entityType || undefined, limit: 100 })
      .then(({ data }) => setLogs(data.data))
      .catch(() => toast.error('Failed to load audit logs'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const exportCsv = async () => {
    try {
      const response = await adminApi.exportCsv('audit-logs')
      downloadBlob(response.data, 'audit-logs-report.csv')
    } catch {
      toast.error('Export failed')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Audit Logs</h2>
        <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4 mr-2" />Export Reference CSV</Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10" placeholder="Filter by action..." value={action} onChange={e => setAction(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
        </div>
        <Input placeholder="Entity type" value={entityType} onChange={e => setEntityType(e.target.value)} className="w-48" />
        <Button onClick={load}>Search</Button>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Time</th>
              <th className="text-left px-4 py-3 font-medium">Action</th>
              <th className="text-left px-4 py-3 font-medium">Actor</th>
              <th className="text-left px-4 py-3 font-medium">Entity</th>
              <th className="text-left px-4 py-3 font-medium">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-gray-50 align-top">
                <td className="px-4 py-3 text-muted-foreground">{formatDateTime(l.created_at)}</td>
                <td className="px-4 py-3 font-medium">{l.action}</td>
                <td className="px-4 py-3">{l.first_name || ''} {l.last_name || ''}<div className="text-xs text-muted-foreground">{l.email || 'system'}</div></td>
                <td className="px-4 py-3">{l.entity_type || '—'}<div className="text-xs text-muted-foreground">{l.entity_id || '—'}</div></td>
                <td className="px-4 py-3 text-muted-foreground">{l.ip_address || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
