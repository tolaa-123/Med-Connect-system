'use client'
import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, Save, Settings } from 'lucide-react'
import { toast } from 'sonner'

export default function AdminConfigPage() {
  const [config, setConfig] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    adminApi.config().then(({ data }) => {
      setConfig(data.data)
      const v: Record<string, string> = {}
      data.data.forEach((c: any) => { v[c.key] = c.value })
      setValues(v)
    }).finally(() => setLoading(false))
  }, [])

  const save = async (key: string) => {
    setSaving(key)
    try {
      await adminApi.updateConfig(key, values[key])
      toast.success(`${key} updated`)
    } catch { toast.error('Failed to update') }
    finally { setSaving(null) }
  }

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-2xl font-bold">System Configuration</h2>
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Settings className="h-4 w-4" />Platform Settings</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {config.map((c) => (
            <div key={c.key} className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-sm font-medium mb-1 block capitalize">{c.key.replace(/_/g, ' ')}</label>
                {c.description && <p className="text-xs text-muted-foreground mb-1">{c.description}</p>}
                <Input
                  value={values[c.key] || ''}
                  onChange={e => setValues(prev => ({ ...prev, [c.key]: e.target.value }))}
                />
              </div>
              <Button size="sm" onClick={() => save(c.key)} disabled={saving === c.key} className="shrink-0">
                {saving === c.key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
