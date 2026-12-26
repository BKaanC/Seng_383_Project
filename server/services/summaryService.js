const db = require('../db');
const ai = require('../ai');
const { buildPrompts } = require('../ai/prompts');
const { isValidDate, addDays, ValidationError } = require('./taskService');

const LABEL = 'AI-generated';

function validateWeek(week) {
  if (!isValidDate(week) || new Date(`${week}T00:00:00Z`).getUTCDay() !== 1) {
    throw new ValidationError('week must be a Monday in the format YYYY-MM-DD');
  }
}

// FR-M8-01: the week's events, tasks with their status and observations.
// FR-M8-03: the route has already checked that the user is the parent or a
// linked specialist, and both may see all three kinds of record (FR-M5-03).
function weekRecords(childId, week) {
  const nextMonday = addDays(week, 7);
  const events = db
    .prepare(
      `SELECT id, title, description, start_time AS startTime, end_time AS endTime
       FROM events
       WHERE child_id = ? AND start_time >= ? AND start_time < ?
       ORDER BY start_time, id`
    )
    .all(childId, `${week}T00:00:00`, `${nextMonday}T00:00:00`);
  const tasks = db
    .prepare(
      `SELECT id, title, area, due_date AS dueDate, status
       FROM tasks
       WHERE child_id = ? AND due_date >= ? AND due_date < ?
       ORDER BY due_date, id`
    )
    .all(childId, week, nextMonday);
  const observations = db
    .prepare(
      `SELECT id, area, observed_on AS observedOn, text
       FROM observations
       WHERE child_id = ? AND observed_on >= ? AND observed_on < ?
       ORDER BY observed_on, id`
    )
    .all(childId, week, nextMonday);
  return { events, tasks, observations };
}

// FR-M8-04: the records the summary is based on, for links on the screen.
function sourcesOf({ events, tasks, observations }) {
  return [
    ...events.map((e) => ({ type: 'event', id: e.id, code: `E${e.id}`, title: e.title, date: e.startTime.slice(0, 10) })),
    ...tasks.map((t) => ({ type: 'task', id: t.id, code: `G${t.id}`, title: t.title, date: t.dueDate })),
    ...observations.map((o) => ({ type: 'observation', id: o.id, code: `O${o.id}`, area: o.area, date: o.observedOn })),
  ];
}

// FR-M8-01, FR-M8-02: a summary of the week written for the user's role.
// A week without records is not sent to the AI service.
async function weeklySummary(user, childId, week) {
  validateWeek(week);
  const records = weekRecords(childId, week);
  const sources = sourcesOf(records);
  const base = { week, role: user.role, label: LABEL, sources };

  if (sources.length === 0) {
    return { ...base, summary: null, mode: null };
  }
  const prompts = buildPrompts(user.role, { week, weekEnd: addDays(week, 6), ...records });
  const { text, mode } = await ai.generateSummary(prompts);
  return { ...base, summary: text, mode };
}

const RATINGS = ['useful', 'wrong'];

// FR-M8-09: the user marks the week's summary as useful or wrong. The route has
// already checked that the user is the parent or a linked specialist. A second
// answer for the same week replaces the first.
function rateSummary(user, childId, week, rating) {
  validateWeek(week);
  if (!RATINGS.includes(rating)) {
    throw new ValidationError(`rating must be one of: ${RATINGS.join(', ')}`);
  }
  db.prepare(
    `INSERT INTO summary_feedback (child_id, user_id, role, week, rating)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (child_id, user_id, week)
     DO UPDATE SET rating = excluded.rating, rated_at = datetime('now')`
  ).run(childId, user.id, user.role, week, rating);
  return { week, rating };
}

module.exports = { weeklySummary, weekRecords, rateSummary, LABEL, RATINGS };
