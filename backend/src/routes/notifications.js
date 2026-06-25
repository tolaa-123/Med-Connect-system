const router = require('express').Router();
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');
const { paginate } = require('../utils/helpers');

// GET /api/notifications
router.get('/', authenticate, async (req, res) => {
  const { page, limit, offset } = paginate(req.query.page, req.query.limit || 50);

  const result = await query(
    `SELECT * FROM notifications
     WHERE user_id = $1 AND channel = 'in_app'
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [req.user.id, limit, offset]
  );

  const unreadCount = await query(
    `SELECT COUNT(*) FROM notifications
     WHERE user_id = $1 AND channel = 'in_app' AND is_read = FALSE`,
    [req.user.id]
  );

  res.json({
    success: true,
    data: result.rows,
    unread_count: parseInt(unreadCount.rows[0].count),
  });
});

// PUT /api/notifications/:id/read
router.put('/:id/read', authenticate, async (req, res) => {
  await query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user.id]
  );
  res.json({ success: true });
});

// PUT /api/notifications/read-all
router.put('/read-all', authenticate, async (req, res) => {
  const result = await query(
    `UPDATE notifications
     SET is_read = TRUE, read_at = NOW()
     WHERE user_id = $1 AND is_read = FALSE
     RETURNING id`,
    [req.user.id]
  );
  res.json({ success: true, updated: result.rowCount });
});

// DELETE /api/notifications/:id
router.delete('/:id', authenticate, async (req, res) => {
  await query(
    'DELETE FROM notifications WHERE id=$1 AND user_id=$2',
    [req.params.id, req.user.id]
  );
  res.json({ success: true });
});

module.exports = router;
