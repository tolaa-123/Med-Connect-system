'use client'
import { useEffect, useState } from 'react'
import { medicinesApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Search, Plus, Edit, Loader2, Package } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'

export default function AdminMedicinesPage() {
  const [medicines, setMedicines] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ name: '', generic_name: '', category_id: '', dosage_form: '', strength: '', unit: '', manufacturer: '', description: '', requires_prescription: false })

  const load = () => {
    setLoading(true)
    medicinesApi.list({ search, limit: 100 }).then(({ data }) => setMedicines(data.data)).finally(() => setLoading(false))
  }
  useEffect(() => { load(); medicinesApi.categories().then(({ data }) => setCategories(data.data)) }, [])

  const openNew = () => { setEditing(null); setForm({ name: '', generic_name: '', category_id: '', dosage_form: '', strength: '', unit: '', manufacturer: '', description: '', requires_prescription: false }); setDialog(true) }
  const openEdit = (m: any) => { setEditing(m); setForm({ name: m.name, generic_name: m.generic_name || '', category_id: m.category_id || '', dosage_form: m.dosage_form || '', strength: m.strength || '', unit: m.unit || '', manufacturer: m.manufacturer || '', description: m.description || '', requires_prescription: m.requires_prescription }); setDialog(true) }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (editing) { await medicinesApi.update(editing.id, form) } else { await medicinesApi.create(form) }
      toast.success(editing ? 'Medicine updated' : 'Medicine created')
      setDialog(false)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed')
    } finally { setSaving(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Medicine Catalog</h2>
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Add Medicine</Button>
      </div>
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search medicines..." className="pl-10" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
        </div>
        <Button variant="outline" onClick={load}>Search</Button>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}
      {!loading && medicines.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Package className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>No medicines found</p>
        </div>
      )}

      <div className="rounded-lg border overflow-hidden">
        {medicines.length > 0 && (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Name</th>
                <th className="text-left px-4 py-3 font-medium">Generic</th>
                <th className="text-left px-4 py-3 font-medium">Category</th>
                <th className="text-left px-4 py-3 font-medium">Form</th>
                <th className="text-left px-4 py-3 font-medium">Rx</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {medicines.map((m) => (
                <tr key={m.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{m.name} {m.strength}</td>
                  <td className="px-4 py-3 text-muted-foreground">{m.generic_name || '—'}</td>
                  <td className="px-4 py-3"><Badge variant="secondary">{m.category_name || '—'}</Badge></td>
                  <td className="px-4 py-3 text-muted-foreground capitalize">{m.dosage_form}</td>
                  <td className="px-4 py-3">{m.requires_prescription ? <Badge variant="warning">Rx</Badge> : <span className="text-muted-foreground">OTC</span>}</td>
                  <td className="px-4 py-3">
                    <Button size="sm" variant="ghost" className="h-7" onClick={() => openEdit(m)}><Edit className="h-3.5 w-3.5" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editing ? 'Edit Medicine' : 'Add Medicine'}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs font-medium mb-1 block">Name *</label><Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required /></div>
              <div><label className="text-xs font-medium mb-1 block">Generic Name</label><Input value={form.generic_name} onChange={e => setForm({...form, generic_name: e.target.value})} /></div>
              <div><label className="text-xs font-medium mb-1 block">Category</label>
                <select className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm" value={form.category_id} onChange={e => setForm({...form, category_id: e.target.value})}>
                  <option value="">Select...</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label className="text-xs font-medium mb-1 block">Dosage Form *</label><Input value={form.dosage_form} onChange={e => setForm({...form, dosage_form: e.target.value})} placeholder="tablet, syrup..." required /></div>
              <div><label className="text-xs font-medium mb-1 block">Strength</label><Input value={form.strength} onChange={e => setForm({...form, strength: e.target.value})} placeholder="500mg" /></div>
              <div><label className="text-xs font-medium mb-1 block">Unit</label><Input value={form.unit} onChange={e => setForm({...form, unit: e.target.value})} placeholder="tablet, bottle..." /></div>
              <div><label className="text-xs font-medium mb-1 block">Manufacturer</label><Input value={form.manufacturer} onChange={e => setForm({...form, manufacturer: e.target.value})} /></div>
              <div className="flex items-center gap-2 pt-5">
                <input type="checkbox" id="rx" checked={form.requires_prescription} onChange={e => setForm({...form, requires_prescription: e.target.checked})} className="h-4 w-4" />
                <label htmlFor="rx" className="text-sm">Requires Prescription</label>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button type="button" variant="outline" onClick={() => setDialog(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
