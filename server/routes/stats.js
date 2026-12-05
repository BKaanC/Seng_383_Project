const express = require('express');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { weeklyStats } = require('../services/statsService');
const { ValidationError } = require('../services/taskService');

// M7 weekly statistics: /api/children/:childId/stats?week=YYYY-MM-DD
// FR-M7-04: only the parent and linked specialists, not the child (FR-M2-05).
const router = express.Router({ mergeParams: true });
router.use(requireAuth);

router.get('/', requireChildAccess(), (req, res) => {
  res.json(weeklyStats(req.childId, req.query.week));
});

router.use((err, req, res, next) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  next(err);
});

module.exports = router;
