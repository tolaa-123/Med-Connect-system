import Link from 'next/link'
import { Button } from '@/components/ui/button'

export const metadata = {
  title: 'For Clinics - Med-Connect',
  description: 'Clinic workflow platform for appointments, prescriptions, and integrated pharmacy coordination.',
}

export default function ForClinicsPage() {
  return (
    <div className="container py-16 max-w-4xl">
      <h1 className="text-4xl font-bold text-gray-900 mb-4">Designed for Clinic Operations</h1>
      <p className="text-muted-foreground mb-8">
        Coordinate doctors, appointments, digital prescriptions, and patient communications through a single operational system.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
        {[
          'Doctor schedule and appointment management',
          'Digital prescription workflows',
          'Patient notification and follow-up flows',
          'Operational reporting for clinic managers',
        ].map((item) => (
          <div key={item} className="rounded-xl border p-5 bg-white text-sm text-gray-700">{item}</div>
        ))}
      </div>
      <Button asChild>
        <Link href="/request-demo">Book a Clinic Demo</Link>
      </Button>
    </div>
  )
}
