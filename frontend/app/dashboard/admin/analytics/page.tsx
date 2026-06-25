'use client'
import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { Button } from '@/components/ui/button'
import { Loader2, TrendingUp } from 'lucide-react'
import { formatCurrency, formatDate } from '@/lib/utils'

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState(30)

  const load = (p: number) => {
    setLoading(true)
    adminApi.analytics(p).then(({ data }) => setData(data.data)).catch(() => {}).finally(() => setLoading(false))
  }
  useEffect(() => { load(period) }, [period])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Platform Analytics</h2>
        <div className="flex gap-2">
          {[7, 30, 90].map(p => (
            <Button key={p} size="sm" variant={period === p ? 'default' : 'outline'} onClick={() => setPeriod(p)}>
              {p}d
            </Button>
          ))}
        </div>
      </div>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}

      {!loading && data && (
        <>
          <Card>
            <CardHeader><CardTitle className="text-base">Revenue (Last {period} days)</CardTitle></CardHeader>
            <CardContent>
              {data.revenue?.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={data.revenue}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickFormatter={d => new Date(d).toLocaleDateString('en-ET', { month: 'short', day: 'numeric' })} tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={v => `${v} ETB`} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: any) => [formatCurrency(v), 'Revenue']} labelFormatter={d => formatDate(d)} />
                    <Line type="monotone" dataKey="amount" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <TrendingUp className="h-10 w-10 mx-auto mb-2 opacity-30" />
                  <p>No revenue data for this period</p>
                </div>
              )}
            </CardContent>
          </Card>

          {data.top_medicines?.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">Top Selling Medicines</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.top_medicines} margin={{ bottom: 60 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" angle={-35} textAnchor="end" tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="total_sold" fill="#0ea5e9" name="Units Sold" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {data.user_growth?.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">User Growth</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.user_growth}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickFormatter={d => new Date(d).toLocaleDateString('en-ET', { month: 'short', day: 'numeric' })} tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="new_users" fill="#0ea5e9" name="New Users" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {data.revenue_per_pharmacy?.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">Revenue per Pharmacy</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={data.revenue_per_pharmacy} margin={{ bottom: 70 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" angle={-35} textAnchor="end" interval={0} tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v) => `${v}`} />
                    <Tooltip formatter={(v: any) => [formatCurrency(v), 'Revenue']} />
                    <Bar dataKey="revenue" fill="#14b8a6" name="Revenue" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {data.verification_stats?.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-base">Verification Status Breakdown</CardTitle></CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={data.verification_stats}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="total" fill="#f59e0b" name="Total" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

