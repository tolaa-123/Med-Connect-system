const test = require('node:test');
const assert = require('node:assert/strict');

const {
  requirePharmacyAccess,
  canAccessSpecificPharmacy,
  hasPermissionForRole,
} = require('../src/middleware/pharmacyAccess');

test('owner always gets pharmacy access for required permission', async () => {
  const mockQuery = async (sql) => {
    if (sql.includes('FROM pharmacies') && sql.includes('owner_id')) {
      return { rows: [{ pharmacy_id: 'ph-1', access_role: 'owner', is_owner: true }] };
    }
    return { rows: [] };
  };

  const access = await requirePharmacyAccess('user-1', 'inventory.write', mockQuery);
  assert.equal(access.pharmacyId, 'ph-1');
  assert.equal(access.isOwner, true);
});

test('staff role permission matrix allows inventory write for staff', () => {
  assert.equal(hasPermissionForRole('staff', 'inventory.write'), true);
});

test('cashier role permission matrix blocks inventory write', () => {
  assert.equal(hasPermissionForRole('cashier', 'inventory.write'), false);
});

test('canAccessSpecificPharmacy denies cashier prescription updates', async () => {
  const mockQuery = async (sql) => {
    if (sql.includes('FROM pharmacies') && sql.includes('owner_id')) {
      return { rows: [] };
    }
    if (sql.includes('FROM pharmacy_staff')) {
      return { rows: [{ role: 'cashier' }] };
    }
    return { rows: [] };
  };

  const access = await canAccessSpecificPharmacy('user-2', 'ph-2', 'prescription.update', mockQuery);
  assert.equal(access, null);
});

test('canAccessSpecificPharmacy allows staff prescription updates', async () => {
  const mockQuery = async (sql) => {
    if (sql.includes('FROM pharmacies') && sql.includes('owner_id')) {
      return { rows: [] };
    }
    if (sql.includes('FROM pharmacy_staff')) {
      return { rows: [{ role: 'staff' }] };
    }
    return { rows: [] };
  };

  const access = await canAccessSpecificPharmacy('user-3', 'ph-3', 'prescription.update', mockQuery);
  assert.deepEqual(access, { isOwner: false, accessRole: 'staff' });
});
