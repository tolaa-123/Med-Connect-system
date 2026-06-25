import axios, { AxiosError } from 'axios'
import Cookies from 'js-cookie'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
})

// ─── Token helpers ────────────────────────────────────────────────────────────
export const getToken = (): string | null => {
  // Try cookie first, then localStorage fallback
  return Cookies.get('accessToken') || (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null)
}

export const setTokens = (accessToken: string, refreshToken: string) => {
  // Set in both cookie and localStorage for reliability
  Cookies.set('accessToken', accessToken, { expires: 7, sameSite: 'lax' })
  Cookies.set('refreshToken', refreshToken, { expires: 30, sameSite: 'lax' })
  if (typeof window !== 'undefined') {
    localStorage.setItem('accessToken', accessToken)
    localStorage.setItem('refreshToken', refreshToken)
  }
}

export const clearTokens = () => {
  Cookies.remove('accessToken')
  Cookies.remove('refreshToken')
  if (typeof window !== 'undefined') {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
  }
}

export const getRefreshToken = (): string | null => {
  return Cookies.get('refreshToken') || (typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null)
}

// ─── Request interceptor: attach token ───────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// ─── Response interceptor: auto-refresh on 401 ───────────────────────────────
let isRefreshing = false
let failedQueue: Array<{ resolve: (v: any) => void; reject: (e: any) => void }> = []

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)))
  failedQueue = []
}

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as any
    if (error.response?.status === 401 && !original._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then((token) => {
          original.headers.Authorization = `Bearer ${token}`
          return api(original)
        })
      }

      original._retry = true
      isRefreshing = true

      const refreshToken = getRefreshToken()
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken })
          const newToken = data.data.accessToken
          setTokens(newToken, data.data.refreshToken || refreshToken)
          api.defaults.headers.common.Authorization = `Bearer ${newToken}`
          processQueue(null, newToken)
          original.headers.Authorization = `Bearer ${newToken}`
          return api(original)
        } catch (refreshError) {
          processQueue(refreshError, null)
          clearTokens()
          if (typeof window !== 'undefined') window.location.href = '/login'
          return Promise.reject(refreshError)
        } finally {
          isRefreshing = false
        }
      } else {
        clearTokens()
        if (typeof window !== 'undefined') window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  register:        (data: any)                  => api.post('/auth/register', data),
  login:           (data: any)                  => api.post('/auth/login', data),
  logout:          (refreshToken: string)       => api.post('/auth/logout', { refreshToken }),
  refresh:         (refreshToken: string)       => api.post('/auth/refresh', { refreshToken }),
  me:              ()                           => api.get('/auth/me'),
  verifyEmail:     (token: string)              => api.post('/auth/verify-email', { token }),
  sendOtp:         ()                           => api.post('/auth/send-otp'),
  verifyOtp:       (otp: string)                => api.post('/auth/verify-otp', { otp }),
  forgotPassword:  (email: string)              => api.post('/auth/forgot-password', { email }),
  resetPassword:   (token: string, password: string) => api.post('/auth/reset-password', { token, password }),
}

// ─── Search ───────────────────────────────────────────────────────────────────
export const searchApi = {
  medicines:  (params: any) => api.get('/search/medicines', { params }),
  pharmacies: (params: any) => api.get('/search/pharmacies', { params }),
  doctors:    (params: any) => api.get('/search/doctors', { params }),
}

export const publicApi = {
  requestDemo: (data: {
    full_name: string
    company_name: string
    email: string
    phone: string
    business_type: 'pharmacy' | 'clinic' | 'hospital' | 'other'
    branches?: number
    notes?: string
  }) => api.post('/public/demo-request', data),
  verifyPrescription: (code: string) => api.get(`/public/prescriptions/verify/${code}`),
  verifyReceipt: (code: string) => api.get(`/public/receipts/verify/${code}`),
}

// ─── Medicines ────────────────────────────────────────────────────────────────
export const medicinesApi = {
  list:       (params?: any)              => api.get('/medicines', { params }),
  get:        (id: string)               => api.get(`/medicines/${id}`),
  categories: ()                         => api.get('/medicines/categories'),
  create:     (data: any)                => api.post('/medicines', data),
  update:     (id: string, data: any)    => api.put(`/medicines/${id}`, data),
  deactivate: (id: string)               => api.delete(`/medicines/${id}`),
}

