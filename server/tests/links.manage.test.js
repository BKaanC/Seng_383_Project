const os = require('os')
const path = require('path')
const fs = require('fs')


const dbFile = path.join(os.tmpdir(), `links-manage-test-${process.pid}.db`)
process.env.DB_PATH = dbFile

const request = require('supertest')
const db = require('../db')
const app = require('../app')
const { signToken } = require('../auth')

const parentToken = signToken({ id: 2, role: 'parent' })
const otherParentToken = signToken({ id: 5, role: 'parent' })
const childToken = signToken({ id: 1, role: 'child' })
const zeynepToken = signToken({ id: 3, role: 'specialist' })
const muratToken = signToken({ id: 4, role: 'specialist' })

function call(method, url, token) {
  const req = request(app)[method](url)
  if (token) req.set('Authorization', `Bearer ${token}`)
  return req
}

function linkedSpecialistIds(childId) {
  return db
    .prepare('SELECT specialist_id AS id FROM specialist_links WHERE child_id = ? ORDER BY id')
    .all(childId)
    .map((row) => row.id)
}

beforeAll(() => {
  const insert = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?, ?)'
  )
  insert.run(2, 'Parent', 'parent@test.com', 'x', 'parent', null)
  insert.run(5, 'Other Parent', 'other@test.com', 'x', 'parent', null)
  insert.run(1, 'Child', 'child@test.com', 'x', 'child', 2)
  insert.run(6, 'Other Child', 'child2@test.com', 'x', 'child', 5)
  insert.run(3, 'Zeynep', 'zeynep@test.com', 'x', 'specialist', null)
  insert.run(4, 'Murat', 'murat@test.com', 'x', 'specialist', null)
})

// Child 1: Zeynep (psychologist) and Murat (doctor). Child 6: Zeynep (teacher).
beforeEach(() => {
  db.exec('DELETE FROM specialist_links')
  const link = db.prepare(
    'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
  )
  link.run(1, 3, 'psychologist')
  link.run(1, 4, 'doctor')
  link.run(6, 3, 'teacher')
})

afterAll(() => {
  db.close()
  fs.rmSync(dbFile, { force: true })
})

describe('GET /api/children/:childId/specialists', () => {
  test('a parent sees the specialists of their child with name, type and date', async () => {
    const res = await call('get', '/api/children/1/specialists', parentToken)
    expect(res.status).toBe(200)
    expect(res.body.map((s) => s.name)).toEqual(['Zeynep', 'Murat'])
    expect(res.body[0]).toMatchObject({
      childId: 1,
      specialistId: 3,
      specialistType: 'psychologist',
    })
    expect(res.body[0].linkedAt).toBeTruthy()
    expect(JSON.stringify(res.body)).not.toContain('password')
  })

  test('returns an empty list when nobody is linked', async () => {
    db.exec('DELETE FROM specialist_links WHERE child_id = 1')
    const res = await call('get', '/api/children/1/specialists', parentToken)
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  test("rejects a parent who asks for another parent's child", async () => {
    const res = await call('get', '/api/children/1/specialists', otherParentToken)
    expect(res.status).toBe(403)
  })

  test('rejects a user who is not a parent', async () => {
    const res = await call('get', '/api/children/1/specialists', zeynepToken)
    expect(res.status).toBe(403)
  })

  test('rejects a request without a token', async () => {
    const res = await call('get', '/api/children/1/specialists')
    expect(res.status).toBe(401)
  })

  test('rejects an invalid child id', async () => {
    const res = await call('get', '/api/children/abc/specialists', parentToken)
    expect(res.status).toBe(400)
  })
})

describe('DELETE /api/children/:childId/specialists/:specialistId', () => {
  test('a parent removes one link and the other links stay', async () => {
    const res = await call('delete', '/api/children/1/specialists/4', parentToken)
    expect(res.status).toBe(204)
    expect(linkedSpecialistIds(1)).toEqual([3])
    expect(linkedSpecialistIds(6)).toEqual([3])
  })

  test('removing the same link twice gives 404', async () => {
    await call('delete', '/api/children/1/specialists/4', parentToken)
    const res = await call('delete', '/api/children/1/specialists/4', parentToken)
    expect(res.status).toBe(404)
  })

  test('gives 404 for a specialist who was never linked to the child', async () => {
    const res = await call('delete', '/api/children/6/specialists/4', otherParentToken)
    expect(res.status).toBe(404)
  })

  test("rejects a parent who removes a link of another parent's child", async () => {
    const res = await call('delete', '/api/children/1/specialists/3', otherParentToken)
    expect(res.status).toBe(403)
    expect(linkedSpecialistIds(1)).toEqual([3, 4])
  })

  test('rejects a specialist who tries to remove a link', async () => {
    const res = await call('delete', '/api/children/1/specialists/3', zeynepToken)
    expect(res.status).toBe(403)
    expect(linkedSpecialistIds(1)).toEqual([3, 4])
  })

  test('rejects invalid ids', async () => {
    const badChild = await call('delete', '/api/children/abc/specialists/3', parentToken)
    const badSpecialist = await call('delete', '/api/children/1/specialists/abc', parentToken)
    expect(badChild.status).toBe(400)
    expect(badSpecialist.status).toBe(400)
  })
})

describe('GET /api/children', () => {
  test('a parent sees only their own children', async () => {
    const res = await call('get', '/api/children', parentToken)
    expect(res.status).toBe(200)
    expect(res.body).toEqual([{ id: 1, name: 'Child' }])
  })

  test('a specialist sees the children they are linked to, with the type', async () => {
    const res = await call('get', '/api/children', zeynepToken)
    expect(res.status).toBe(200)
    expect(res.body.map((c) => c.name)).toEqual(['Child', 'Other Child'])
    expect(res.body.map((c) => c.specialistType)).toEqual(['psychologist', 'teacher'])
  })

  test('a child sees only themself', async () => {
    const res = await call('get', '/api/children', childToken)
    expect(res.status).toBe(200)
    expect(res.body).toEqual([{ id: 1, name: 'Child' }])
  })

  test('a specialist no longer sees a child after the link is removed', async () => {
    await call('delete', '/api/children/1/specialists/4', parentToken)
    const res = await call('get', '/api/children', muratToken)
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  test('rejects a request without a token', async () => {
    const res = await call('get', '/api/children')
    expect(res.status).toBe(401)
  })
})