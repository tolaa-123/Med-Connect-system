const { query } = require('../db');
const { AppError } = require('./errorHandler');

const restrictedWhenUnverified = new Set([
  'inventory.read',
  'inventory.write',
  'prescription.read',
  'prescription.update',
  'reservation.read',
  'reservation.update',
  'delivery.read',
  'delivery.update',
  'payment.record',
]);

const rolePermissions = {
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
};

const hasPermissionForRole = (role, permission) => {
  if (!permission) return true;
  const set = rolePermissions[String(role || '').toLowerCase()];
  return !!set && set.has(permission);
};

const normalizeVerification = (value) => {
  const v = String(value || '').toLowerCase();
  if (!v) return 'verified';
  return v;
};

const normalizeOwnerStatus = (value) => {
  const v = String(value || '').toLowerCase();
  if (!v) return 'active';
  return v;
};

const getUserPharmacyAccess = async (userId, queryFn = query) => {
  const owner = await queryFn(
    `SELECT p.id AS pharmacy_id,
            'owner'::text AS access_role,
            TRUE AS is_owner,
            p.verification_status,
            p.is_open,
            u.status AS owner_status
     FROM pharmacies p
     JOIN users u ON u.id = p.owner_id
     WHERE p.owner_id = $1
     LIMIT 1`,
    [userId]
  );

  if (owner.rows[0]) return owner.rows[0];

  const staff = await queryFn(
    `SELECT ps.pharmacy_id,
            ps.role AS access_role,
            FALSE AS is_owner,
            p.verification_status,
            p.is_open,
            owner.status AS owner_status
     FROM pharmacy_staff ps
     JOIN pharmacies p ON p.id = ps.pharmacy_id
     JOIN users owner ON owner.id = p.owner_id
     WHERE ps.user_id = $1
       AND ps.is_active = TRUE
       AND ps.status = 'active'
     ORDER BY ps.created_at DESC
     LIMIT 1`,
    [userId]
  );

  return staff.rows[0] || null;
};

const requirePharmacyAccess = async (userId, permission, queryFn = query) => {
  const access = await getUserPharmacyAccess(userId, queryFn);
  if (!access) throw new AppError('No pharmacy access found for this account', 404);

  const verificationStatus = normalizeVerification(access.verification_status);
  const ownerStatus = normalizeOwnerStatus(access.owner_status);

  if (verificationStatus === 'suspended' || ownerStatus === 'suspended') {
    throw new AppError('Pharmacy is suspended. Contact Med-Connect support.', 403);
  }

  if (restrictedWhenUnverified.has(permission) && verificationStatus !== 'verified') {
    throw new AppError('Pharmacy must be verified before performing this operation.', 403);
  }

  if (!access.is_owner && !hasPermissionForRole(access.access_role, permission)) {
    throw new AppError('Insufficient pharmacy permission for this action', 403);
  }

  return {
    pharmacyId: access.pharmacy_id,
    accessRole: access.access_role,
    isOwner: access.is_owner,
  };
};

const canAccessSpecificPharmacy = async (userId, pharmacyId, permission, queryFn = query) => {
  const owner = await queryFn(
    `SELECT p.id, p.verification_status, p.is_open, u.status AS owner_status
     FROM pharmacies p
     JOIN users u ON u.id = p.owner_id
     WHERE p.id = $1 AND p.owner_id = $2
     LIMIT 1`,
    [pharmacyId, userId]
  );

  if (owner.rows[0]) {
    const verificationStatus = normalizeVerification(owner.rows[0].verification_status);
    const ownerStatus = normalizeOwnerStatus(owner.rows[0].owner_status);
    if (verificationStatus === 'suspended' || ownerStatus === 'suspended') return null;
    if (restrictedWhenUnverified.has(permission) && verificationStatus !== 'verified') return null;
    return { isOwner: true, accessRole: 'owner' };
  }

  const staff = await queryFn(
    `SELECT ps.role, p.verification_status, p.is_open, owner.status AS owner_status
     FROM pharmacy_staff ps
     JOIN pharmacies p ON p.id = ps.pharmacy_id
     JOIN users owner ON owner.id = p.owner_id
     WHERE ps.pharmacy_id = $1
       AND ps.user_id = $2
       AND ps.is_active = TRUE
       AND ps.status = 'active'
     LIMIT 1`,
    [pharmacyId, userId]
  );

  if (!staff.rows[0]) return null;
  const verificationStatus = normalizeVerification(staff.rows[0].verification_status);
  const ownerStatus = normalizeOwnerStatus(staff.rows[0].owner_status);
  if (verificationStatus === 'suspended' || ownerStatus === 'suspended') return null;
  if (restrictedWhenUnverified.has(permission) && verificationStatus !== 'verified') return null;
  if (!hasPermissionForRole(staff.rows[0].role, permission)) return null;

  return { isOwner: false, accessRole: staff.rows[0].role };
};

module.exports = {
  requirePharmacyAccess,
  canAccessSpecificPharmacy,
  hasPermissionForRole,
};