// ─── Pharmacies ───────────────────────────────────────────────────────────────
export const pharmaciesApi = {
  list:       (params?: any)              => api.get('/pharmacies', { params }),
  get:        (id: string)               => api.get(`/pharmacies/${id}`),
  create:     (data: any)                => api.post('/pharmacies', data),
  update:     (id: string, data: any)    => api.put(`/pharmacies/${id}`, data),
  myPharmacy: ()                         => api.get('/pharmacies/me/pharmacy'),
  uploadLogo: (id: string, file: File)   => {
    const form = new FormData()
    form.append('logo', file)
    return api.post(`/pharmacies/${id}/logo`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  uploadLicense: (id: string, file: File) => {
    const form = new FormData()
    form.append('license', file)
    return api.post(`/pharmacies/${id}/license`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
}

// ─── Inventory ────────────────────────────────────────────────────────────────
export const inventoryApi = {
  list:      (params?: any)              => api.get('/inventory', { params }),
  alerts:    ()                          => api.get('/inventory/alerts'),
  resolveAlert: (id: string, action: 'acknowledge' | 'mark_unavailable') => api.put(`/inventory/alerts/${id}/resolve`, { action }),
  analytics: (params?: any)             => api.get('/inventory/analytics', { params }),
  history:   (params?: any)             => api.get('/inventory/history', { params }),
  add:       (data: any)                 => api.post('/inventory', data),
  update:    (id: string, data: any)     => api.put(`/inventory/${id}`, data),
  remove:    (id: string)                => api.delete(`/inventory/${id}`),
  restore:   (id: string)                => api.put(`/inventory/${id}/restore`),
}

// ─── Doctors ──────────────────────────────────────────────────────────────────
export const doctorsApi = {
  list:       (params?: any)             => api.get('/doctors', { params }),
  get:        (id: string)              => api.get(`/doctors/${id}`),
  myProfile:  ()                        => api.get('/doctors/me/profile'),
  saveProfile:(data: any)               => api.post('/doctors/profile', data),
  myPatients: ()                        => api.get('/doctors/me/patients'),
  patientHistory: (patientId: string)   => api.get(`/doctors/me/patients/${patientId}`),
}

// ─── Prescriptions ────────────────────────────────────────────────────────────
export const prescriptionsApi = {
  list:           ()                                    => api.get('/prescriptions'),
  get:            (id: string)                         => api.get(`/prescriptions/${id}`),
  create:         (data: any)                          => api.post('/prescriptions', data),
  update:         (id: string, data: any)              => api.put(`/prescriptions/${id}`, data),
  remove:         (id: string)                         => api.delete(`/prescriptions/${id}`),
  sign:           (id: string)                         => api.put(`/prescriptions/${id}/sign`),
  sendToPharmacy: (id: string, pharmacyId: string)     => api.put(`/prescriptions/${id}/send-to-pharmacy`, { pharmacy_id: pharmacyId }),
  accept:         (id: string)                         => api.put(`/prescriptions/${id}/accept`),
  dispense:       (id: string)                         => api.put(`/prescriptions/${id}/dispense`),
  reject:         (id: string, reason?: string)        => api.put(`/prescriptions/${id}/reject`, { reason }),
  upload:         (file: File)                         => {
    const form = new FormData()
    form.append('prescription', file)
    return api.post('/prescriptions/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
}

// ─── Appointments ─────────────────────────────────────────────────────────────
export const appointmentsApi = {
  list:         ()                                    => api.get('/appointments'),
  get:          (id: string)                         => api.get(`/appointments/${id}`),
  book:         (data: any)                          => api.post('/appointments', data),
  updateStatus: (id: string, status: string)         => api.put(`/appointments/${id}/status`, { status }),
  reschedule:   (id: string, data: { appointment_date: string; appointment_time: string }) => api.put(`/appointments/${id}/reschedule`, data),
  slots:        (doctorId: string, date: string)     => api.get(`/appointments/doctor/${doctorId}/slots`, { params: { date } }),
}

// ─── Reservations ─────────────────────────────────────────────────────────────
export const reservationsApi = {
  list:         (params?: any)                        => api.get('/reservations', { params }),
  get:          (id: string)                         => api.get(`/reservations/${id}`),
  create:       (data: any)                          => api.post('/reservations', data),
  updateStatus: (id: string, status: string)         => api.put(`/reservations/${id}/status`, { status }),
  reject:       (id: string, reason?: string)        => api.put(`/reservations/${id}/reject`, { reason }),
}

// ─── Payments ─────────────────────────────────────────────────────────────────
export const paymentsApi = {
  initiate: (data: any)          => api.post('/payments/initiate', data),
  verify:   (txRef: string)      => api.post(`/payments/verify/${txRef}`),
  history:  ()                   => api.get('/payments/history'),
  manual:   (data: any)          => api.post('/payments/manual', data),
  receipt:  (paymentId: string)  => api.get(`/payments/${paymentId}/receipt`),
}

export const refundsApi = {
  request:  (paymentId: string, reason?: string) => api.post('/refunds/request', { payment_id: paymentId, reason }),
  my:       ()                                    => api.get('/refunds/my'),
}

export const deliveriesApi = {
  list:           ()                                                      => api.get('/deliveries'),
  request:        (data: { reservation_id: string; delivery_address: string; delivery_phone: string; delivery_note?: string }) => api.post('/deliveries', data),
  updateStatus:   (id: string, status: 'accepted' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled' | 'failed', note?: string) => api.put(`/deliveries/${id}/status`, { status, note }),
}

export const subscriptionsApi = {
  plans:             ()                                              => api.get('/subscriptions/plans'),
  me:                ()                                              => api.get('/subscriptions/me'),
  myInvoices:        ()                                              => api.get('/subscriptions/invoices/my'),
  branches:          ()                                              => api.get('/subscriptions/branches'),
  createBranch:      (data: { name: string; code?: string; address?: string; city?: string; sub_city?: string; latitude?: number; longitude?: number }) => api.post('/subscriptions/branches', data),
  updateOrganization:(data: { name?: string; legal_name?: string; email?: string; phone?: string }) => api.put('/subscriptions/organization', data),
  checkout:          (plan_code: 'starter' | 'growth' | 'enterprise', billing_cycle: 'monthly' | 'yearly') => api.post('/subscriptions/checkout', { plan_code, billing_cycle }),
  cancel:            ()                                              => api.put('/subscriptions/cancel'),
  adminOverview:     ()                                              => api.get('/subscriptions/admin/overview'),
  adminMarkPaid:     (invoiceId: string, payment_reference?: string) => api.put(`/subscriptions/admin/invoices/${invoiceId}/mark-paid`, { payment_reference }),
}

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationsApi = {
  list:       (params?: any)     => api.get('/notifications', { params }),
  markRead:   (id: string)       => api.put(`/notifications/${id}/read`),
  markAllRead:()                 => api.put('/notifications/read-all'),
  delete:     (id: string)       => api.delete(`/notifications/${id}`),
}

export const reportsApi = {
  exportCsv: (type: 'sales' | 'inventory' | 'reservations' | 'payments', period = 30) =>
    api.get('/reports/export', { params: { type, period }, responseType: 'blob' }),
}

// ─── Admin ────────────────────────────────────────────────────────────────────
export const adminApi = {
  dashboard:           ()                                    => api.get('/admin/dashboard'),
  users:               (params?: any)                       => api.get('/admin/users', { params }),
  updateUserStatus:    (id: string, status: string)         => api.put(`/admin/users/${id}/status`, { status }),
  resetUserPassword:   (id: string, temp_password?: string) => api.put(`/admin/users/${id}/reset-password`, { temp_password }),
  deactivateUser:      (id: string)                         => api.delete(`/admin/users/${id}`),
  doctors:             (params?: any)                       => api.get('/admin/doctors', { params }),
  pharmacies:          (params?: any)                       => api.get('/admin/pharmacies', { params }),
  verifyDoctor:        (id: string, status: string, reason?: string) => api.put(`/admin/doctors/${id}/verify`, { status, reason }),
  verifyPharmacy:      (id: string, status: string, reason?: string) => api.put(`/admin/pharmacies/${id}/verify`, { status, reason }),
  suspendPharmacy:     (id: string, reason?: string)        => api.put(`/admin/pharmacies/${id}/suspend`, { reason }),
  pendingVerifications:()                                   => api.get('/admin/pending-verifications'),
  analytics:           (period?: number)                    => api.get('/admin/analytics', { params: { period } }),
  config:              ()                                   => api.get('/admin/config'),
  updateConfig:        (key: string, value: string)         => api.put(`/admin/config/${key}`, { value }),
  categories:          ()                                   => api.get('/admin/categories'),
  createCategory:      (data: any)                          => api.post('/admin/categories', data),
  updateCategory:      (id: string, data: any)              => api.put(`/admin/categories/${id}`, data),
  deleteCategory:      (id: string)                         => api.delete(`/admin/categories/${id}`),
  payments:            (params?: any)                       => api.get('/admin/payments', { params }),
  refundPayment:       (id: string, reason?: string)        => api.post(`/admin/payments/${id}/refund`, { reason }),
  refunds:             (params?: any)                       => api.get('/admin/refunds', { params }),
  approveRefund:       (id: string, note?: string)          => api.put(`/admin/refunds/${id}/approve`, { note }),
  rejectRefund:        (id: string, note: string)           => api.put(`/admin/refunds/${id}/reject`, { note }),
  demoRequests:        (params?: any)                       => api.get('/admin/demo-requests', { params }),
  updateDemoRequestStatus: (id: string, status: 'new' | 'contacted' | 'qualified' | 'closed_won' | 'closed_lost') => api.put(`/admin/demo-requests/${id}/status`, { status }),
  auditLogs:           (params?: any)                       => api.get('/admin/audit-logs', { params }),
  exportCsv:           (type: 'users' | 'payments' | 'reservations' | 'audit-logs') => api.get(`/admin/exports/${type}.csv`, { responseType: 'blob' }),
  exportPdf:           (type: 'users' | 'payments' | 'reservations' | 'audit-logs') => api.get(`/admin/exports/${type}.pdf`, { responseType: 'blob' }),
}

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersApi = {
  profile:        ()                  => api.get('/users/profile'),
  updateProfile:  (data: any)         => api.put('/users/profile', data),
  changePassword: (data: any)         => api.put('/users/change-password', data),
  searchPatients: (q: string)         => api.get('/users/search', { params: { q } }),
  uploadAvatar:   (file: File)        => {
    const form = new FormData()
    form.append('avatar', file)
    return api.post('/users/profile/avatar', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
}

// ─── Reviews ──────────────────────────────────────────────────────────────────
export const reviewsApi = {
  forDoctor:      (doctorId: string)                                    => api.get(`/reviews/doctor/${doctorId}`),
  forPharmacy:    (pharmacyId: string)                                  => api.get(`/reviews/pharmacy/${pharmacyId}`),
  reviewDoctor:   (doctorId: string, data: { rating: number; comment?: string }) => api.post(`/reviews/doctor/${doctorId}`, data),
  reviewPharmacy: (pharmacyId: string, data: { rating: number; comment?: string }) => api.post(`/reviews/pharmacy/${pharmacyId}`, data),
  delete:         (id: string)                                          => api.delete(`/reviews/${id}`),
}

export const pharmacyStaffApi = {
  list:            ()                                  => api.get('/pharmacy-staff'),
  invite:          (data: { email: string; role: string }) => api.post('/pharmacy-staff/invite', data),
  updateRole:      (id: string, role: string)         => api.put(`/pharmacy-staff/${id}/role`, { role }),
  updateStatus:    (id: string, is_active: boolean)   => api.put(`/pharmacy-staff/${id}`, { is_active }),
  remove:          (id: string)                       => api.delete(`/pharmacy-staff/${id}`),
}

export const chatbotApi = {
  listConversations: () => api.get('/chatbot/conversations'),
  createConversation: (title?: string) => api.post('/chatbot/conversations', { title }),
  getMessages: (conversationId: string) => api.get(`/chatbot/conversations/${conversationId}/messages`),
  sendMessage: (payload: { conversation_id: string; message: string; location?: { lat?: number; lng?: number; radius?: number }; quick_intent?: string; inventory_id?: string; quantity?: number }) => api.post('/chatbot/message', payload),
  uploadFile: (conversationId: string, file: File) => {
    const form = new FormData()
    form.append('conversation_id', conversationId)
    form.append('file', file)
    return api.post('/chatbot/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

export default api
