import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { CheckCircle2 } from 'lucide-react'

export const metadata = {
  title: 'Pricing - Med-Connect for Pharmacies, Clinics, and Hospitals',
  description: 'Transparent Med-Connect subscription pricing for healthcare providers in Ethiopia.',
}

const plans = [
  {
    name: 'Starter',
    price: 'ETB 3,500',
    period: '/month',
    audience: 'Single branch pharmacy or small clinic',
    features: [
      '1 branch',
      'Up to 5 staff accounts',
      'Inventory and low-stock alerts',
      'Reservation management',
      'Basic analytics dashboard',
      'Email support',
    ],
  },
  {
    name: 'Growth',
    price: 'ETB 8,900',
    period: '/month',
    audience: 'Growing healthcare businesses',
    features: [
      'Up to 5 branches',
      'Up to 30 staff accounts',
      'Role-based access controls',
      'Advanced analytics and export',
      'Priority support',
      'Dedicated onboarding session',
    ],
    highlighted: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    audience: 'Hospital groups and large chains',
    features: [
      'Unlimited branches',
      'Custom integrations',
      'SLA and incident response',
      'Dedicated account manager',
      'Security and compliance review',
      '24/7 support options',
    ],
  },
]

export default function PricingPage() {
  return (
    <div>
      <section className="bg-gradient-to-b from-cyan-50 to-white py-16">
        <div className="container text-center max-w-3xl">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Simple Pricing for Real Healthcare Operations</h1>
          <p className="text-muted-foreground text-lg">
            Choose a plan based on your branch size and growth stage. All plans include secure hosting, regular backups, and product updates.
          </p>
        </div>
      </section>

      <section className="py-12 bg-white">
        <div className="container grid grid-cols-1 lg:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div key={plan.name} className={`rounded-2xl border p-6 ${plan.highlighted ? 'border-primary shadow-lg' : 'border-gray-200'}`}>
              <h2 className="text-xl font-bold text-gray-900">{plan.name}</h2>
              <p className="text-sm text-muted-foreground mt-1">{plan.audience}</p>
              <div className="mt-5 mb-6">
                <span className="text-3xl font-extrabold text-gray-900">{plan.price}</span>
                <span className="text-muted-foreground">{plan.period}</span>
              </div>
              <ul className="space-y-3 mb-6">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-gray-700">
                    <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Button className="w-full" variant={plan.highlighted ? 'default' : 'outline'} asChild>
                <Link href="/request-demo">Request Demo</Link>
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
