'use client'

import { useState, useEffect } from 'react'
import { pharmaciesApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Search, MapPin, Phone, Star, Clock } from 'lucide-react'
import Link from 'next/link'
import dynamic from 'next/dynamic'

const PharmacyMap = dynamic(() => import('@/components/map/PharmacyMap'), { ssr: false })

export default function PharmaciesPage() {
  const [pharmacies, setPharmacies] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<any>(null)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await pharmaciesApi.list({ search })
      setPharmacies(data.data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  return (
    <div className="container py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Find Pharmacies</h1>
        <p className="text-muted-foreground">Browse verified pharmacies across Ethiopia</p>
      </div>

      <div className="flex gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search pharmacy name..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
        </div>
        <Button onClick={load} disabled={loading}>Search</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          {pharmacies.map((ph) => (
            <Card key={ph.id} className={`cursor-pointer hover:shadow-md transition-shadow ${selected?.id === ph.id ? 'ring-2 ring-primary' : ''}`} onClick={() => setSelected(ph)}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-semibold">{ph.name}</h3>
                    <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                      <MapPin className="h-3 w-3" /> {ph.address}, {ph.city}
                    </div>
                  </div>
                  <Badge variant={ph.is_open ? 'success' : 'destructive'}>{ph.is_open ? 'Open' : 'Closed'}</Badge>
                </div>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  {ph.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{ph.phone}</span>}
                  {ph.opening_time && <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{ph.opening_time} - {ph.closing_time}</span>}
                  {ph.rating > 0 && <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{ph.rating}</span>}
                </div>
                <Button size="sm" className="mt-3 w-full" asChild>
                  <Link href={`/pharmacies/${ph.id}`}>View Details</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
          {!loading && pharmacies.length === 0 && (
            <p className="text-center text-muted-foreground py-12">No pharmacies found</p>
          )}
        </div>
        <div className="h-[600px] rounded-xl overflow-hidden border sticky top-20">
          <PharmacyMap pharmacies={pharmacies} selectedId={selected?.id} onSelect={setSelected} />
        </div>
      </div>
    </div>
  )
}
