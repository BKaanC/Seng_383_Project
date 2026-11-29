const db = require('../db');

function childIdOf(req) {
  const id = Number(req.childId ?? req.params.childId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Parent: own child. Specialist: a child they are currently linked to.
// Child: only themself, and only when the route allows it.
function hasChildAccess(user, child, allowChild) {
  if (user.role === 'parent') {
    return child.parentId === user.id;
  }
  if (user.role === 'specialist') {
    return Boolean(
      db
        .prepare('SELECT 1 FROM specialist_links WHERE child_id = ? AND specialist_id = ?')
        .get(child.id, user.id)
    );
  }
  if (user.role === 'child') return allowChild && user.id === child.id;
  return false;
}

// FR-M2-05: use after requireAuth on every route that returns or changes a
// child's data. 400 for an invalid id, 404 if there is no such child, 403 if
// the user may not reach this child. The child record is put on req.child so
// that services do not look it up again. The rules are read from the database
// on every request, so a removed link stops working at once, even with a
// valid token.
function requireChildAccess({ allowChild = false } = {}) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const childId = childIdOf(req);
    if (!childId) {
      return res.status(400).json({ error: 'Invalid child id' });
    }
    const child = db
      .prepare(
        "SELECT id, name, parent_id AS parentId FROM users WHERE id = ? AND role = 'child'"
      )
      .get(childId);
    if (!child) {
      return res.status(404).json({ error: 'Child not found' });
    }
    if (!hasChildAccess(req.user, child, allowChild)) {
      return res.status(403).json({ error: 'No access to this child' });
    }
    req.childId = child.id;
    req.child = child;
    next();
  };
}

module.exports = { requireChildAccess };