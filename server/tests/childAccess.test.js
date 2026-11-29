process.env.DB_PATH = ':memory:';

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

const tokens = {
  parent: signToken({ id: 10, role: 'parent' }),
  otherParent: signToken({ id: 11, role: 'parent' }),
  child: signToken({ id: 1, role: 'child' }),
  linkedSpecialist: signToken({ id: 20, role: 'specialist' }),
  unlinkedSpecialist: signToken({ id: 21, role: 'specialist' }),
};

const newEvent = {
  title: 'Swimming',
  date: '2026-11-04',
  startTime: '17:00',
  endTime: '18:00',
};

function call(method, url, token, body) {
  const req = request(app)[method](url);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return body ? req.send(body) : req;
}

function eventCount(childId) {
  return db.prepare('SELECT COUNT(*) AS n FROM events WHERE child_id = ?').get(childId).n;
}

beforeAll(() => {
  const insert = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insert.run(10, 'Parent', 'parent@test.com', 'x', 'parent', null);
  insert.run(11, 'Other Parent', 'other@test.com', 'x', 'parent', null);
  insert.run(1, 'Child One', 'child1@test.com', 'x', 'child', 10);
  insert.run(2, 'Child Two', 'child2@test.com', 'x', 'child', 10);
  insert.run(3, 'Child Three', 'child3@test.com', 'x', 'child', 11);
  insert.run(20, 'Linked Specialist', 'linked@test.com', 'x', 'specialist', null);
  insert.run(21, 'Unlinked Specialist', 'unlinked@test.com', 'x', 'specialist', null);
});

// Specialist 20 is linked to child 1; specialist 21 is linked to nobody.
beforeEach(() => {
  db.exec('DELETE FROM events');
  db.exec('DELETE FROM specialist_links');
  db.prepare(
    'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (1, 20, ?)'
  ).run('psychologist');
});

describe('requireChildAccess on the event routes (FR-M2-05)', () => {
  test('a parent reads the events of their own child', async () => {
    const res = await call('get', '/api/children/1/events', tokens.parent);
    expect(res.status).toBe(200);
  });

  test("a parent cannot read another parent's child", async () => {
    const res = await call('get', '/api/children/3/events', tokens.parent);
    expect(res.status).toBe(403);
  });

  test('a linked specialist reads and adds events', async () => {
    const read = await call('get', '/api/children/1/events', tokens.linkedSpecialist);
    const add = await call('post', '/api/children/1/events', tokens.linkedSpecialist, newEvent);
    expect(read.status).toBe(200);
    expect(add.status).toBe(201);
  });

  test('a specialist who is not linked is rejected even with a valid token', async () => {
    const res = await call('get', '/api/children/1/events', tokens.unlinkedSpecialist);
    expect(res.status).toBe(403);
  });

  test('a specialist who is not linked cannot add events', async () => {
    const res = await call('post', '/api/children/1/events', tokens.unlinkedSpecialist, newEvent);
    expect(res.status).toBe(403);
    expect(eventCount(1)).toBe(0);
  });

  test('a linked specialist can only reach the linked child, not another one', async () => {
    const res = await call('get', '/api/children/2/events', tokens.linkedSpecialist);
    expect(res.status).toBe(403);
  });

  test('a specialist loses access as soon as the link is removed', async () => {
    const before = await call('get', '/api/children/1/events', tokens.linkedSpecialist);
    db.exec('DELETE FROM specialist_links');
    const read = await call('get', '/api/children/1/events', tokens.linkedSpecialist);
    const add = await call('post', '/api/children/1/events', tokens.linkedSpecialist, newEvent);
    expect(before.status).toBe(200);
    expect(read.status).toBe(403);
    expect(add.status).toBe(403);
  });

  test('a child reads their own events', async () => {
    const res = await call('get', '/api/children/1/events', tokens.child);
    expect(res.status).toBe(200);
  });

  test("a child cannot read another child's events", async () => {
    const res = await call('get', '/api/children/2/events', tokens.child);
    expect(res.status).toBe(403);
  });

  test('a child cannot add events', async () => {
    const res = await call('post', '/api/children/1/events', tokens.child, newEvent);
    expect(res.status).toBe(403);
    expect(eventCount(1)).toBe(0);
  });

  test('rejects requests without a token', async () => {
    const read = await call('get', '/api/children/1/events');
    const add = await call('post', '/api/children/1/events', null, newEvent);
    expect(read.status).toBe(401);
    expect(add.status).toBe(401);
  });

  test('rejects an invalid child id', async () => {
    const res = await call('get', '/api/children/abc/events', tokens.parent);
    expect(res.status).toBe(400);
  });

  test('rejects a child that does not exist', async () => {
    const res = await call('get', '/api/children/99/events', tokens.parent);
    expect(res.status).toBe(404);
  });
  test('puts the child on req.child for the route handler', async () => {
    const express = require('express');
    const { requireAuth } = require('../auth');
    const { requireChildAccess } = require('../middleware/childAccess');

    const probe = express();
    probe.get('/children/:childId', requireAuth, requireChildAccess(), (req, res) => {
      res.json(req.child);
    });

    const res = await request(probe)
      .get('/children/1')
      .set('Authorization', `Bearer ${tokens.parent}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 1, name: 'Child One', parentId: 10 });
  });
});
