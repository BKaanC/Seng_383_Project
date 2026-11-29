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
  otherChild: { id: 6, role: 'child' },
};

const newEvent = { title: 'Swimming', date: '2026-12-02', startTime: '17:00', endTime: '18:00' };

function auth(user) {
  return { Authorization: `Bearer ${signToken(user)}` };
}

function listEvents(user, childId = 1) {
  return request(app).get(`/api/children/${childId}/events`).set(auth(user));
}

function addEvent(user, childId = 1) {
  return request(app).post(`/api/children/${childId}/events`).set(auth(user)).send(newEvent);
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
  db.exec('DELETE FROM events');
  db.prepare(
    `INSERT INTO events (child_id, title, start_time, end_time)
     VALUES (1, 'Reading time', '2026-12-01T16:00:00', '2026-12-01T16:30:00')`
  ).run();
});

describe('who may see a child’s events (NFR-02)', () => {
  test.each([
    ['the parent', users.parent],
    ['a linked specialist', users.specialist],
    ['the child themself (FR-M3-04)', users.child],
  ])('%s sees the events', async (_, user) => {
    const res = await listEvents(user);
    expect(res.status).toBe(200);
    expect(res.body.map((e) => e.title)).toEqual(['Reading time']);
  });

  test.each([
    ['another family’s parent', users.otherParent],
    ['a specialist who is not linked', users.otherSpecialist],
    ['another child', users.otherChild],
  ])('%s gets 403', async (_, user) => {
    const res = await listEvents(user);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("No access to this child's events");
  });

  test('a specialist no longer sees the events after the link is removed', async () => {
    db.exec('DELETE FROM specialist_links WHERE specialist_id = 3');
    const res = await listEvents(users.specialist);
    expect(res.status).toBe(403);
    db.prepare(
      "INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (1, 3, 'psychologist')"
    ).run();
  });

  test('returns 404 for a child that does not exist', async () => {
    const res = await listEvents(users.parent, 99);
    expect(res.status).toBe(404);
  });
});

describe('who may add an event for a child (FR-M3-01)', () => {
  test.each([
    ['the parent', users.parent],
    ['a linked specialist', users.specialist],
  ])('%s adds an event', async (_, user) => {
    const res = await addEvent(user);
    expect(res.status).toBe(201);
  });

  test.each([
    ['the child', users.child],
    ['another family’s parent', users.otherParent],
    ['a specialist who is not linked', users.otherSpecialist],
  ])('%s gets 403 and nothing is saved', async (_, user) => {
    const res = await addEvent(user);
    expect(res.status).toBe(403);
    const count = db.prepare('SELECT COUNT(*) AS n FROM events').get().n;
    expect(count).toBe(1);
  });
});
