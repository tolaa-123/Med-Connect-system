import { CheckCircle, Award, Lock } from 'lucide-react'

const trustItems = [
  {
    icon: CheckCircle,
    title: 'Verified Pharmacies',
    description: 'Every pharmacy on Med-Connect is licensed and verified by our team before going live.',
    color: 'text-green-600',
  },
  {
    icon: Award,
    title: 'Certified Doctors',
    description: 'All doctors are verified with their medical license numbers and credentials.',
    color: 'text-blue-600',
  },
  {
    icon: Lock,
    title: 'Secure Payments',
    description: 'Payments are processed through Chapa — Ethiopia\'s trusted payment gateway.',
    color: 'text-purple-600',
  },
]

export default function TrustSection() {
  return (
    <section className="py-20 bg-white">
      <div className="container">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Why Trust Med-Connect?</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {trustItems.map((item) => (
            <div key={item.title} className="flex flex-col items-center text-center p-8 rounded-2xl bg-gray-50">
              <item.icon className={`h-12 w-12 mb-4 ${item.color}`} />
              <h3 className="text-xl font-semibold text-gray-900 mb-3">{item.title}</h3>
              <p className="text-muted-foreground">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
