import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default function CTASection() {
  return (
    <section className="py-20 bg-gradient-to-r from-sky-600 to-blue-700">
      <div className="container text-center text-white">
        <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to Get Started?</h2>
        <p className="text-blue-100 mb-8 max-w-xl mx-auto">
          Join thousands of Ethiopians who use Med-Connect to find medicines, book doctors, and manage their health.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <Button size="lg" variant="secondary" asChild>
            <Link href="/register">Create Free Account</Link>
          </Button>
          <Button size="lg" variant="outline" className="text-white border-white hover:bg-white/10" asChild>
            <Link href="/find-medicine">Search Medicines</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
