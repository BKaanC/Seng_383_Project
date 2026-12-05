process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const ai = require('../ai');
const { signToken } = require('../auth');
const { MOCK_SUMMARY } = require('../ai/mockClient');
const { systemPromptFor } = require('../ai/prompts');

// Parent 2 with child 1, parent 5 with child 6.
// Specialist 3 is linked to child 1, specialist 4 is not linked.
const users = {
  child: { id: 1, role: 'child' },
  parent: { id: 2, role: 'parent' },
  specialist: { id: 3, role: 'specialist' },
  otherSpecialist: { id: 4, role: 'specialist' },
  otherParent: { id: 5, role: 'parent' },
};

const WEEK = '2026-11-30'; // a Monday

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

function askSummary(user, body = { week: WEEK }, childId = 1) {
  return request(app).post(`/api/children/${childId}/summary`).set(auth(user)).send(body);
}

const savedMode = process.env.AI_MODE;
const savedKey = process.env.GEMINI_API_KEY;

beforeAll(() => {
  const insertUser = db.prepare(
    "INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, 'x', ?, ?)"
  );
  insertUser.run(2, 'Ayşe Demir', 'ayse@test.com', 'parent', null);
  insertUser.run(1, 'Ali Demir', 'ali@test.com', 'child', 2);
  insertUser.run(3, 'Zeynep Kaya', 'zeynep@test.com', 'specialist', null);
  insertUser.run(4, 'Murat Yıldız', 'murat@test.com', 'specialist', null);
  insertUser.run(5, 'Can Öz', 'can@test.com', 'parent', null);
  insertUser.run(6, 'Ece Öz', 'ece@test.com', 'child', 5);
  db.prepare(
    "INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (1, 3, 'psychologist')"
  ).run();

  const event = db.prepare(
    'INSERT INTO events (id, child_id, title, start_time, end_time) VALUES (?, ?, ?, ?, ?)'
  );
  event.run(10, 1, 'Swimming', '2026-11-30T17:00:00', '2026-11-30T18:00:00');
  event.run(11, 1, 'Last week', '2026-11-29T10:00:00', '2026-11-29T11:00:00');
  event.run(12, 1, 'Next week', '2026-12-07T00:00:00', '2026-12-07T01:00:00');
  event.run(13, 6, 'Other child', '2026-12-01T10:00:00', '2026-12-01T11:00:00');

  const task = db.prepare(
    'INSERT INTO tasks (id, child_id, assigned_by, title, area, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  task.run(20, 1, 3, 'Read for 20 minutes', 'language', '2026-12-01', 'done');
  task.run(21, 1, 2, 'Tidy your room', 'self_care', '2026-12-06', 'pending');
  task.run(22, 1, 2, 'Next week task', 'motor', '2026-12-07', 'pending');

  const observation = db.prepare(
    'INSERT INTO observations (id, child_id, specialist_id, area, observed_on, text) VALUES (?, ?, ?, ?, ?, ?)'
  );
  observation.run(30, 1, 3, 'social', '2026-12-02', 'Shared the toys with a friend.');
  observation.run(31, 1, 3, 'motor', '2026-11-29', 'Last week observation.');
});

beforeEach(() => {
  process.env.AI_MODE = 'mock';
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  if (savedMode === undefined) delete process.env.AI_MODE;
  else process.env.AI_MODE = savedMode;
  if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = savedKey;
  db.close();
});

describe('POST /api/children/:childId/summary', () => {
  test('returns the summary labelled AI-generated with its sources (FR-M8-01, FR-M8-04)', async () => {
    const res = await askSummary(users.parent);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      week: WEEK,
      role: 'parent',
      label: 'AI-generated',
      summary: MOCK_SUMMARY,
      mode: 'mock',
      sources: [
        { type: 'event', id: 10, code: 'E10', title: 'Swimming', date: '2026-11-30' },
        { type: 'task', id: 20, code: 'G20', title: 'Read for 20 minutes', date: '2026-12-01' },
        { type: 'task', id: 21, code: 'G21', title: 'Tidy your room', date: '2026-12-06' },
        { type: 'observation', id: 30, code: 'O30', area: 'social', date: '2026-12-02' },
      ],
    });
  });

  test('sends only this week’s records of this child, without names (FR-M8-03)', async () => {
    const spy = jest.spyOn(ai, 'generateSummary');

    await askSummary(users.parent);

    const { userPrompt } = spy.mock.calls[0][0];
    expect(userPrompt).toContain('[E10]');
    expect(userPrompt).toContain('[G20]');
    expect(userPrompt).toContain('durum: tamamlandı');
    expect(userPrompt).toContain('[O30] 2026-12-02, alan: Sosyal: Shared the toys with a friend.');
    for (const other of ['Last week', 'Next week', 'Other child', 'Last week observation']) {
      expect(userPrompt).not.toContain(other);
    }
    for (const name of ['Ali', 'Ayşe', 'Zeynep']) {
      expect(userPrompt).not.toContain(name);
    }
  });

  test.each([
    ['the parent', users.parent, 'parent'],
    ['a linked specialist', users.specialist, 'specialist'],
  ])('uses the prompt for %s (FR-M8-02)', async (_, user, role) => {
    const spy = jest.spyOn(ai, 'generateSummary');

    const res = await askSummary(user);

    expect(res.status).toBe(200);
    expect(res.body.role).toBe(role);
    expect(spy.mock.calls[0][0].systemPrompt).toBe(systemPromptFor(role));
  });

  test.each([
    ['the child', users.child],
    ['a specialist who is not linked', users.otherSpecialist],
    ['another family’s parent', users.otherParent],
  ])('%s gets 403 and nothing is sent to the AI service', async (_, user) => {
    const spy = jest.spyOn(ai, 'generateSummary');

    const res = await askSummary(user);

    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  test('does not call the AI service for a week without records', async () => {
    const spy = jest.spyOn(ai, 'generateSummary');

    const res = await askSummary(users.parent, { week: '2026-11-09' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ summary: null, mode: null, sources: [] });
    expect(spy).not.toHaveBeenCalled();
  });

  test.each([
    ['no week', {}],
    ['a day that is not a Monday', { week: '2026-12-01' }],
    ['a date that does not exist', { week: '2026-02-30' }],
  ])('returns 400 for %s', async (_, body) => {
    const res = await askSummary(users.parent, body);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/week must be a Monday/);
  });

  test('returns 404 for a child that does not exist', async () => {
    const res = await askSummary(users.parent, { week: WEEK }, 99);
    expect(res.status).toBe(404);
  });

  test('returns 401 without a token', async () => {
    const res = await request(app).post('/api/children/1/summary').send({ week: WEEK });
    expect(res.status).toBe(401);
  });

  test('returns 503 with a clear message when the AI service is unavailable, and the rest keeps working (FR-M8-07)', async () => {
    process.env.AI_MODE = 'gemini';
    delete process.env.GEMINI_API_KEY;
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await askSummary(users.parent);

    expect(res.status).toBe(503);
    expect(res.body.error).toBe('The AI service is not available right now. Please try again later.');
    expect(res.body.error).not.toMatch(/GEMINI_API_KEY/);
    expect(log).toHaveBeenCalledWith('AI summary failed: GEMINI_API_KEY is not set');

    const events = await request(app).get(`/api/children/1/events?week=${WEEK}`).set(auth(users.parent));
    expect(events.status).toBe(200);
  });
});
