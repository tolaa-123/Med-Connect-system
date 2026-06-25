import Link from 'next/link'
import { Heart, Mail, Phone, MapPin, Facebook, Twitter, Linkedin } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="bg-gray-900 text-gray-300">
      <div className="container py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        {/* Brand */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Heart className="h-4 w-4 text-white" />
            </div>
            <span className="text-xl font-bold text-white">Med-Connect</span>
          </div>
          <p className="text-sm leading-relaxed">
            Ethiopia's integrated pharmacy and clinic management platform. Connecting patients, doctors, and pharmacies.
          </p>
          <div className="flex gap-3">
            <a href="#" className="hover:text-primary transition-colors"><Facebook className="h-5 w-5" /></a>
            <a href="#" className="hover:text-primary transition-colors"><Twitter className="h-5 w-5" /></a>
            <a href="#" className="hover:text-primary transition-colors"><Linkedin className="h-5 w-5" /></a>
          </div>
        </div>

        {/* Quick Links */}
        <div>
          <h4 className="font-semibold text-white mb-4">Quick Links</h4>
          <ul className="space-y-2 text-sm">
            {[
              { href: '/pricing', label: 'Pricing' },
              { href: '/faq', label: 'FAQ' },
              { href: '/request-demo', label: 'Request Demo' },
              { href: '/find-medicine', label: 'Find Medicine' },
              { href: '/pharmacies', label: 'Pharmacies' },
              { href: '/doctors', label: 'Doctors' },
              { href: '/how-it-works', label: 'How It Works' },
              { href: '/about', label: 'About Us' },
            ].map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-primary transition-colors">{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        {/* For Providers */}
        <div>
          <h4 className="font-semibold text-white mb-4">For Providers</h4>
          <ul className="space-y-2 text-sm">
            {[
              { href: '/for-pharmacies', label: 'For Pharmacies' },
              { href: '/for-clinics', label: 'For Clinics' },
              { href: '/for-hospitals', label: 'For Hospitals' },
              { href: '/register/pharmacist', label: 'Register Pharmacy' },
              { href: '/register/doctor', label: 'Join as Doctor' },
              { href: '/dashboard/pharmacist', label: 'Pharmacy Dashboard' },
              { href: '/dashboard/doctor', label: 'Doctor Dashboard' },
            ].map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-primary transition-colors">{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Contact */}
        <div>
          <h4 className="font-semibold text-white mb-4">Contact</h4>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              Bole Road, Addis Ababa, Ethiopia
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary shrink-0" />
              +251 911 000 000
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-primary shrink-0" />
              support@med-connect.et
            </li>
          </ul>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="border-t border-gray-800">
        <div className="container py-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-gray-500">
          <p>© {new Date().getFullYear()} Med-Connect. All rights reserved.</p>
          <p className="text-center max-w-lg">
            <strong>Healthcare Disclaimer:</strong> Med-Connect is an information platform. Always consult a qualified healthcare professional for medical advice. Do not use this platform as a substitute for professional medical care.
          </p>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-gray-300">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-gray-300">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
