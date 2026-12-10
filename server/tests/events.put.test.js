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

const changes = {
  title: '  Swimming lesson  ',
  description: 'Bring a towel.',
  date: '2026-12-09',
  startTime: '17:30',
  endTime: '18:15',
};

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

function editEvent(user, id, body = changes) {
  return request(app).put(`/api/events/${id}`).set(auth(user)).send(body);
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
    `INSERT INTO events (child_id, title, description, start_time, end_time, created_by)
     VALUES (1, ?, NULL, ?, ?, ?)`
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

function stored(id) {
  return db.prepare('SELECT title, start_time AS startTime FROM events WHERE id = ?').get(id);
}

describe('PUT /api/events/:eventId (FR-M3-06)', () => {
  test.each([
    ['the parent', users.parent, () => parentEventId],
    ['a linked specialist', users.specialist, () => specialistEventId],
  ])('%s edits an event they added', async (_, user, id) => {
    const res = await editEvent(user, id());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: id(),
      childId: 1,
      title: 'Swimming lesson',
      description: 'Bring a towel.',
      startTime: '2026-12-09T17:30:00',
      endTime: '2026-12-09T18:15:00',
      createdBy: user.id,
    });
  });

  test('the change shows in the week the event moved to', async () => {
    await editEvent(users.parent, parentEventId);

    const res = await request(app).get('/api/children/1/events?week=2026-12-07').set(auth(users.parent));
    expect(res.body.map((e) => [e.title, e.startTime])).toEqual([
      ['Speech therapy', '2026-12-07T10:00:00'],
      ['Swimming lesson', '2026-12-09T17:30:00'],
    ]);
  });

  test.each([
    ['the parent, on an event a specialist added', users.parent, () => specialistEventId],
    ['another linked specialist', users.colleague, () => specialistEventId],
    ['a specialist who is not linked', users.otherSpecialist, () => specialistEventId],
    ['another family’s parent', users.otherParent, () => parentEventId],
    ['the child', users.child, () => parentEventId],
  ])('%s gets 403 and nothing changes', async (_, user, id) => {
    const before = stored(id());

    const res = await editEvent(user, id());

    expect(res.status).toBe(403);
    expect(stored(id())).toEqual(before);
  });

  test('a specialist can no longer edit their event after the link is removed', async () => {
    db.exec('DELETE FROM specialist_links WHERE specialist_id = 3');

    const res = await editEvent(users.specialist, specialistEventId);

    expect(res.status).toBe(403);
    expect(stored(specialistEventId).title).toBe('Speech therapy');
  });

  test('nobody can edit an old event that has no creator', async () => {
    db.prepare('UPDATE events SET created_by = NULL WHERE id = ?').run(parentEventId);

    const res = await editEvent(users.parent, parentEventId);

    expect(res.status).toBe(403);
  });

  test.each([
    ['no title', { ...changes, title: '   ' }, /title is required/],
    ['a date that does not exist', { ...changes, date: '2026-02-30' }, /date must be/],
    ['an end time before the start time', { ...changes, endTime: '17:00' }, /endTime must be after startTime/],
  ])('returns 400 for %s (FR-M3-05)', async (_, body, message) => {
    const res = await editEvent(users.parent, parentEventId, body);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
    expect(stored(parentEventId).title).toBe('Swimming');
  });

  test('returns 404 for an event that does not exist', async () => {
    const res = await editEvent(users.parent, 999);
    expect(res.status).toBe(404);
  });

  test('returns 400 for an invalid id', async () => {
    const res = await editEvent(users.parent, 'abc');
    expect(res.status).toBe(400);
  });

  test('returns 401 without a token', async () => {
    const res = await request(app).put(`/api/events/${parentEventId}`).send(changes);
    expect(res.status).toBe(401);
  });
});
