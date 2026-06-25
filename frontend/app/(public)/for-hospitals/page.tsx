import Link from 'next/link'
import { Button } from '@/components/ui/button'

export const metadata = {
  title: 'For Hospitals - Med-Connect',
  description: 'Enterprise healthcare operations for hospitals and groups with multi-branch governance and reporting.',
}

export default function ForHospitalsPage() {
  return (
    <div className="container py-16 max-w-4xl">
      <h1 className="text-4xl font-bold text-gray-900 mb-4">Enterprise Scale for Hospitals</h1>
      <p className="text-muted-foreground mb-8">
        Centralized governance for complex healthcare networks with stronger controls, reporting, and onboarding support.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
        {[
          'Multi-branch visibility and governance',
          'Role and permission controls by department',
          'Consolidated reporting and exports',
          'Priority support and implementation partnership',
        ].map((item) => (
          <div key={item} className="rounded-xl border p-5 bg-white text-sm text-gray-700">{item}</div>
        ))}
      </div>
      <Button asChild>
        <Link href="/request-demo">Book an Enterprise Demo</Link>
      </Button>
    </div>
  )
}
