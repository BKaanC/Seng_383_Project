const db = require('../db')

const SPECIALIST_TYPES = ['teacher', 'psychologist', 'doctor', 'special_ed', 'coach']


class LinkError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// FR-M2-08: only a parent, and only for their own child.
function assertParentOfChild(user, childId) {
  if (user.role !== 'parent') {
    throw new LinkError(403, 'Only a parent can manage specialist links')
  }
  const child = db
    .prepare("SELECT parent_id AS parentId FROM users WHERE id = ? AND role = 'child'")
    .get(childId)
  if (!child || child.parentId !== user.id) {
    throw new LinkError(403, 'No access to this child')
  }
}

// FR-M2-01: a parent links a registered specialist to their child.
function linkSpecialist(user, childId, body) {
  assertParentOfChild(user, childId)

  const { email, specialistType } = body || {}
  if (typeof email !== 'string' || !email.trim()) {
    throw new LinkError(400, 'Specialist email is required')
  }
  if (!SPECIALIST_TYPES.includes(specialistType)) {
    throw new LinkError(400, `Specialist type must be one of: ${SPECIALIST_TYPES.join(', ')}`)
  }

  // FR-M2-02: the email must belong to a registered specialist.
  const specialist = db
    .prepare("SELECT id, name FROM users WHERE email = ? AND role = 'specialist'")
    .get(email.trim().toLowerCase())
  if (!specialist) {
    throw new LinkError(404, 'No registered specialist with this email')
  }

  // FR-M2-07: the same specialist cannot be linked twice.
  const existing = db
    .prepare('SELECT id FROM specialist_links WHERE child_id = ? AND specialist_id = ?')
    .get(childId, specialist.id)
  if (existing) {
    throw new LinkError(400, 'This specialist is already linked to the child')
  }

  const result = db
    .prepare('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)')
    .run(childId, specialist.id, specialistType)

  const link = db
    .prepare(
      `SELECT id, child_id AS childId, specialist_id AS specialistId,
              specialist_type AS specialistType, linked_at AS linkedAt
       FROM specialist_links WHERE id = ?`
    )
    .get(result.lastInsertRowid)
  return { ...link, name: specialist.name }
}

// FR-M2-03: the specialists linked to the child, with name, type and link date.
function listSpecialists(user, childId) {
  assertParentOfChild(user, childId)
  return db
    .prepare(
      `SELECT l.id, l.child_id AS childId, l.specialist_id AS specialistId, u.name,
              l.specialist_type AS specialistType, l.linked_at AS linkedAt
       FROM specialist_links l
       JOIN users u ON u.id = l.specialist_id
       WHERE l.child_id = ?
       ORDER BY l.linked_at, l.id`
    )
    .all(childId)
}

// FR-M2-04: remove a link. Records the specialist created stay in the
// database, but without the link the specialist can no longer reach them.
function unlinkSpecialist(user, childId, specialistId) {
  assertParentOfChild(user, childId)
  const result = db
    .prepare('DELETE FROM specialist_links WHERE child_id = ? AND specialist_id = ?')
    .run(childId, specialistId)
  if (result.changes === 0) {
    throw new LinkError(404, 'This specialist is not linked to the child')
  }
}

// FR-M2-06: the children the user may access.
// Parent: own children. Specialist: linked children. Child: themself.
function listChildren(user) {
  if (user.role === 'parent') {
    return db
      .prepare("SELECT id, name FROM users WHERE role = 'child' AND parent_id = ? ORDER BY name")
      .all(user.id)
  }
  if (user.role === 'specialist') {
    return db
      .prepare(
        `SELECT u.id, u.name, l.specialist_type AS specialistType, l.linked_at AS linkedAt
         FROM specialist_links l
         JOIN users u ON u.id = l.child_id
         WHERE l.specialist_id = ?
         ORDER BY u.name`
      )
      .all(user.id)
  }
  return db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'child'").all(user.id)
}

module.exports = { linkSpecialist, listSpecialists, unlinkSpecialist, listChildren, LinkError }