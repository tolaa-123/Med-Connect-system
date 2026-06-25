'use client'
import { useEffect, useState } from 'react'
import { doctorsApi } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Users, Search, Loader2, Phone, Mail, FileText, History } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { toast } from 'sonner'

export default function DoctorPatientsPage() {
  const [patients, setPatients] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    doctorsApi.myPatients()
      .then(({ data }) => setPatients(data.data))
      .catch(() => toast.error('Failed to load patients'))
      .finally(() => setLoading(false))
  }, [])

  const filtered = patients.filter(p =>
    `${p.first_name} ${p.last_name} ${p.email} ${p.phone}`.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">My Patients</h2>
        <p className="text-sm text-muted-foreground">{patients.length} total patients</p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search patients..."
          className="pl-10"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      {!loading && filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No patients found</p>
          <p className="text-sm mt-1">Patients appear here after you issue them a prescription</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((p) => (
          <Card key={p.id} className="hover:shadow-sm transition-shadow">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary shrink-0">
                  {p.first_name?.[0]}{p.last_name?.[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{p.first_name} {p.last_name}</p>
                  <div className="flex flex-col gap-0.5 mt-1">
                    {p.email && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Mail className="h-3 w-3" />{p.email}
                      </span>
                    )}
                    {p.phone && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Phone className="h-3 w-3" />{p.phone}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Last visit: {formatDate(p.last_visit)}</p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Button size="sm" variant="outline" className="gap-1" asChild>
                    <Link href={`/dashboard/doctor/patients/${p.id}`}>
                      <History className="h-3.5 w-3.5" />
                      History
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1" asChild>
                    <Link href={`/dashboard/doctor/prescriptions/new?patient_id=${p.id}`}>
                      <FileText className="h-3.5 w-3.5" />
                      Prescribe
                    </Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

