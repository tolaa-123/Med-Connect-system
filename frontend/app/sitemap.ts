import type { MetadataRoute } from 'next'

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://med-connect.et'

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    '',
    '/about',
    '/contact',
    '/find-medicine',
    '/doctors',
    '/pharmacies',
    '/how-it-works',
    '/pricing',
    '/faq',
    '/request-demo',
    '/for-pharmacies',
    '/for-clinics',
    '/for-hospitals',
    '/privacy',
    '/terms',
  ]

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.7,
  }))
}
