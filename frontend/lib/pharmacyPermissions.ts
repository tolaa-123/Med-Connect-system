export type PharmacyAccessRole = 'owner' | 'staff' | 'cashier' | null | undefined

const rolePermissions: Record<string, Set<string>> = {
  owner: new Set([
    'pharmacy.read',
    'pharmacy.write',
    'inventory.read',
    'inventory.write',
    'prescription.read',
    'prescription.update',
    'reservation.read',
    'reservation.update',
    'delivery.read',
    'delivery.update',
    'payment.record',
    'staff.manage',
    'billing.manage',
  ]),
  staff: new Set([
    'pharmacy.read',
    'inventory.read',
    'inventory.write',
    'prescription.read',
    'prescription.update',
    'reservation.read',
    'reservation.update',
    'delivery.read',
    'delivery.update',
    'payment.record',
  ]),
  cashier: new Set([
    'pharmacy.read',
    'reservation.read',
    'reservation.update',
    'delivery.read',
    'payment.record',
  ]),
}

export const hasPharmacyPermission = (role: PharmacyAccessRole, permission: string): boolean => {
  const normalized = String(role || '').toLowerCase()
  const permissions = rolePermissions[normalized]
  return !!permissions && permissions.has(permission)
}
