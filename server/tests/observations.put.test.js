process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

// Parent 2 with child 1. Specialists 3 and 5 are linked to child 1, specialist 4 is not.
const users = {
  child: { id: 1, role: 'child' },
  parent: { id: 2, role: 'parent' },
  specialist: { id: 3, role: 'specialist' },
  otherSpecialist: { id: 4, role: 'specialist' },
  linkedColleague: { id: 5, role: 'specialist' },
};

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

const changes = {
  area: 'social',
  observedOn: '2026-12-01',
  text: '  Shared the toys with two friends.  ',
};

function editObservation(user, id, body = changes) {
  return request(app).put(`/api/observations/${id}`).set(auth(user)).send(body);
}

let observationId;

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
  insertUser.run(5, 'Elif Şahin', 'elif@test.com', 'specialist', null);
  const link = db.prepare(
    'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
  );
  link.run(1, 3, 'psychologist');
  link.run(1, 5, 'teacher');
  observationId = db
    .prepare(
      `INSERT INTO observations (child_id, specialist_id, area, observed_on, text)
       VALUES (1, 3, 'language', '2026-11-30', 'Named five animals without help.')`
    )
    .run().lastInsertRowid;
});

afterAll(() => {
  db.close();
});

function storedObservation() {
  return db.prepare('SELECT * FROM observations WHERE id = ?').get(observationId);
}

describe('PUT /api/observations/:observationId', () => {
  test('the specialist who wrote it edits the observation and it is marked edited (FR-M5-02)', async () => {
    const res = await editObservation(users.specialist, observationId);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: observationId,
      childId: 1,
      specialistId: 3,
      specialistName: 'Zeynep Kaya',
      area: 'social',
      observedOn: '2026-12-01',
      text: 'Shared the toys with two friends.',
    });
    expect(res.body.editedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(storedObservation()).toMatchObject({ area: 'social', edited_at: res.body.editedAt });
  });

  test('the edited observation shows as edited in the list', async () => {
    await editObservation(users.specialist, observationId);

    const res = await request(app).get('/api/children/1/observations').set(auth(users.parent));
    expect(res.status).toBe(200);
    expect(res.body[0].editedAt).toBeTruthy();
  });

  test.each([
    ['another linked specialist (FR-M5-05)', users.linkedColleague],
    ['a specialist who is not linked', users.otherSpecialist],
    ['the parent', users.parent],
    ['the child', users.child],
  ])('%s gets 403 and nothing changes', async (_, user) => {
    const res = await editObservation(user, observationId);

    expect(res.status).toBe(403);
    expect(storedObservation()).toMatchObject({ area: 'language', edited_at: null });
  });

  test('the author can no longer edit after the link to the child is removed', async () => {
    db.exec('DELETE FROM specialist_links WHERE specialist_id = 3');

    const res = await editObservation(users.specialist, observationId);
    expect(res.status).toBe(403);
    expect(storedObservation().edited_at).toBeNull();
  });

  test.each([
    ['an unknown area', { ...changes, area: 'astronomy' }, /area must be one of/],
    ['a date that does not exist', { ...changes, observedOn: '2026-02-30' }, /observedOn/],
    ['empty text', { ...changes, text: '   ' }, /text is required/],
    ['text that is too long', { ...changes, text: 'a'.repeat(1001) }, /at most 1000/],
  ])('returns 400 for %s', async (_, body, message) => {
    const res = await editObservation(users.specialist, observationId, body);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
    expect(storedObservation().edited_at).toBeNull();
  });

  test('returns 404 for an observation that does not exist', async () => {
    const res = await editObservation(users.specialist, 999);
    expect(res.status).toBe(404);
  });

  test('returns 400 for an invalid id', async () => {
    const res = await editObservation(users.specialist, 'abc');
    expect(res.status).toBe(400);
  });

  test('returns 401 without a token', async () => {
    const res = await request(app).put(`/api/observations/${observationId}`).send(changes);
    expect(res.status).toBe(401);
  });
});
