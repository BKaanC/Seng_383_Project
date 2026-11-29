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

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

function listObservations(user, childId = 1) {
  return request(app).get(`/api/children/${childId}/observations`).set(auth(user));
}

beforeEach(() => {
  db.exec('DELETE FROM observations');
  db.exec('DELETE FROM specialist_links');
  db.exec('DELETE FROM users');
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

  const insertObservation = db.prepare(
    `INSERT INTO observations (child_id, specialist_id, area, observed_on, text, edited_at)
     VALUES (?, 3, ?, ?, ?, ?)`
  );
  insertObservation.run(1, 'language', '2026-11-30', 'Monday', null);
  insertObservation.run(1, 'motor', '2026-12-02', 'Wednesday', '2026-12-02 18:00:00');
  insertObservation.run(1, 'social', '2026-11-30', 'Monday, written later', null);
  insertObservation.run(6, 'language', '2026-12-01', 'Another child', null);
});

afterAll(() => {
  db.close();
});

describe('GET /api/children/:childId/observations', () => {
  test('the parent sees the child’s observations, newest first (FR-M5-03)', async () => {
    const res = await listObservations(users.parent);

    expect(res.status).toBe(200);
    expect(res.body.map((o) => o.text)).toEqual(['Wednesday', 'Monday, written later', 'Monday']);
    expect(res.body[0]).toMatchObject({
      childId: 1,
      specialistId: 3,
      specialistName: 'Zeynep Kaya',
      area: 'motor',
      observedOn: '2026-12-02',
      editedAt: '2026-12-02 18:00:00',
    });
    expect(res.body[2].editedAt).toBeNull();
  });

  test('a linked specialist sees the observations', async () => {
    const res = await listObservations(users.specialist);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(3);
  });

  test('returns an empty list when there are no observations', async () => {
    db.exec('DELETE FROM observations');
    const res = await listObservations(users.parent);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('does not show the observations to the child (FR-M5-04)', async () => {
    const res = await listObservations(users.child);
    expect(res.status).toBe(403);
    expect(res.body.text).toBeUndefined();
  });

  test('rejects a specialist who is not linked and another family’s parent', async () => {
    expect((await listObservations(users.otherSpecialist)).status).toBe(403);
    expect((await listObservations(users.otherParent)).status).toBe(403);
  });

  test('returns 404 for a child that does not exist and 400 for an invalid id', async () => {
    expect((await listObservations(users.parent, 99)).status).toBe(404);
    expect((await listObservations(users.parent, 'abc')).status).toBe(400);
  });

  test('requires a login', async () => {
    const res = await request(app).get('/api/children/1/observations');
    expect(res.status).toBe(401);
  });
});
