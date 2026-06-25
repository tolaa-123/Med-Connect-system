'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { authApi, setTokens } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Building2, Loader2, Eye, EyeOff, ChevronLeft, CheckCircle, Clock, Shield } from 'lucide-react'
import { toast } from 'sonner'

const schema = z.object({
  first_name: z.string().min(2, 'First name required'),
  last_name: z.string().min(2, 'Last name required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().regex(/^\+251[0-9]{9}$/, 'Phone must be +251XXXXXXXXX'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirm_password: z.string(),
  pharmacy_license: z.string().min(3, 'Pharmacy license number is required'),
  pharmacy_name: z.string().min(2, 'Pharmacy name is required'),
}).refine(d => d.password === d.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
})

type FormData = z.infer<typeof schema>

export default function PharmacistRegisterPage() {
  const router = useRouter()
  const [showPw, setShowPw] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormData) => {
    try {
      const res = await authApi.register({
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        phone: data.phone,
        password: data.password,
        role: 'pharmacist',
      })
      setTokens(res.data.data.accessToken, res.data.data.refreshToken)
      setSubmitted(true)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Registration failed. Please try again.')
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <div className="flex justify-center mb-4">
            <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
          </div>
          <h2 className="text-2xl font-bold mb-2">Application Submitted!</h2>
          <p className="text-muted-foreground mb-6">
            Your pharmacist account has been created. Our team will verify your pharmacy license and activate your account within 1-2 business days.
          </p>
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-6 text-left">
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-yellow-800 text-sm">Next Steps</p>
                <ul className="text-yellow-700 text-sm mt-1 space-y-1">
                  <li>1. Log in to your dashboard</li>
                  <li>2. Register your pharmacy details</li>
                  <li>3. Wait for admin verification (1-2 days)</li>
                  <li>4. Start managing your inventory</li>
                </ul>
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <Button className="flex-1" onClick={() => router.push('/dashboard/pharmacist')}>
              Go to Dashboard
            </Button>
            <Button variant="outline" className="flex-1" onClick={() => router.push('/login')}>
              Login Later
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-3 mb-6">
          <Link href="/register" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-gray-700">
            <ChevronLeft className="h-4 w-4" /> Back
          </Link>
        </div>

        <Card>
          <CardHeader className="text-center pb-4">
            <div className="flex justify-center mb-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-600">
                <Building2 className="h-6 w-6 text-white" />
              </div>
            </div>
            <CardTitle className="text-2xl">Pharmacist Registration</CardTitle>
            <CardDescription>Register your pharmacy on Med-Connect</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Verification notice */}
            <div className="flex items-start gap-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg mb-5">
              <Shield className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-800">Verification Required</p>
                <p className="text-xs text-yellow-700 mt-0.5">
                  Your pharmacy license will be verified by our team. After approval, you can add your pharmacy details and start managing inventory.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="p-3 bg-gray-50 rounded-lg border">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Pharmacy Information</p>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Pharmacy Name *</label>
                    <Input placeholder="e.g. Addis Pharmacy" {...register('pharmacy_name')} />
                    {errors.pharmacy_name && <p className="text-xs text-red-500 mt-1">{errors.pharmacy_name.message}</p>}
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Pharmacy License Number *</label>
                    <Input placeholder="e.g. ETH-PHARM-12345" {...register('pharmacy_license')} />
                    {errors.pharmacy_license && <p className="text-xs text-red-500 mt-1">{errors.pharmacy_license.message}</p>}
                    <p className="text-xs text-muted-foreground mt-1">Ethiopian Food and Drug Authority license number</p>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-gray-50 rounded-lg border">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Account Owner</p>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium mb-1 block">First Name</label>
                      <Input placeholder="Abebe" {...register('first_name')} />
                      {errors.first_name && <p className="text-xs text-red-500 mt-1">{errors.first_name.message}</p>}
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1 block">Last Name</label>
                      <Input placeholder="Kebede" {...register('last_name')} />
                      {errors.last_name && <p className="text-xs text-red-500 mt-1">{errors.last_name.message}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Email Address</label>
                    <Input type="email" placeholder="pharmacy@example.et" {...register('email')} />
                    {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Phone Number</label>
                    <Input placeholder="+251911234567" {...register('phone')} />
                    {errors.phone && <p className="text-xs text-red-500 mt-1">{errors.phone.message}</p>}
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Password</label>
                    <div className="relative">
                      <Input type={showPw ? 'text' : 'password'} placeholder="Min. 8 characters" {...register('password')} />
                      <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setShowPw(!showPw)}>
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Confirm Password</label>
                    <Input type="password" placeholder="Repeat password" {...register('confirm_password')} />
                    {errors.confirm_password && <p className="text-xs text-red-500 mt-1">{errors.confirm_password.message}</p>}
                  </div>
                </div>
              </div>

              <Button type="submit" className="w-full bg-purple-600 hover:bg-purple-700" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Pharmacy Application
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground mt-4">
              Already have an account?{' '}
              <Link href="/login" className="text-primary font-medium hover:underline">Sign in</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
