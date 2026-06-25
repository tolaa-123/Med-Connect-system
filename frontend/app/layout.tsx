import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/contexts/AuthContext'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: {
    default: 'Med-Connect | Find Medicines Instantly',
    template: '%s | Med-Connect',
  },
  description: 'Ethiopia\'s integrated pharmacy and clinic management platform. Find medicines nearby, manage prescriptions, and book doctors.',
  keywords: ['pharmacy', 'medicine', 'doctor', 'prescription', 'Ethiopia', 'healthcare', 'Addis Ababa', 'Chapa'],
  authors: [{ name: 'Med-Connect' }],
  creator: 'Med-Connect',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://med-connect.et'),
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
  },
  openGraph: {
    title: 'Med-Connect',
    description: 'Find Medicines Instantly Across Nearby Pharmacies in Ethiopia',
    type: 'website',
    locale: 'en_ET',
    siteName: 'Med-Connect',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Med-Connect',
    description: 'Find Medicines Instantly Across Nearby Pharmacies in Ethiopia',
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <AuthProvider>
          {children}
          <Toaster
            position="top-right"
            richColors
            closeButton
            duration={4000}
          />
        </AuthProvider>
      </body>
    </html>
  )
}
