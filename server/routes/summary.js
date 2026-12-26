const express = require('express');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { weeklySummary, rateSummary } = require('../services/summaryService');
const { ValidationError } = require('../services/taskService');
const { AiUnavailableError } = require('../ai');

// M8 weekly AI summary: POST /api/children/:childId/summary with { week }.
// Only the parent and linked specialists; the child gets 403 (FR-M8-01).
const router = express.Router({ mergeParams: true });
router.use(requireAuth);

router.post('/', requireChildAccess(), async (req, res) => {
  const { week } = req.body || {};
  res.json(await weeklySummary(req.user, req.childId, week));
});

// FR-M8-09: POST /api/children/:childId/summary/feedback with { week, rating },
// where rating is "useful" or "wrong". Same access as the summary itself.
router.post('/feedback', requireChildAccess(), (req, res) => {
  const { week, rating } = req.body || {};
  res.json(rateSummary(req.user, req.childId, week, rating));
});

router.use((err, req, res, next) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  // FR-M8-07: a clear message; the details stay in the server log.
  if (err instanceof AiUnavailableError) {
    console.error(`AI summary failed: ${err.message}`);
    return res.status(503).json({ error: 'The AI service is not available right now. Please try again later.' });
  }
  next(err);
});

module.exports = router;
