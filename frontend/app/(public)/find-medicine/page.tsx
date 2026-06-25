'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { searchApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Search, MapPin, Loader2, Building2, Package, AlertCircle } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import dynamic from 'next/dynamic'

const PharmacyMap = dynamic(() => import('@/components/map/PharmacyMap'), { ssr: false })

function FindMedicineContent() {
  const searchParams = useSearchParams()
  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [results, setResults] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(
    searchParams.get('lat') ? { lat: parseFloat(searchParams.get('lat')!), lng: parseFloat(searchParams.get('lng')!) } : null
  )
  const [locating, setLocating] = useState(false)
  const [selectedPharmacy, setSelectedPharmacy] = useState<any>(null)

  const search = async (overrideQuery?: string, overrideLocation?: { lat: number; lng: number } | null) => {
    const q = overrideQuery !== undefined ? overrideQuery : query
    const loc = overrideLocation !== undefined ? overrideLocation : location
    if (!q.trim() && !loc) return
    setLoading(true)
    try {
      const params: any = {}
      if (q.trim()) params.q = q
      if (loc) { params.lat = loc.lat; params.lng = loc.lng }
      const { data } = await searchApi.medicines(params)
      setResults(data.data)
    } catch {
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (searchParams.get('q') || searchParams.get('lat')) search()
  }, [])

  const detectLocation = () => {
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setLocation(loc)
        setLocating(false)
        search(query, loc)
      },
      () => setLocating(false)
    )
  }

  // Group results by pharmacy
  const byPharmacy = results.reduce((acc: any, item: any) => {
    if (!acc[item.pharmacy_id]) {
      acc[item.pharmacy_id] = {
        id: item.pharmacy_id,
        name: item.pharmacy_name,
        phone: item.pharmacy_phone,
        address: item.pharmacy_address,
        city: item.pharmacy_city,
        is_open: item.is_open,
        latitude: item.latitude,
        longitude: item.longitude,
        distance_km: item.distance_km,
        medicines: [],
      }
    }
    acc[item.pharmacy_id].medicines.push(item)
    return acc
  }, {})

  const pharmacies = Object.values(byPharmacy)

  return (
    <div className="container py-8">
      <h1 className="text-2xl font-bold mb-6">Find Medicine</h1>

      {/* Search bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search medicine name..."
            className="pl-10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
          />
        </div>
        <Button variant="outline" onClick={detectLocation} disabled={locating} className="gap-2 shrink-0">
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
          {location ? 'Location Set' : 'Use Location'}
        </Button>
        <Button onClick={() => search()} disabled={loading} className="shrink-0">
          {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Search
        </Button>
      </div>

      {results.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Results list */}
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{pharmacies.length} pharmacies found</p>
            {(pharmacies as any[]).map((pharmacy: any) => (
              <Card
                key={pharmacy.id}
                className={`cursor-pointer transition-all hover:shadow-md ${selectedPharmacy?.id === pharmacy.id ? 'ring-2 ring-primary' : ''}`}
                onClick={() => setSelectedPharmacy(pharmacy)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-primary" />
                        <h3 className="font-semibold">{pharmacy.name}</h3>
                        <Badge variant={pharmacy.is_open ? 'success' : 'destructive'} className="text-xs">
                          {pharmacy.is_open ? 'Open' : 'Closed'}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{pharmacy.address}, {pharmacy.city}</p>
                    </div>
                    {pharmacy.distance_km && (
                      <span className="text-sm font-medium text-primary shrink-0">
                        {pharmacy.distance_km.toFixed(1)} km
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {pharmacy.medicines.map((med: any) => (
                      <div key={med.inventory_id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Package className="h-3 w-3 text-muted-foreground" />
                            <span className="text-sm font-medium">{med.medicine_name}</span>
                            {med.requires_prescription && (
                              <Badge variant="warning" className="text-xs">Rx</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{med.dosage_form} {med.strength}</p>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold text-primary">{formatCurrency(med.unit_price)}</div>
                          <div className="text-xs text-muted-foreground">{med.quantity} in stock</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button size="sm" className="w-full mt-3" asChild>
                    <a href={`/pharmacies/${pharmacy.id}`}>View Pharmacy & Reserve</a>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Map */}
          <div className="h-[600px] rounded-xl overflow-hidden border sticky top-20">
            <PharmacyMap
              pharmacies={pharmacies as any[]}
              selectedId={selectedPharmacy?.id}
              onSelect={setSelectedPharmacy}
              center={location ? [location.lat, location.lng] : [9.0192, 38.7525]}
            />
          </div>
        </div>
      )}

      {!loading && results.length === 0 && query && (
        <div className="text-center py-16 text-muted-foreground">
          <AlertCircle className="h-12 w-12 mx-auto mb-4 opacity-30" />
          <p>No medicines found. Try a different search term.</p>
        </div>
      )}
    </div>
  )
}

export default function FindMedicinePage() {
  return (
    <Suspense>
      <FindMedicineContent />
    </Suspense>
  )
}
