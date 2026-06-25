import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { Heart, Target, Shield, Zap, Users } from 'lucide-react'

export const metadata = {
  title: 'About Med-Connect — Ethiopia\'s Healthcare Platform',
  description: 'Learn about Med-Connect, our mission, and how we are transforming healthcare access in Ethiopia.',
}

const values = [
  { icon: Heart, title: 'Accessibility', desc: 'Every Ethiopian deserves fast, reliable access to medicines and healthcare — regardless of location.' },
  { icon: Shield, title: 'Trust & Safety', desc: 'Every doctor and pharmacy on our platform is verified. Your health data is encrypted and protected.' },
  { icon: Zap, title: 'Innovation', desc: 'We use modern technology to solve real healthcare problems that affect millions of Ethiopians daily.' },
  { icon: Users, title: 'Community', desc: 'We build for the Ethiopian community, with deep understanding of local healthcare needs and culture.' },
]

const problems = [
  { stat: '2+ hours', desc: 'Average time patients spend searching for medicines across multiple pharmacies' },
  { stat: '40%', desc: 'Of pharmacy inventory wasted due to poor expiration tracking' },
  { stat: '70%', desc: 'Of clinics still using paper-based prescription systems' },
  { stat: '60M+', desc: 'Ethiopians who need better access to digital healthcare services' },
]

export default function AboutPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-sky-50 via-white to-blue-50 py-20">
        <div className="container max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-medium mb-6">
            <Heart className="h-4 w-4" /> Built for Ethiopia
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 mb-6">
            Transforming Healthcare Access in Ethiopia
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Med-Connect is Ethiopia's integrated pharmacy and clinic management platform — connecting patients, doctors, and pharmacies through technology to make healthcare faster, smarter, and more accessible.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="py-16 bg-white">
        <div className="container max-w-4xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Target className="h-5 w-5 text-primary" />
                <span className="text-sm font-semibold text-primary uppercase tracking-wide">Our Mission</span>
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-4">
                Making Healthcare Accessible to Every Ethiopian
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-4">
                We believe that finding a medicine or booking a doctor should take minutes, not hours. Med-Connect bridges the gap between patients, pharmacies, and doctors through a single, seamless digital platform.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                From Addis Ababa to regional cities, we are building the infrastructure for Ethiopia's digital healthcare future.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {problems.map((p) => (
                <div key={p.stat} className="bg-gray-50 rounded-xl p-5 text-center">
                  <div className="text-2xl font-extrabold text-primary mb-1">{p.stat}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{p.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* What we solve */}
      <section className="py-16 bg-gray-50">
        <div className="container max-w-4xl">
          <h2 className="text-3xl font-bold text-gray-900 mb-3 text-center">What We Solve</h2>
          <p className="text-muted-foreground text-center mb-10 max-w-xl mx-auto">
            Real problems faced by patients, pharmacies, and clinics across Ethiopia every day.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              { title: 'For Patients', items: ['Instantly find medicines at nearby pharmacies', 'Book doctor appointments online', 'Receive digital prescriptions', 'Pay securely via Chapa'] },
              { title: 'For Pharmacies', items: ['Digital inventory management', 'Automated expiry & low-stock alerts', 'Process online reservations', 'Sales analytics dashboard'] },
              { title: 'For Doctors', items: ['Issue digital prescriptions', 'Send prescriptions directly to pharmacies', 'Manage appointment schedules', 'Track patient history'] },
              { title: 'For the System', items: ['Reduce medicine waste', 'Improve prescription accuracy', 'Enable digital payments', 'Build healthcare data infrastructure'] },
            ].map((section) => (
              <div key={section.title} className="bg-white rounded-xl p-6 border">
                <h3 className="font-semibold text-gray-900 mb-3">{section.title}</h3>
                <ul className="space-y-2">
                  {section.items.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="text-primary mt-0.5">✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-16 bg-white">
        <div className="container max-w-4xl">
          <h2 className="text-3xl font-bold text-gray-900 mb-10 text-center">Our Values</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {values.map((v) => (
              <div key={v.title} className="flex gap-4 p-6 rounded-xl bg-gray-50">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <v.icon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">{v.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{v.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 bg-primary text-white text-center">
        <div className="container max-w-2xl">
          <h2 className="text-3xl font-bold mb-4">Join Med-Connect Today</h2>
          <p className="text-blue-100 mb-8">Whether you're a patient, doctor, or pharmacist — Med-Connect is built for you.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Button size="lg" variant="secondary" asChild>
              <Link href="/register">Create Free Account</Link>
            </Button>
            <Button size="lg" variant="outline" className="text-white border-white hover:bg-white/10" asChild>
              <Link href="/contact">Contact Us</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
