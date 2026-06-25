'use client'

import { type FormEvent, useEffect, useState } from 'react'
import { inventoryApi, medicinesApi } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Plus, Search, Edit, Trash2, AlertTriangle, Package, History } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'
import { toast } from 'sonner'
import Link from 'next/link'

export default function InventoryPage() {
  const [items, setItems] = useState<any[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 1 })
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'low_stock' | 'expiring' | 'expired' | 'deleted'>('all')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [batchFilter, setBatchFilter] = useState('')
  const [sortBy, setSortBy] = useState<'medicine_name' | 'quantity' | 'unit_price' | 'expiration_date' | 'updated_at'>('medicine_name')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editItem, setEditItem] = useState<any>(null)
  const [medicines, setMedicines] = useState<any[]>([])
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [form, setForm] = useState({
    medicine_id: '', batch_number: '', quantity: '', unit_price: '',
    purchase_price: '', expiration_date: '', supplier: '', low_stock_threshold: '10', barcode: '',
  })

  const load = async () => {
    setLoading(true)
    try {
      const params: any = {}
      if (search) params.search = search
      if (filter === 'low_stock') params.low_stock = 'true'
      if (filter === 'expiring') params.expiring_soon = 'true'
      if (filter === 'expired') params.expired = 'true'
      if (filter === 'deleted') params.include_deleted = 'true'
      if (supplierFilter) params.supplier = supplierFilter
      if (batchFilter) params.batch_number = batchFilter
      params.sort_by = sortBy
      params.sort_order = sortOrder
      params.page = page
      params.limit = 20
      const { data } = await inventoryApi.list(params)
      setItems(data.data)
      setPagination(data.pagination || { page: 1, limit: 20, total: data.data.length, pages: 1 })
    } catch (err: any) {
      if (err.response?.status !== 404) toast.error('Failed to load inventory')
      setItems([])
      setPagination({ page: 1, limit: 20, total: 0, pages: 1 })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [search, filter, page, supplierFilter, batchFilter, sortBy, sortOrder])
  useEffect(() => { setPage(1) }, [search, filter, supplierFilter, batchFilter, sortBy, sortOrder])
  useEffect(() => { medicinesApi.list({ limit: 200 }).then(({ data }) => setMedicines(data.data)) }, [])

  const resetForm = () => {
    setForm({ medicine_id: '', batch_number: '', quantity: '', unit_price: '', purchase_price: '', expiration_date: '', supplier: '', low_stock_threshold: '10', barcode: '' })
    setEditItem(null)
    setShowForm(false)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      if (editItem) {
        await inventoryApi.update(editItem.id, form)
        toast.success('Item updated')
      } else {
        await inventoryApi.add(form)
        toast.success('Medicine added to inventory')
      }
      resetForm()
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await inventoryApi.remove(id)
      toast.success('Item removed from inventory')
      setDeleteConfirm(null)
      load()
    } catch {
      toast.error('Failed to remove item')
    }
  }

  const handleRestore = async (id: string) => {
    try {
      await inventoryApi.restore(id)
      toast.success('Item restored')
      load()
    } catch {
      toast.error('Failed to restore item')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Inventory Management</h2>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/dashboard/pharmacist/inventory/history">
              <History className="h-4 w-4 mr-2" /> History
            </Link>
          </Button>
          <Button onClick={() => { resetForm(); setShowForm(true) }}>
            <Plus className="h-4 w-4 mr-2" /> Add Medicine
          </Button>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">{editItem ? 'Edit Item' : 'Add Medicine to Inventory'}</h3>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium mb-1 block">Medicine</label>
                <select
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.medicine_id}
                  onChange={(e) => setForm({ ...form, medicine_id: e.target.value })}
                  required
                >
                  <option value="">Select medicine...</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} {m.strength} ({m.dosage_form})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Batch Number</label>
                <Input value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} placeholder="BATCH-001" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Quantity</label>
                <Input type="number" min="0" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Selling Price (ETB)</label>
                <Input type="number" min="0" step="0.01" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} required />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Purchase Price (ETB)</label>
                <Input type="number" min="0" step="0.01" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} placeholder="Optional" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Expiration Date</label>
                <Input type="date" value={form.expiration_date} onChange={(e) => setForm({ ...form, expiration_date: e.target.value })} required />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Supplier</label>
                <Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} placeholder="Supplier name" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Barcode</label>
                <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="Optional barcode" />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Low Stock Threshold</label>
                <Input type="number" min="1" value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })} />
              </div>
              <div className="md:col-span-2 lg:col-span-3 flex gap-3">
                <Button type="submit">Save</Button>
                <Button type="button" variant="outline" onClick={resetForm}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-sm mx-4">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-3 text-red-600">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="font-semibold">Remove from Inventory?</h3>
              </div>
              <p className="text-sm text-muted-foreground">This item will be soft-deleted and can be restored later. Stock changes will be logged.</p>
              <div className="flex gap-3">
                <Button variant="destructive" className="flex-1" onClick={() => handleDelete(deleteConfirm)}>Remove</Button>
                <Button variant="outline" className="flex-1" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search medicines..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-2">
          {(['all', 'low_stock', 'expiring', 'expired', 'deleted'] as const).map((f) => (
            <Button key={f} variant={filter === f ? 'default' : 'outline'} size="sm" onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'low_stock' ? 'Low Stock' : f === 'expiring' ? 'Expiring' : f === 'expired' ? 'Expired' : 'Deleted'}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Input placeholder="Filter by supplier" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} />
        <Input placeholder="Filter by batch" value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} />
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={sortBy} onChange={(e) => setSortBy(e.target.value as any)}>
          <option value="medicine_name">Sort: Medicine</option>
          <option value="quantity">Sort: Quantity</option>
          <option value="unit_price">Sort: Price</option>
          <option value="expiration_date">Sort: Expiry</option>
          <option value="updated_at">Sort: Updated</option>
        </select>
        <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={sortOrder} onChange={(e) => setSortOrder(e.target.value as any)}>
          <option value="asc">Order: Asc</option>
          <option value="desc">Order: Desc</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Medicine</th>
              <th className="text-left px-4 py-3 font-medium">Batch</th>
              <th className="text-right px-4 py-3 font-medium">Qty</th>
              <th className="text-right px-4 py-3 font-medium">Price</th>
              <th className="text-left px-4 py-3 font-medium">Expires</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && (
              <tr><td colSpan={7} className="text-center py-8 text-muted-foreground">Loading...</td></tr>
            )}
            {!loading && items.length === 0 && (
              <tr><td colSpan={7} className="text-center py-8 text-muted-foreground">
                <Package className="h-8 w-8 mx-auto mb-2 opacity-30" />
                No inventory items found
              </td></tr>
            )}
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <p className="font-medium">{item.medicine_name}</p>
                  <p className="text-xs text-muted-foreground">{item.dosage_form} {item.strength}</p>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{item.batch_number || '—'}</td>
                <td className="px-4 py-3 text-right">
                  <span className={item.is_low_stock ? 'text-red-600 font-semibold' : ''}>{item.quantity}</span>
                </td>
                <td className="px-4 py-3 text-right">{formatCurrency(item.unit_price)}</td>
                <td className="px-4 py-3">
                  <span className={item.expiring_soon ? 'text-orange-600 font-medium' : ''}>{formatDate(item.expiration_date)}</span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1 flex-wrap">
                    {item.is_low_stock && <Badge variant="destructive" className="text-xs">Low Stock</Badge>}
                    {item.expiring_soon && <Badge variant="warning" className="text-xs">Expiring</Badge>}
                    {item.barcode && <Badge variant="outline" className="text-xs">Barcode</Badge>}
                    {item.is_deleted && <Badge variant="outline" className="text-xs">Deleted</Badge>}
                    {!item.is_low_stock && !item.expiring_soon && <Badge variant="success" className="text-xs">OK</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1 justify-end">
                    {item.is_deleted ? (
                      <Button size="sm" variant="outline" className="h-8" onClick={() => handleRestore(item.id)}>Restore</Button>
                    ) : (
                      <>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => {
                      setEditItem(item)
                      setForm({
                        medicine_id: item.medicine_id,
                        batch_number: item.batch_number || '',
                        quantity: item.quantity,
                        unit_price: item.unit_price,
                        purchase_price: item.purchase_price || '',
                        expiration_date: item.expiration_date?.split('T')[0] || '',
                        supplier: item.supplier || '',
                        low_stock_threshold: item.low_stock_threshold,
                        barcode: item.barcode || '',
                      })
                      setShowForm(true)
                    }}>
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500 hover:text-red-700" onClick={() => setDeleteConfirm(item.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Showing {items.length} of {pagination.total} items
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground px-2 py-1">Page {pagination.page} of {Math.max(1, pagination.pages)}</span>
          <Button variant="outline" size="sm" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
