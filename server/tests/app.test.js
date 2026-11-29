process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

// The events endpoints need a login; requests are sent as the parent of child 1.
const authHeader = { Authorization: `Bearer ${signToken({ id: 2, role: 'parent' })}` };

// Parent 2 with child 1, and parent 5 with child 6.
beforeAll(() => {
  const insertUser = db.prepare(
    "INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, 'x', ?, ?)"
  );
  insertUser.run(2, 'Ayşe Demir', 'ayse@test.com', 'parent', null);
  insertUser.run(1, 'Ali Demir', 'ali@test.com', 'child', 2);
  insertUser.run(5, 'Can Öz', 'can@test.com', 'parent', null);
  insertUser.run(6, 'Ece Öz', 'ece@test.com', 'child', 5);
});

beforeEach(() => {
  db.exec('DELETE FROM events');
  db.prepare(
    `INSERT INTO events (child_id, title, description, start_time, end_time)
     VALUES (?, ?, ?, ?, ?)`
  ).run(1, 'Reading time', 'Read one chapter.', '2026-11-03T16:00:00', '2026-11-03T16:30:00');
  db.prepare(
    `INSERT INTO events (child_id, title, description, start_time, end_time)
     VALUES (?, ?, ?, ?, ?)`
  ).run(1, 'Speech therapy session', null, '2026-11-02T10:00:00', '2026-11-02T10:45:00');
  db.prepare(
    `INSERT INTO events (child_id, title, description, start_time, end_time)
     VALUES (?, ?, ?, ?, ?)`
  ).run(6, 'Other child event', null, '2026-11-02T09:00:00', '2026-11-02T09:30:00');
});

describe('GET /api/health', () => {
  it('returns status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

<<<<<<< HEAD
describe('GET /api/children/:childId/events', () => {
  it('returns only the events of the given child, sorted by start time', async () => {
    const res = await request(app).get('/api/children/1/events').set(authHeader);
    expect(res.status).toBe(200);
    expect(res.body.map((e) => e.title)).toEqual(['Speech therapy session', 'Reading time']);
    expect(res.body[0]).toMatchObject({ childId: 1, startTime: '2026-11-02T10:00:00' });
  });

  it('returns 404 for a child that does not exist', async () => {
    const res = await request(app).get('/api/children/99/events').set(authHeader);
    expect(res.status).toBe(404);
  });

  it('rejects an invalid child id', async () => {
    const res = await request(app).get('/api/children/abc/events').set(authHeader);
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });
});
=======
>>>>>>> e26162f (SYN-49 Add requireChildAccess and protect the event routes)
