
import { Search, FileText, Package, CreditCard, Bell, Shield } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

const features = [
  {
    icon: Search,
    title: 'Real-Time Medicine Availability',
    description: 'Search medicines across hundreds of pharmacies and see live stock levels, prices, and distances.',
    color: 'text-blue-600 bg-blue-50',
  },
  {
    icon: FileText,
    title: 'Digital Prescriptions',
    description: 'Doctors issue digital prescriptions directly to patients and pharmacies — no paper needed.',
    color: 'text-green-600 bg-green-50',
  },
  {
    icon: Package,
    title: 'Smart Pharmacy Inventory',
    description: 'Pharmacies track stock, expiration dates, and get automated alerts for low stock and expiring medicines.',
    color: 'text-purple-600 bg-purple-50',
  },
  {
    icon: CreditCard,
    title: 'Online Medicine Reservations',
    description: 'Reserve medicines online and pay via Chapa, Telebirr, or CBE Birr — or pay at the pharmacy.',
    color: 'text-orange-600 bg-orange-50',
  },
  {
    icon: Bell,
    title: 'Smart Notifications',
    description: 'Get SMS and email alerts for prescriptions, reservations, appointments, and stock updates.',
    color: 'text-pink-600 bg-pink-50',
  },
  {
    icon: Shield,
    title: 'Secure & Verified',
    description: 'All doctors and pharmacies are verified. Your data is protected with enterprise-grade security.',
    color: 'text-teal-600 bg-teal-50',
  },
]

export default function FeaturesSection() {
  return (
    <section className="py-20 bg-white">
      <div className="container">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Everything You Need in One Platform</h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Med-Connect brings together patients, doctors, and pharmacies into a single seamless healthcare experience.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => (
            <Card key={f.title} className="border-0 shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl mb-4 ${f.color}`}>
                  <f.icon className="h-6 w-6" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
