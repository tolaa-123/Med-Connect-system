import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { Search, MapPin, ShoppingBag, UserPlus, Stethoscope, Package, CreditCard, Bell, Shield } from 'lucide-react'

export const metadata = {
  title: 'How It Works — Med-Connect',
  description: 'Learn how Med-Connect connects patients, doctors, and pharmacies in Ethiopia.',
}

const patientSteps = [
  { step: '01', icon: UserPlus, title: 'Create Your Account', desc: 'Register as a patient in under 2 minutes. Verify your email and phone number to activate your account.' },
  { step: '02', icon: Search, title: 'Search for Medicines', desc: 'Type the medicine name and enable location. We instantly search all verified pharmacies near you.' },
  { step: '03', icon: MapPin, title: 'Find Nearby Pharmacies', desc: 'See which pharmacies have your medicine in stock, their distance, price, and opening hours on a live map.' },
  { step: '04', icon: ShoppingBag, title: 'Reserve & Pay', desc: 'Add medicines to your cart, reserve them online, and pay securely via Chapa — or choose to pay at the pharmacy.' },
]

const doctorSteps = [
  { step: '01', icon: UserPlus, title: 'Create Doctor Profile', desc: 'Register with your medical license number and specialization. Our team verifies your credentials.' },
  { step: '02', icon: Stethoscope, title: 'Manage Appointments', desc: 'Patients book appointments through the platform. View your schedule and manage your availability.' },
  { step: '03', icon: Package, title: 'Issue Digital Prescriptions', desc: 'Create digital prescriptions with medicine details, dosage, and instructions. Send directly to a pharmacy.' },
]

const pharmacistSteps = [
  { step: '01', icon: UserPlus, title: 'Register Your Pharmacy', desc: 'Add your pharmacy with license number and location. Our team verifies and activates your account.' },
  { step: '02', icon: Package, title: 'Manage Inventory', desc: 'Add medicines with batch numbers, expiry dates, and prices. Get automated alerts for low stock and expiring items.' },
  { step: '03', icon: Bell, title: 'Process Reservations', desc: 'Receive online reservations from patients. Confirm, prepare, and mark medicines as ready for pickup.' },
  { step: '04', icon: CreditCard, title: 'Track Sales & Analytics', desc: 'View sales analytics, top-selling medicines, and revenue reports from your dashboard.' },
]

function StepCard({ step, icon: Icon, title, desc }: any) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white font-bold text-sm shrink-0">
          {step}
        </div>
        <div className="w-0.5 flex-1 bg-gray-200 mt-2" />
      </div>
      <div className="pb-8">
        <div className="flex items-center gap-2 mb-2">
          <Icon className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-gray-900">{title}</h3>
        </div>
        <p className="text-muted-foreground text-sm leading-relaxed">{desc}</p>
      </div>
    </div>
  )
}

export default function HowItWorksPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-sky-50 to-blue-50 py-16 text-center">
        <div className="container max-w-2xl">
          <h1 className="text-4xl font-bold mb-4">How Med-Connect Works</h1>
          <p className="text-muted-foreground text-lg">
            A simple, fast, and reliable way to find medicines, book doctors, and manage healthcare in Ethiopia.
          </p>
        </div>
      </section>

      {/* For Patients */}
      <section className="py-16 bg-white">
        <div className="container max-w-3xl">
          <div className="flex items-center gap-3 mb-8">
            <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
              <Search className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">For Patients</h2>
              <p className="text-muted-foreground text-sm">Find medicines and book doctors in minutes</p>
            </div>
          </div>
          <div>
            {patientSteps.map((s, i) => (
              <StepCard key={s.step} {...s} isLast={i === patientSteps.length - 1} />
            ))}
          </div>
          <Button asChild className="mt-2">
            <Link href="/register?role=patient">Get Started as Patient</Link>
          </Button>
        </div>
      </section>

      {/* For Doctors */}
      <section className="py-16 bg-gray-50">
        <div className="container max-w-3xl">
          <div className="flex items-center gap-3 mb-8">
            <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
              <Stethoscope className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">For Doctors</h2>
              <p className="text-muted-foreground text-sm">Manage patients and issue digital prescriptions</p>
            </div>
          </div>
          <div>
            {doctorSteps.map((s) => (
              <StepCard key={s.step} {...s} />
            ))}
          </div>
          <Button asChild className="mt-2">
            <Link href="/register?role=doctor">Join as Doctor</Link>
          </Button>
        </div>
      </section>

      {/* For Pharmacists */}
      <section className="py-16 bg-white">
        <div className="container max-w-3xl">
          <div className="flex items-center gap-3 mb-8">
            <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
              <Package className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">For Pharmacists</h2>
              <p className="text-muted-foreground text-sm">Manage inventory and process online reservations</p>
            </div>
          </div>
          <div>
            {pharmacistSteps.map((s) => (
              <StepCard key={s.step} {...s} />
            ))}
          </div>
          <Button asChild className="mt-2">
            <Link href="/register?role=pharmacist">Register Your Pharmacy</Link>
          </Button>
        </div>
      </section>

      {/* Security note */}
      <section className="py-12 bg-primary/5 border-y">
        <div className="container max-w-3xl flex items-start gap-4">
          <Shield className="h-8 w-8 text-primary shrink-0 mt-1" />
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">Your data is safe with us</h3>
            <p className="text-sm text-muted-foreground">
              All data is encrypted in transit and at rest. Payments are processed through Chapa — Ethiopia's trusted payment gateway. We never share your health data without your consent.
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 text-center bg-white">
        <div className="container max-w-xl">
          <h2 className="text-2xl font-bold mb-4">Ready to get started?</h2>
          <p className="text-muted-foreground mb-8">Join thousands of Ethiopians already using Med-Connect.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Button size="lg" asChild><Link href="/register">Create Free Account</Link></Button>
            <Button size="lg" variant="outline" asChild><Link href="/find-medicine">Search Medicines</Link></Button>
          </div>
        </div>
      </section>
    </div>
  )
}
