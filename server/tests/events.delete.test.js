process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

// Parent 2 with child 1, parent 5 with child 6.
// Specialists 3 and 7 are linked to child 1, specialist 4 is not linked.
const users = {
  child: { id: 1, role: 'child' },
  parent: { id: 2, role: 'parent' },
  specialist: { id: 3, role: 'specialist' },
  otherSpecialist: { id: 4, role: 'specialist' },
  otherParent: { id: 5, role: 'parent' },
  colleague: { id: 7, role: 'specialist' },
};

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

function deleteEvent(user, id) {
  return request(app).delete(`/api/events/${id}`).set(auth(user));
}

let parentEventId;
let specialistEventId;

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
  insertUser.run(7, 'Elif Şahin', 'elif@test.com', 'specialist', null);
});

beforeEach(() => {
  db.exec('DELETE FROM events');
  db.exec('DELETE FROM specialist_links');
  const link = db.prepare(
    'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
  );
  link.run(1, 3, 'psychologist');
  link.run(1, 7, 'teacher');

  const insertEvent = db.prepare(
    `INSERT INTO events (child_id, title, start_time, end_time, created_by)
     VALUES (1, ?, ?, ?, ?)`
  );
  parentEventId = insertEvent.run('Swimming', '2026-12-08T17:00:00', '2026-12-08T18:00:00', 2)
    .lastInsertRowid;
  specialistEventId = insertEvent.run(
    'Speech therapy',
    '2026-12-07T10:00:00',
    '2026-12-07T10:45:00',
    3
  ).lastInsertRowid;
});

afterAll(() => {
  db.close();
});

function exists(id) {
  return Boolean(db.prepare('SELECT 1 FROM events WHERE id = ?').get(id));
}

describe('DELETE /api/events/:eventId (FR-M3-06)', () => {
  test.each([
    ['the parent', users.parent, () => parentEventId],
    ['a linked specialist', users.specialist, () => specialistEventId],
  ])('%s deletes an event they added', async (_, user, id) => {
    const res = await deleteEvent(user, id());

    expect(res.status).toBe(204);
    expect(exists(id())).toBe(false);
  });

  test('the deleted event is no longer in the week', async () => {
    await deleteEvent(users.parent, parentEventId);

    const res = await request(app).get('/api/children/1/events?week=2026-12-07').set(auth(users.parent));
    expect(res.body.map((e) => e.title)).toEqual(['Speech therapy']);
  });

  test.each([
    ['the parent, on an event a specialist added', users.parent, () => specialistEventId],
    ['another linked specialist', users.colleague, () => specialistEventId],
    ['a specialist who is not linked', users.otherSpecialist, () => specialistEventId],
    ['another family’s parent', users.otherParent, () => parentEventId],
    ['the child', users.child, () => parentEventId],
  ])('%s gets 403 and the event stays', async (_, user, id) => {
    const res = await deleteEvent(user, id());

    expect(res.status).toBe(403);
    expect(exists(id())).toBe(true);
  });

  test('a specialist can no longer delete their event after the link is removed', async () => {
    db.exec('DELETE FROM specialist_links WHERE specialist_id = 3');

    const res = await deleteEvent(users.specialist, specialistEventId);

    expect(res.status).toBe(403);
    expect(exists(specialistEventId)).toBe(true);
  });

  test('returns 404 for an event that does not exist, also when it was just deleted', async () => {
    await deleteEvent(users.parent, parentEventId);

    expect((await deleteEvent(users.parent, parentEventId)).status).toBe(404);
    expect((await deleteEvent(users.parent, 999)).status).toBe(404);
  });

  test('returns 400 for an invalid id', async () => {
    const res = await deleteEvent(users.parent, 'abc');
    expect(res.status).toBe(400);
  });

  test('returns 401 without a token', async () => {
    const res = await request(app).delete(`/api/events/${parentEventId}`);
    expect(res.status).toBe(401);
    expect(exists(parentEventId)).toBe(true);
  });
});
