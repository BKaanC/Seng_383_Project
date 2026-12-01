const db = require('../db');
const {
  AREAS,
  isValidDate,
  findChild,
  ValidationError,
  ForbiddenError,
  NotFoundError,
} = require('./taskService');

const TEXT_MAX_LENGTH = 1000;

const SELECT_OBSERVATION = `SELECT o.id, o.child_id AS childId, o.specialist_id AS specialistId,
                                   u.name AS specialistName, o.area, o.observed_on AS observedOn,
                                   o.text, o.created_at AS createdAt, o.edited_at AS editedAt
                            FROM observations o JOIN users u ON u.id = o.specialist_id`;

function isLinkedSpecialist(user, childId) {
  if (user.role !== 'specialist') return false;
  const link = db
    .prepare('SELECT 1 FROM specialist_links WHERE child_id = ? AND specialist_id = ?')
    .get(childId, user.id);
  return Boolean(link);
}

// FR-M5-01: an observation has a development area, a date and text.
function validateObservation(input) {
  const { area, observedOn, text } = input || {};

  if (!AREAS.includes(area)) {
    throw new ValidationError(`area must be one of: ${AREAS.join(', ')}`);
  }
  if (!isValidDate(observedOn)) {
    throw new ValidationError('observedOn must be in the format YYYY-MM-DD');
  }
  if (typeof text !== 'string' || !text.trim()) {
    throw new ValidationError('text is required');
  }
  if (text.trim().length > TEXT_MAX_LENGTH) {
    throw new ValidationError(`text must be at most ${TEXT_MAX_LENGTH} characters`);
  }

  return { area, observedOn, text: text.trim() };
}

// FR-M5-01: only a specialist linked to the child adds an observation.
function createObservation(user, childId, input) {
  const child = findChild(childId);
  if (!isLinkedSpecialist(user, child.id)) {
    throw new ForbiddenError('Only a specialist linked to the child can add an observation');
  }
  const observation = validateObservation(input);

  const result = db
    .prepare(
      `INSERT INTO observations (child_id, specialist_id, area, observed_on, text)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(child.id, user.id, observation.area, observation.observedOn, observation.text);

  return db.prepare(`${SELECT_OBSERVATION} WHERE o.id = ?`).get(result.lastInsertRowid);
}

// FR-M5-03: the parent and linked specialists see the child's observations,
// newest first. FR-M5-04: the child does not see them.
function listObservations(user, childId) {
  const child = findChild(childId);
  const isParent = user.role === 'parent' && user.id === child.parentId;
  if (!isParent && !isLinkedSpecialist(user, child.id)) {
    throw new ForbiddenError('Only the parent and linked specialists can see the observations');
  }
  return db
    .prepare(`${SELECT_OBSERVATION} WHERE o.child_id = ? ORDER BY o.observed_on DESC, o.id DESC`)
    .all(child.id);
}

// FR-M5-02, FR-M5-05: only the specialist who wrote the observation edits it,
// and only while still linked to the child. The edit date is saved in edited_at.
function updateObservation(user, observationId, input) {
  const existing = db
    .prepare('SELECT id, child_id AS childId, specialist_id AS specialistId FROM observations WHERE id = ?')
    .get(observationId);
  if (!existing) throw new NotFoundError('Observation not found');
  if (user.role !== 'specialist' || user.id !== existing.specialistId) {
    throw new ForbiddenError('Only the specialist who wrote the observation can edit it');
  }
  if (!isLinkedSpecialist(user, existing.childId)) {
    throw new ForbiddenError('Only a specialist linked to the child can edit an observation');
  }
  const observation = validateObservation(input);

  db.prepare(
    `UPDATE observations SET area = ?, observed_on = ?, text = ?, edited_at = datetime('now')
     WHERE id = ?`
  ).run(observation.area, observation.observedOn, observation.text, existing.id);

  return db.prepare(`${SELECT_OBSERVATION} WHERE o.id = ?`).get(existing.id);
}

module.exports = { createObservation, listObservations, updateObservation };
