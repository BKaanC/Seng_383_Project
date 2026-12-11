const express = require('express');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const {
  listEvents,
  createEvent,
  findEvent,
  updateEvent,
  deleteEvent,
  ValidationError,
  ForbiddenError,
} = require('../services/eventService');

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

function handleErrors(err, req, res, next) {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if (err instanceof ForbiddenError) return res.status(403).json({ error: err.message });
  next(err);
}

router.use(handleErrors);

// /api/events/:eventId: change one event (FR-M3-06).
const eventsRouter = express.Router();
eventsRouter.use(requireAuth);

// Finds the event and passes its child to requireChildAccess, so a user who
// lost access to the child (e.g. an unlinked specialist) is refused.
function loadEvent(req, res, next) {
  const eventId = Number(req.params.eventId);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    return res.status(400).json({ error: 'Invalid event id' });
  }
  const event = findEvent(eventId);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  req.event = event;
  req.childId = event.childId;
  next();
}

eventsRouter.put('/:eventId', loadEvent, requireChildAccess(), (req, res) => {
  res.json(updateEvent(req.user, req.event, req.body));
});

eventsRouter.delete('/:eventId', loadEvent, requireChildAccess(), (req, res) => {
  deleteEvent(req.user, req.event);
  res.status(204).end();
});

eventsRouter.use(handleErrors);

module.exports = { childEventsRouter: router, eventsRouter };