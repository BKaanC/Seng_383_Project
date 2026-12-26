process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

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

function rate(user, body, childId = 1) {
  return request(app).post(`/api/children/${childId}/summary/feedback`).set(auth(user)).send(body);
}

function savedRows() {
  return db
    .prepare('SELECT child_id, user_id, role, week, rating FROM summary_feedback ORDER BY id')
    .all();
}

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
});

beforeEach(() => {
  db.prepare('DELETE FROM summary_feedback').run();
});

afterAll(() => {
  db.close();
});

describe('summary_feedback table', () => {
  test('has the columns for the answer', () => {
    const columns = db.prepare('PRAGMA table_info(summary_feedback)').all().map((c) => c.name);
    expect(columns).toEqual(['id', 'child_id', 'user_id', 'role', 'week', 'rating', 'rated_at']);
  });

  test('accepts only "useful" or "wrong"', () => {
    expect(() =>
      db
        .prepare(
          "INSERT INTO summary_feedback (child_id, user_id, role, week, rating) VALUES (1, 2, 'parent', ?, 'great')"
        )
        .run(WEEK)
    ).toThrow(/CHECK constraint failed/);
  });
});

describe('POST /api/children/:childId/summary/feedback (FR-M8-09)', () => {
  test('the parent marks the summary as useful', async () => {
    const res = await rate(users.parent, { week: WEEK, rating: 'useful' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ week: WEEK, rating: 'useful' });
    expect(savedRows()).toEqual([
      { child_id: 1, user_id: 2, role: 'parent', week: WEEK, rating: 'useful' },
    ]);
  });

  test('a linked specialist marks the summary as wrong, saved with their role', async () => {
    const res = await rate(users.specialist, { week: WEEK, rating: 'wrong' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ week: WEEK, rating: 'wrong' });
    expect(savedRows()).toEqual([
      { child_id: 1, user_id: 3, role: 'specialist', week: WEEK, rating: 'wrong' },
    ]);
  });

  test('answering again for the same week replaces the first answer', async () => {
    await rate(users.parent, { week: WEEK, rating: 'useful' });
    const res = await rate(users.parent, { week: WEEK, rating: 'wrong' });

    expect(res.status).toBe(200);
    expect(savedRows()).toEqual([
      { child_id: 1, user_id: 2, role: 'parent', week: WEEK, rating: 'wrong' },
    ]);
  });

  test('keeps the answers of different users and different weeks apart', async () => {
    await rate(users.parent, { week: WEEK, rating: 'useful' });
    await rate(users.specialist, { week: WEEK, rating: 'wrong' });
    await rate(users.parent, { week: '2026-12-07', rating: 'wrong' });

    expect(savedRows()).toEqual([
      { child_id: 1, user_id: 2, role: 'parent', week: WEEK, rating: 'useful' },
      { child_id: 1, user_id: 3, role: 'specialist', week: WEEK, rating: 'wrong' },
      { child_id: 1, user_id: 2, role: 'parent', week: '2026-12-07', rating: 'wrong' },
    ]);
  });

  test.each([
    ['the child', users.child],
    ['a specialist who is not linked', users.otherSpecialist],
    ['the parent of another child', users.otherParent],
  ])('returns 403 for %s and saves nothing', async (_name, user) => {
    const res = await rate(user, { week: WEEK, rating: 'useful' });

    expect(res.status).toBe(403);
    expect(savedRows()).toEqual([]);
  });

  test.each([
    ['no rating', { week: WEEK }],
    ['an unknown rating', { week: WEEK, rating: 'great' }],
    ['no week', { rating: 'useful' }],
    ['a week that is not a Monday', { week: '2026-12-01', rating: 'useful' }],
    ['a week in the wrong format', { week: '30.11.2026', rating: 'useful' }],
  ])('returns 400 for %s and saves nothing', async (_name, body) => {
    const res = await rate(users.parent, body);

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
    expect(savedRows()).toEqual([]);
  });

  test('returns 400 without a body', async () => {
    const res = await request(app).post('/api/children/1/summary/feedback').set(auth(users.parent));

    expect(res.status).toBe(400);
  });

  test('returns 404 for a child that does not exist', async () => {
    const res = await rate(users.parent, { week: WEEK, rating: 'useful' }, 99);

    expect(res.status).toBe(404);
  });

  test('returns 401 without a token', async () => {
    const res = await request(app)
      .post('/api/children/1/summary/feedback')
      .send({ week: WEEK, rating: 'useful' });

    expect(res.status).toBe(401);
  });
});
