import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number | string, currency = 'ETB') {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount
  if (isNaN(num)) return '0 ETB'
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(num)
}

export function formatDate(date: string | Date | null | undefined) {
  if (!date) return '—'
  try {
    return new Intl.DateTimeFormat('en-ET', { dateStyle: 'medium' }).format(new Date(date))
  } catch {
    return String(date)
  }
}

export function formatDateTime(date: string | Date | null | undefined) {
  if (!date) return '—'
  try {
    return new Intl.DateTimeFormat('en-ET', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(date))
  } catch {
    return String(date)
  }
}

/** Format PostgreSQL TIME value (HH:MM:SS) to HH:MM */
export function formatTime(time: string | null | undefined) {
  if (!time) return '—'
  return time.substring(0, 5)
}

export function getInitials(firstName: string, lastName: string) {
  return `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase()
}

export function getStatusColor(status: string) {
  const map: Record<string, string> = {
    active:           'bg-green-100 text-green-800',
    pending:          'bg-yellow-100 text-yellow-800',
    pending_verification: 'bg-yellow-100 text-yellow-800',
    confirmed:        'bg-blue-100 text-blue-800',
    completed:        'bg-green-100 text-green-800',
    cancelled:        'bg-red-100 text-red-800',
    suspended:        'bg-red-100 text-red-800',
    inactive:         'bg-gray-100 text-gray-600',
    verified:         'bg-green-100 text-green-800',
    rejected:         'bg-red-100 text-red-800',
    issued:           'bg-blue-100 text-blue-800',
    draft:            'bg-gray-100 text-gray-600',
    sent_to_pharmacy: 'bg-purple-100 text-purple-800',
    dispensed:        'bg-green-100 text-green-800',
    ready_for_pickup: 'bg-purple-100 text-purple-800',
    scheduled:        'bg-blue-100 text-blue-800',
    no_show:          'bg-red-100 text-red-800',
    failed:           'bg-red-100 text-red-800',
  }
  return map[status] || 'bg-gray-100 text-gray-800'
}

export function truncate(str: string, maxLength: number) {
  if (!str) return ''
  return str.length > maxLength ? str.substring(0, maxLength) + '...' : str
}
