process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

// Parent 2 with child 1, specialist 3 linked to child 1, specialist 4 not linked.
const users = {
  child: { id: 1, role: 'child' },
  parent: { id: 2, role: 'parent' },
  specialist: { id: 3, role: 'specialist' },
  otherSpecialist: { id: 4, role: 'specialist' },
};

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

const valid = {
  area: 'language',
  observedOn: '2026-11-30',
  text: '  Named five animals without help.  ',
};

function addObservation(user, body = valid, childId = 1) {
  return request(app).post(`/api/children/${childId}/observations`).set(auth(user)).send(body);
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
  db.prepare(
    "INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (1, 3, 'psychologist')"
  ).run();
});

afterAll(() => {
  db.close();
});

describe('POST /api/children/:childId/observations', () => {
  test('a linked specialist adds an observation (FR-M5-01)', async () => {
    const res = await addObservation(users.specialist);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      childId: 1,
      specialistId: 3,
      specialistName: 'Zeynep Kaya',
      area: 'language',
      observedOn: '2026-11-30',
      text: 'Named five animals without help.',
      editedAt: null,
    });
    expect(res.body.createdAt).toBeTruthy();
    const count = db.prepare('SELECT COUNT(*) AS n FROM observations').get().n;
    expect(count).toBe(1);
  });

  test('rejects a specialist who is not linked to the child', async () => {
    const res = await addObservation(users.otherSpecialist);
    expect(res.status).toBe(403);
  });

  test('rejects the parent and the child', async () => {
    expect((await addObservation(users.parent)).status).toBe(403);
    expect((await addObservation(users.child)).status).toBe(403);
  });

  test.each([
    ['an unknown area', { ...valid, area: 'astronomy' }, 'area must be one of'],
    ['a missing date', { ...valid, observedOn: undefined }, 'observedOn must be'],
    ['a date that does not exist', { ...valid, observedOn: '2026-02-30' }, 'observedOn must be'],
    ['empty text', { ...valid, text: '   ' }, 'text is required'],
    ['text that is too long', { ...valid, text: 'a'.repeat(1001) }, 'at most 1000 characters'],
  ])('rejects %s', async (_, body, message) => {
    const res = await addObservation(users.specialist, body);
    expect(res.status).toBe(400);
    expect(res.body.error).toContain(message);
  });

  test('returns 404 for a child that does not exist and 400 for an invalid id', async () => {
    expect((await addObservation(users.specialist, valid, 99)).status).toBe(404);
    expect((await addObservation(users.specialist, valid, 'abc')).status).toBe(400);
  });

  test('requires a login', async () => {
    const res = await request(app).post('/api/children/1/observations').send(valid);
    expect(res.status).toBe(401);
  });
});
