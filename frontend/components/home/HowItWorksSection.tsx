import { Search, MapPin, ShoppingBag } from 'lucide-react'

const steps = [
  {
    step: '01',
    icon: Search,
    title: 'Search Medicine',
    description: 'Type the medicine name or scan a prescription. Our system searches all nearby pharmacies in real-time.',
    color: 'bg-blue-500',
  },
  {
    step: '02',
    icon: MapPin,
    title: 'Find Pharmacy with Stock',
    description: 'See which pharmacies have your medicine in stock, their distance, price, and opening hours on a map.',
    color: 'bg-green-500',
  },
  {
    step: '03',
    icon: ShoppingBag,
    title: 'Reserve or Buy',
    description: 'Reserve your medicine online, pay securely via Chapa, and pick it up at the pharmacy — or pay there.',
    color: 'bg-purple-500',
  },
]

export default function HowItWorksSection() {
  return (
    <section className="py-20 bg-gray-50">
      <div className="container">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">How It Works</h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Getting your medicines has never been easier. Three simple steps.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {/* Connector line */}
          <div className="hidden md:block absolute top-16 left-1/3 right-1/3 h-0.5 bg-gray-200" />
          {steps.map((s, i) => (
            <div key={s.step} className="flex flex-col items-center text-center">
              <div className={`relative flex h-16 w-16 items-center justify-center rounded-full ${s.color} text-white mb-6 shadow-lg`}>
                <s.icon className="h-7 w-7" />
                <span className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white border-2 border-gray-200 text-xs font-bold text-gray-700">
                  {i + 1}
                </span>
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-3">{s.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{s.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
