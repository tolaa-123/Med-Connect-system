'use client'

import { useEffect, useState } from 'react'
import { subscriptionsApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDateTime, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

export default function AdminSubscriptionsPage() {
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [data, setData] = useState<{ subscriptions: any[]; invoices: any[]; organizations: any[] }>({
    subscriptions: [],
    invoices: [],
    organizations: [],
  })

  const refresh = async () => {
    setLoading(true)
    try {
      const res = await subscriptionsApi.adminOverview()
      setData(res.data.data)
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to load subscription admin data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const markPaid = async (invoiceId: string) => {
    setProcessingId(invoiceId)
    try {
      await subscriptionsApi.adminMarkPaid(invoiceId)
      toast.success('Invoice marked paid and subscription activated')
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to mark invoice as paid')
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Subscription Management</h2>
        <p className="text-muted-foreground">Manage organizations, subscription lifecycle, and invoice settlement.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Organizations</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.organizations.length}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Subscriptions</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.subscriptions.length}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Open Invoices</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{data.invoices.filter((i) => i.status === 'pending').length}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recent Subscriptions</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : data.subscriptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No subscriptions found.</p>
          ) : (
            <div className="space-y-3">
              {data.subscriptions.map((sub) => (
                <div key={sub.id} className="border rounded-lg p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="font-medium">{sub.organization_name}</p>
                    <p className="text-xs text-muted-foreground">{sub.plan_name} ({sub.plan_code}) • {sub.billing_cycle}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(sub.starts_at)} - {formatDateTime(sub.ends_at)}</p>
                  </div>
                  <Badge className={getStatusColor(sub.status)}>{sub.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recent Invoices</CardTitle></CardHeader>
        <CardContent>
          {data.invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invoices found.</p>
          ) : (
            <div className="space-y-3">
              {data.invoices.map((inv) => (
                <div key={inv.id} className="border rounded-lg p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="font-medium">{inv.invoice_number}</p>
                    <p className="text-xs text-muted-foreground">Due: {formatDateTime(inv.due_date)}</p>
                    <p className="text-xs text-muted-foreground">{inv.payment_reference || 'No payment ref yet'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">{formatCurrency(inv.amount)}</span>
                    <Badge className={getStatusColor(inv.status)}>{inv.status}</Badge>
                    {inv.status === 'pending' && (
                      <Button size="sm" onClick={() => markPaid(inv.id)} disabled={processingId === inv.id}>
                        {processingId === inv.id ? 'Saving...' : 'Mark Paid'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
