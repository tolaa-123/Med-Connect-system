'use client'

import { useEffect, useMemo, useState } from 'react'
import { subscriptionsApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCurrency, formatDateTime, getStatusColor } from '@/lib/utils'
import { toast } from 'sonner'

type PlanCode = 'starter' | 'growth' | 'enterprise'
type BillingCycle = 'monthly' | 'yearly'

export default function PharmacistBillingPage() {
  const [plans, setPlans] = useState<any[]>([])
  const [me, setMe] = useState<any>(null)
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [branches, setBranches] = useState<any[]>([])
  const [branchForm, setBranchForm] = useState({ name: '', code: '', city: '' })
  const [selectedPlan, setSelectedPlan] = useState<PlanCode>('starter')
  const [cycle, setCycle] = useState<BillingCycle>('monthly')

  const refresh = async () => {
    setLoading(true)
    try {
      const [p, m, i] = await Promise.all([
        subscriptionsApi.plans(),
        subscriptionsApi.me(),
        subscriptionsApi.myInvoices(),
      ])
      setPlans(p.data.data || [])
      setMe(m.data.data || null)
      setInvoices(i.data.data || [])
      try {
        const b = await subscriptionsApi.branches()
        setBranches(b.data.data || [])
      } catch {
        setBranches([])
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to load billing data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const selectedPlanDetails = useMemo(
    () => plans.find((p) => p.code === selectedPlan),
    [plans, selectedPlan]
  )

  const handleCheckout = async () => {
    setProcessing(true)
    try {
      await subscriptionsApi.checkout(selectedPlan, cycle)
      toast.success('Subscription checkout created. Await payment confirmation.')
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not create subscription checkout')
    } finally {
      setProcessing(false)
    }
  }

  const handleCancel = async () => {
    setProcessing(true)
    try {
      await subscriptionsApi.cancel()
      toast.success('Subscription marked to cancel at period end')
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not cancel subscription')
    } finally {
      setProcessing(false)
    }
  }

  const handleCreateBranch = async () => {
    if (!branchForm.name.trim()) {
      toast.error('Branch name is required')
      return
    }

    const branchLimit = me?.branch_limit || null
    const branchCount = me?.branch_count || 0
    if (branchLimit && branchCount >= branchLimit) {
      toast.error(`Branch limit reached (${branchCount}/${branchLimit}). Upgrade your plan to add more branches.`)
      return
    }

    setProcessing(true)
    try {
      await subscriptionsApi.createBranch({
        name: branchForm.name,
        code: branchForm.code || undefined,
        city: branchForm.city || undefined,
      })
      toast.success('Branch created')
      setBranchForm({ name: '', code: '', city: '' })
      await refresh()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not create branch')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Billing & Subscription</h2>
        <p className="text-muted-foreground">Manage your organization plan, billing cycle, and invoices.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Current Subscription</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading subscription...</p>
          ) : !me ? (
            <p className="text-sm text-muted-foreground">No organization found yet. Register your pharmacy to initialize billing.</p>
          ) : (
            <div className="space-y-2 text-sm">
              <p><strong>Organization:</strong> {me.organization?.name}</p>
              <p><strong>Branches:</strong> {me.branch_count || 0}</p>
              {me.branch_limit ? <p><strong>Branch Limit:</strong> {me.branch_limit}</p> : null}
              <p><strong>Staff:</strong> {me.staff_count || 0}{me.staff_limit ? ` / ${me.staff_limit}` : ''}</p>
              {me.subscription ? (
                <>
                  <p><strong>Plan:</strong> {me.subscription.plan_name} ({me.subscription.plan_code})</p>
                  <p><strong>Cycle:</strong> {me.subscription.billing_cycle}</p>
                  <p><strong>Status:</strong> <Badge className={getStatusColor(me.subscription.status)}>{me.subscription.status}</Badge></p>
                  <p><strong>Ends:</strong> {formatDateTime(me.subscription.ends_at)}</p>
                  <div className="pt-2">
                    <Button size="sm" variant="outline" onClick={handleCancel} disabled={processing}>Cancel At Period End</Button>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">No subscription yet.</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Branches</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Input
              placeholder="Branch name"
              value={branchForm.name}
              onChange={(e) => setBranchForm((prev) => ({ ...prev, name: e.target.value }))}
            />
            <Input
              placeholder="Code (optional)"
              value={branchForm.code}
              onChange={(e) => setBranchForm((prev) => ({ ...prev, code: e.target.value }))}
            />
            <Input
              placeholder="City (optional)"
              value={branchForm.city}
              onChange={(e) => setBranchForm((prev) => ({ ...prev, city: e.target.value }))}
            />
          </div>
          <Button
            onClick={handleCreateBranch}
            disabled={processing || !!(me?.branch_limit && (me?.branch_count || 0) >= me.branch_limit)}
          >
            Add Branch
          </Button>
          <div className="space-y-2">
            {branches.length === 0 ? (
              <p className="text-sm text-muted-foreground">No branches found yet.</p>
            ) : branches.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-medium">{b.name}</p>
                  <p className="text-xs text-muted-foreground">{b.code}{b.city ? ` • ${b.city}` : ''}</p>
                </div>
                {b.is_main ? <Badge>Main</Badge> : <Badge variant="outline">Branch</Badge>}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Choose Plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {plans.map((plan) => (
              <button
                key={plan.code}
                onClick={() => setSelectedPlan(plan.code)}
                className={`rounded-lg border p-3 text-left ${selectedPlan === plan.code ? 'border-primary bg-primary/5' : 'border-gray-200'}`}
              >
                <p className="font-semibold">{plan.name}</p>
                <p className="text-xs text-muted-foreground mt-1">{plan.description}</p>
                <p className="text-sm mt-2">{formatCurrency(plan.monthly_price)}/mo</p>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant={cycle === 'monthly' ? 'default' : 'outline'} onClick={() => setCycle('monthly')}>Monthly</Button>
            <Button size="sm" variant={cycle === 'yearly' ? 'default' : 'outline'} onClick={() => setCycle('yearly')}>Yearly</Button>
          </div>

          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p>
              Estimated amount:{' '}
              <strong>
                {selectedPlanDetails
                  ? formatCurrency(cycle === 'monthly' ? selectedPlanDetails.monthly_price : selectedPlanDetails.yearly_price)
                  : '-'}
              </strong>
            </p>
          </div>

          <Button onClick={handleCheckout} disabled={processing || !selectedPlanDetails}>
            {processing ? 'Processing...' : 'Create Checkout'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invoices found.</p>
          ) : (
            <div className="space-y-3">
              {invoices.map((inv) => (
                <div key={inv.id} className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 border rounded-lg p-3">
                  <div>
                    <p className="font-medium">{inv.invoice_number}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(inv.period_start)} - {formatDateTime(inv.period_end)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold">{formatCurrency(inv.amount)}</span>
                    <Badge className={getStatusColor(inv.status)}>{inv.status}</Badge>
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
