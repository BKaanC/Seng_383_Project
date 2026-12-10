const express = require('express');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { listEvents, createEvent, ValidationError } = require('../services/eventService');

// M3 weekly schedule: /api/children/:childId/events
// Every request needs a login and access to the child (NFR-02, FR-M2-05).
const router = express.Router({ mergeParams: true });

// FR-M1-04: every request needs a login.
router.use(requireAuth);

router.use((req, res, next) => {
  const childId = Number(req.params.childId);
  if (!Number.isInteger(childId) || childId <= 0) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  req.childId = childId;
  next();
});

// FR-M3-02: the child's events, optionally only one week (?week=YYYY-MM-DD, a Monday).
// The child may read their own events (FR-M3-04).
router.get('/', requireChildAccess({ allowChild: true }), (req, res) => {
  res.json(listEvents(req.childId, req.query.week));
});

// FR-M3-01, FR-M3-05: add an event for a child (parent or linked specialist).
router.post('/', requireChildAccess(), (req, res) => {
  res.status(201).json(createEvent(req.user, req.childId, req.body));
});

router.use((err, req, res, next) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  next(err);
});

module.exports = router;