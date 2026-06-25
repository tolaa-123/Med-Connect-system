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
import { Stethoscope, Loader2, Eye, EyeOff, ChevronLeft, CheckCircle, Clock, Shield } from 'lucide-react'
import { toast } from 'sonner'

const schema = z.object({
  first_name: z.string().min(2, 'First name required'),
  last_name: z.string().min(2, 'Last name required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().regex(/^\+251[0-9]{9}$/, 'Phone must be +251XXXXXXXXX'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirm_password: z.string(),
  license_number: z.string().min(3, 'Medical license number is required'),
  specialization: z.string().min(2, 'Specialization is required'),
}).refine(d => d.password === d.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
})

type FormData = z.infer<typeof schema>

const specializations = [
  'General Practice', 'Internal Medicine', 'Pediatrics', 'Gynecology & Obstetrics',
  'Surgery', 'Cardiology', 'Dermatology', 'Orthopedics', 'Neurology',
  'Psychiatry', 'Ophthalmology', 'ENT', 'Radiology', 'Anesthesiology',
  'Emergency Medicine', 'Family Medicine', 'Oncology', 'Urology', 'Other',
]

export default function DoctorRegisterPage() {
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
        role: 'doctor',
        // license_number and specialization will be saved when they complete their profile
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
            Your doctor account has been created. Our team will verify your medical license and activate your account within 1-2 business days.
          </p>
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-6 text-left">
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-yellow-800 text-sm">Pending Verification</p>
                <p className="text-yellow-700 text-sm mt-1">
                  You can log in now and complete your profile. You'll receive an email once your account is verified.
                </p>
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <Button className="flex-1" onClick={() => router.push('/dashboard/doctor')}>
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
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-600">
                <Stethoscope className="h-6 w-6 text-white" />
              </div>
            </div>
            <CardTitle className="text-2xl">Doctor Registration</CardTitle>
            <CardDescription>Register as a certified doctor on Med-Connect</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Verification notice */}
            <div className="flex items-start gap-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg mb-5">
              <Shield className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-800">Verification Required</p>
                <p className="text-xs text-yellow-700 mt-0.5">
                  Your account will be reviewed by our team. You'll need to provide your medical license number. Verification takes 1-2 business days.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium mb-1 block">First Name</label>
                  <Input placeholder="Dr. Abebe" {...register('first_name')} />
                  {errors.first_name && <p className="text-xs text-red-500 mt-1">{errors.first_name.message}</p>}
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Last Name</label>
                  <Input placeholder="Kebede" {...register('last_name')} />
                  {errors.last_name && <p className="text-xs text-red-500 mt-1">{errors.last_name.message}</p>}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium mb-1 block">Medical License Number *</label>
                <Input placeholder="e.g. ETH-MED-12345" {...register('license_number')} />
                {errors.license_number && <p className="text-xs text-red-500 mt-1">{errors.license_number.message}</p>}
                <p className="text-xs text-muted-foreground mt-1">Your Ethiopian Medical Association license number</p>
              </div>

              <div>
                <label className="text-sm font-medium mb-1 block">Specialization *</label>
                <select
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  {...register('specialization')}
                >
                  <option value="">Select your specialization...</option>
                  {specializations.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                {errors.specialization && <p className="text-xs text-red-500 mt-1">{errors.specialization.message}</p>}
              </div>

              <div>
                <label className="text-sm font-medium mb-1 block">Email Address</label>
                <Input type="email" placeholder="doctor@hospital.et" {...register('email')} />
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

              <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Doctor Application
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
