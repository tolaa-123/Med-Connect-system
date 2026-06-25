import Link from 'next/link'
import { Button } from '@/components/ui/button'

export const metadata = {
  title: 'For Pharmacies - Med-Connect',
  description: 'Digital operations platform for Ethiopian pharmacies: inventory, reservations, analytics, and staff control.',
}

export default function ForPharmaciesPage() {
  return (
    <div className="container py-16 max-w-4xl">
      <h1 className="text-4xl font-bold text-gray-900 mb-4">Built for Pharmacy Teams</h1>
      <p className="text-muted-foreground mb-8">
        Manage inventory, expiry alerts, reservations, and branch operations from one dashboard built for Ethiopian pharmacy workflows.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
        {[
          'Inventory control with low-stock and expiry alerts',
          'Online reservation queue with pickup tracking',
          'Role-based access for owners and staff',
          'Revenue and medicine movement analytics',
        ].map((item) => (
          <div key={item} className="rounded-xl border p-5 bg-white text-sm text-gray-700">{item}</div>
        ))}
      </div>
      <Button asChild>
        <Link href="/request-demo">Book a Pharmacy Demo</Link>
      </Button>
    </div>
  )
}
