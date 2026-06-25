'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search, MapPin, Stethoscope, Pill, Building2, Loader2 } from 'lucide-react'

export default function HeroSection() {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [locating, setLocating] = useState(false)
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)

  const detectLocation = () => {
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocating(false)
      },
      () => setLocating(false)
    )
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (location) { params.set('lat', String(location.lat)); params.set('lng', String(location.lng)) }
    router.push(`/find-medicine?${params.toString()}`)
  }

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-sky-50 via-white to-blue-50 py-20 md:py-32">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-primary/5" />
        <div className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-blue-100/50" />
      </div>

      <div className="container relative">
        <div className="mx-auto max-w-3xl text-center">
          {/* Badge */}
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-sm font-medium text-primary">
            <Pill className="h-4 w-4" />
            Ethiopia's #1 Healthcare Platform
          </div>

          {/* Headline */}
          <h1 className="mb-6 text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl md:text-6xl">
            Find Medicines Instantly{' '}
            <span className="text-primary">Across Nearby Pharmacies</span>
          </h1>

          <p className="mb-10 text-lg text-muted-foreground max-w-2xl mx-auto">
            Search medicine availability in real-time, get digital prescriptions from certified doctors,
            and reserve medicines at verified pharmacies across Ethiopia.
          </p>

          {/* Search Box */}
          <form onSubmit={handleSearch} className="mb-8 flex flex-col sm:flex-row gap-3 max-w-2xl mx-auto">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search medicine name (e.g. Amoxicillin, Paracetamol...)"
                className="pl-10 h-12 text-base"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-12 gap-2 shrink-0"
              onClick={detectLocation}
              disabled={locating}
            >
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
              {location ? 'Location Set' : 'Use My Location'}
            </Button>
            <Button type="submit" className="h-12 px-8 shrink-0">
              Search
            </Button>
          </form>

          {/* CTA Buttons */}
          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" className="gap-2" onClick={() => router.push('/find-medicine')}>
              <Pill className="h-5 w-5" /> Find Medicine
            </Button>
            <Button size="lg" variant="outline" className="gap-2" onClick={() => router.push('/pharmacies')}>
              <Building2 className="h-5 w-5" /> Find Pharmacy
            </Button>
            <Button size="lg" variant="outline" className="gap-2" onClick={() => router.push('/doctors')}>
              <Stethoscope className="h-5 w-5" /> Book Doctor
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
