/**
 * Background scheduler — uses node-cron for production-safe scheduling.
 * Install: npm install node-cron
 */
const cron = require('node-cron');
const { query, getClient } = require('../db');
const { notifyUser } = require('./notifications');

const getConfigInt = async (key, fallbackValue) => {
  try {
    const result = await query('SELECT value FROM system_config WHERE key = $1', [key]);
    const parsed = parseInt(result.rows[0]?.value, 10);
    return Number.isFinite(parsed) ? parsed : fallbackValue;
  } catch {
    return fallbackValue;
  }
};

const recordAdjustment = async (client, {
  inventoryId, pharmacyId, adjustedBy, type,
  quantityBefore, quantityChange, reason, referenceId,
}) => {
  await client.query(
    `INSERT INTO inventory_adjustments
       (inventory_id, pharmacy_id, adjusted_by, user_id, adjustment_type,
        quantity_before, quantity_change, quantity_after, reason, reference_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      inventoryId,
      pharmacyId,
      adjustedBy,
      adjustedBy,
      type,
      quantityBefore,
      quantityChange,
      quantityBefore + quantityChange,
      reason || null,
      referenceId || null,
    ]
  );
};

// ─── Expiry alerts (daily at 08:00 EAT) ──────────────────────────────────────
const runExpiryAlerts = async () => {
  try {
    const expiryAlertDays = await getConfigInt('expiry_alert_days', 30);

    // Only alert if last_alert_sent_at is null or > 24h ago
    const expiring = await query(
      `SELECT pi.id, m.name AS medicine_name, pi.expiration_date,
              pi.quantity, ph.owner_id,
              (pi.expiration_date - CURRENT_DATE) AS days_left
       FROM pharmacy_inventory pi
       JOIN medicines m ON pi.medicine_id = m.id
       JOIN pharmacies ph ON pi.pharmacy_id = ph.id
       WHERE pi.expiration_date BETWEEN CURRENT_DATE + 1
                                    AND CURRENT_DATE + $1::int
         AND pi.quantity > 0
         AND pi.is_deleted = FALSE
         AND (pi.last_alert_sent_at IS NULL
              OR pi.last_alert_sent_at < NOW() - INTERVAL '24 hours')`,
      [expiryAlertDays]
    );

    for (const item of expiring.rows) {
      await notifyUser(item.owner_id, 'expiry_alert', {
        title: 'Medicine Expiring Soon',
        message: `${item.medicine_name} (${item.quantity} units) expires in ${item.days_left} days.`,
      });
      // Mark alert sent
      await query(
        'UPDATE pharmacy_inventory SET last_alert_sent_at=NOW() WHERE id=$1',
        [item.id]
      );
    }

    if (expiring.rows.length > 0) {
      console.log(`[SCHEDULER] Sent ${expiring.rows.length} expiry alerts`);
    }
  } catch (err) {
    console.error('[SCHEDULER] Expiry alerts error:', err.message);
  }
};

// ─── Low stock alerts (daily at 08:00 EAT) ───────────────────────────────────
const runLowStockAlerts = async () => {
  try {
    const lowStockGraceUnits = await getConfigInt('low_stock_grace_units', 0);

    const lowStock = await query(
      `SELECT pi.id, m.name AS medicine_name, pi.quantity,
              pi.low_stock_threshold, ph.owner_id
       FROM pharmacy_inventory pi
       JOIN medicines m ON pi.medicine_id = m.id
       JOIN pharmacies ph ON pi.pharmacy_id = ph.id
       WHERE pi.quantity <= (pi.low_stock_threshold + $1::int)
         AND pi.quantity > 0
         AND pi.is_deleted = FALSE
         AND (pi.last_alert_sent_at IS NULL
              OR pi.last_alert_sent_at < NOW() - INTERVAL '24 hours')`,
      [lowStockGraceUnits]
    );

    for (const item of lowStock.rows) {
      await notifyUser(item.owner_id, 'low_stock', {
        title: 'Low Stock Alert',
        message: `${item.medicine_name} is running low (${item.quantity} units remaining, threshold: ${item.low_stock_threshold}).`,
      });
      await query(
        'UPDATE pharmacy_inventory SET last_alert_sent_at=NOW() WHERE id=$1',
        [item.id]
      );
    }

    if (lowStock.rows.length > 0) {
      console.log(`[SCHEDULER] Sent ${lowStock.rows.length} low-stock alerts`);
    }
  } catch (err) {
    console.error('[SCHEDULER] Low stock alerts error:', err.message);
  }
};

// ─── Reservation expiry (every 15 minutes) ───────────────────────────────────
const runReservationExpiry = async () => {
  try {
    // Find pending reservations past their expires_at
    const expired = await query(
      `SELECT r.id, r.reservation_number, r.patient_id, r.pharmacy_id, ph.owner_id
       FROM reservations r
       JOIN pharmacies ph ON ph.id = r.pharmacy_id
       WHERE r.status = 'pending'
         AND r.expires_at IS NOT NULL
         AND r.expires_at < NOW()`
    );

    for (const r of expired.rows) {
      const client = await getClient();
      try {
        await client.query('BEGIN');

        await client.query(
          `UPDATE reservations SET status='expired', updated_at=NOW() WHERE id=$1`,
          [r.id]
        );

        // Restore stock
        const items = await client.query(
          'SELECT inventory_id, quantity FROM reservation_items WHERE reservation_id=$1',
          [r.id]
        );
        for (const item of items.rows) {
          const current = await client.query(
            'SELECT quantity FROM pharmacy_inventory WHERE id = $1 FOR UPDATE',
            [item.inventory_id]
          );
          const before = parseInt(current.rows[0]?.quantity || 0);

          await client.query(
            'UPDATE pharmacy_inventory SET quantity = quantity + $1, updated_at = NOW() WHERE id=$2',
            [item.quantity, item.inventory_id]
          );

          await recordAdjustment(client, {
            inventoryId: item.inventory_id,
            pharmacyId: r.pharmacy_id,
            adjustedBy: r.owner_id,
            type: 'return',
            quantityBefore: before,
            quantityChange: parseInt(item.quantity),
            reason: `Reservation ${r.reservation_number} expired`,
            referenceId: r.id,
          });
        }

        await client.query('COMMIT');

        await notifyUser(r.patient_id, 'reservation', {
          title: 'Reservation Expired',
          message: `Your reservation #${r.reservation_number} has expired and been automatically cancelled.`,
        });
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[SCHEDULER] Failed to expire reservation ${r.id}:`, err.message);
      } finally {
        client.release();
      }
    }

    if (expired.rows.length > 0) {
      console.log(`[SCHEDULER] Expired ${expired.rows.length} reservations`);
    }
  } catch (err) {
    console.error('[SCHEDULER] Reservation expiry error:', err.message);
  }
};

// ─── Appointment reminders (daily at 09:00 EAT) ──────────────────────────────
const runAppointmentReminders = async () => {
  try {
    const reminderLeadDays = await getConfigInt('appointment_reminder_days', 1);
    const reminderDate = new Date();
    reminderDate.setDate(reminderDate.getDate() + reminderLeadDays);
    const reminderDateStr = reminderDate.toISOString().split('T')[0];

    const appointments = await query(
      `SELECT a.id, a.appointment_date, a.appointment_time,
              a.patient_id,
              pu.first_name AS patient_first,
              du.first_name AS doctor_first, du.last_name AS doctor_last
       FROM appointments a
       JOIN users pu ON a.patient_id = pu.id
       JOIN doctors d ON a.doctor_id = d.id
       JOIN users du ON d.user_id = du.id
       WHERE a.appointment_date = $1
         AND a.status IN ('scheduled','confirmed')`,
      [reminderDateStr]
    );

    for (const apt of appointments.rows) {
      await notifyUser(apt.patient_id, 'appointment', {
        title: 'Appointment Reminder',
        message: `Reminder: You have an appointment with Dr. ${apt.doctor_last} tomorrow at ${apt.appointment_time}.`,
      });
    }

    if (appointments.rows.length > 0) {
      console.log(`[SCHEDULER] Sent ${appointments.rows.length} appointment reminders`);
    }
  } catch (err) {
    console.error('[SCHEDULER] Appointment reminders error:', err.message);
  }
};

// ─── Start all jobs ───────────────────────────────────────────────────────────
const startScheduler = () => {
  console.log('[SCHEDULER] Starting background jobs with node-cron...');

  // Run once at startup after 30s delay
  setTimeout(async () => {
    await runReservationExpiry();
    await runExpiryAlerts();
    await runLowStockAlerts();
    await runAppointmentReminders();
  }, 30 * 1000);

  // Reservation expiry — every 15 minutes
  cron.schedule('*/15 * * * *', runReservationExpiry, { timezone: 'Africa/Addis_Ababa' });

  // Daily alerts — 08:00 EAT
  cron.schedule('0 8 * * *', async () => {
    await runExpiryAlerts();
    await runLowStockAlerts();
  }, { timezone: 'Africa/Addis_Ababa' });

  // Appointment reminders — 09:00 EAT
  cron.schedule('0 9 * * *', runAppointmentReminders, { timezone: 'Africa/Addis_Ababa' });
};

module.exports = { startScheduler };
