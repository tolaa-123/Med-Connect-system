import type { Metadata } from 'next'
import HeroSection from '@/components/home/HeroSection'
import FeaturesSection from '@/components/home/FeaturesSection'
import HowItWorksSection from '@/components/home/HowItWorksSection'
import TrustSection from '@/components/home/TrustSection'
import StatsSection from '@/components/home/StatsSection'
import CTASection from '@/components/home/CTASection'

export const metadata: Metadata = {
  title: 'Med-Connect — Find Medicines Instantly Across Nearby Pharmacies',
  description: 'Ethiopia\'s integrated pharmacy and clinic management platform. Search medicines, book doctors, manage prescriptions and pay online.',
  keywords: 'pharmacy Ethiopia, find medicine Addis Ababa, online prescription, doctor appointment Ethiopia, Chapa payment healthcare',
  openGraph: {
    title: 'Med-Connect — Find Medicines Instantly',
    description: 'Ethiopia\'s healthcare platform connecting patients, doctors, and pharmacies.',
    type: 'website',
    locale: 'en_ET',
  },
}

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <StatsSection />
      <FeaturesSection />
      <HowItWorksSection />
      <TrustSection />
      <CTASection />
    </>
  )
}
