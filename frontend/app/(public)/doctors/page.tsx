'use client'

import { useState, useEffect } from 'react'
import { doctorsApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Search, Star, MapPin, Clock, Stethoscope } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import Link from 'next/link'

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [specialization, setSpecialization] = useState('')
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await doctorsApi.list({ search, specialization })
      setDoctors(data.data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const specializations = ['General Practice', 'Cardiology', 'Pediatrics', 'Gynecology', 'Dermatology', 'Orthopedics', 'Neurology', 'Psychiatry']

  return (
    <div className="container py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Find Doctors</h1>
        <p className="text-muted-foreground">Book appointments with certified doctors</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search doctor name..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
        </div>
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          value={specialization}
          onChange={(e) => setSpecialization(e.target.value)}
        >
          <option value="">All Specializations</option>
          {specializations.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button onClick={load} disabled={loading}>Search</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {doctors.map((doc) => (
          <Card key={doc.id} className="hover:shadow-md transition-shadow">
            <CardContent className="p-5">
              <div className="flex items-start gap-3 mb-3">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg shrink-0">
                  {doc.first_name?.[0]}{doc.last_name?.[0]}
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold">Dr. {doc.first_name} {doc.last_name}</h3>
                  <p className="text-sm text-muted-foreground">{doc.specialization}</p>
                  {doc.clinic_name && <p className="text-xs text-muted-foreground">{doc.clinic_name}</p>}
                </div>
              </div>
              <div className="space-y-1.5 text-sm text-muted-foreground mb-4">
                {doc.city && <div className="flex items-center gap-1"><MapPin className="h-3 w-3" />{doc.city}</div>}
                {doc.available_from && <div className="flex items-center gap-1"><Clock className="h-3 w-3" />{doc.available_from} - {doc.available_to}</div>}
                {doc.rating > 0 && <div className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{doc.rating} ({doc.total_reviews} reviews)</div>}
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Consultation fee</p>
                  <p className="font-semibold text-primary">{formatCurrency(doc.consultation_fee)}</p>
                </div>
                <Badge variant={doc.is_available ? 'success' : 'secondary'}>
                  {doc.is_available ? 'Available' : 'Unavailable'}
                </Badge>
              </div>
              <Button className="w-full mt-3" asChild>
                <Link href={`/doctors/${doc.id}`}>Book Appointment</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
        {!loading && doctors.length === 0 && (
          <div className="col-span-3 text-center py-12 text-muted-foreground">
            <Stethoscope className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>No doctors found</p>
          </div>
        )}
      </div>
    </div>
  )
}
