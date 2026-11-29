const express = require('express');
const { requireAuth } = require('../auth');
const { createObservation, listObservations } = require('../services/observationService');
const { ValidationError, ForbiddenError, NotFoundError } = require('../services/taskService');

// M5 observations: /api/children/:childId/observations. Every request needs a login.
const childObservationsRouter = express.Router({ mergeParams: true });
childObservationsRouter.use(requireAuth);
childObservationsRouter.use((req, res, next) => {
  const childId = Number(req.params.childId);
  if (!Number.isInteger(childId) || childId <= 0) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  req.childId = childId;
  next();
});

childObservationsRouter.get('/', (req, res) => {
  res.json(listObservations(req.user, req.childId));
});

childObservationsRouter.post('/', (req, res) => {
  res.status(201).json(createObservation(req.user, req.childId, req.body));
});

childObservationsRouter.use((err, req, res, next) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if (err instanceof ForbiddenError) return res.status(403).json({ error: err.message });
  if (err instanceof NotFoundError) return res.status(404).json({ error: err.message });
  next(err);
});

module.exports = { childObservationsRouter };
