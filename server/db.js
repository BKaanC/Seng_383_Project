const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'data', 'app.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);

// M3: events in the child's weekly schedule. created_by is the user who added
// the event; only they may edit or delete it (FR-M3-06).
db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id)
  )
`);
// Database files made before created_by existed get the column here, so nobody
// has to delete server/data/app.db. Their old events stay without a creator.
const eventColumns = db.prepare('PRAGMA table_info(events)').all();
if (!eventColumns.some((column) => column.name === 'created_by')) {
  db.exec('ALTER TABLE events ADD COLUMN created_by INTEGER REFERENCES users(id)');
}
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('parent', 'specialist', 'child')),
    parent_id INTEGER REFERENCES users(id)
  )
`);

// M4: tasks that a parent or specialist assigns to a child.
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    assigned_by INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    description TEXT,
    area TEXT NOT NULL CHECK (area IN ('language', 'motor', 'social', 'cognitive', 'self_care')),
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
    completed_at TEXT
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS specialist_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    specialist_id INTEGER NOT NULL REFERENCES users(id),
    specialist_type TEXT NOT NULL CHECK (
      specialist_type IN ('teacher', 'psychologist', 'doctor', 'special_ed', 'coach')
    ),
    linked_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (child_id, specialist_id)
  );
  
    CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id INTEGER NOT NULL REFERENCES users(id),
  uploaded_by INTEGER NOT NULL REFERENCES users(id),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes INTEGER NOT NULL,
  stored_path TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

`);


// M5: dated observations a specialist writes about a child (FR-M5-01).
// edited_at stays null until the author edits the observation (FR-M5-02).
db.exec(`
  CREATE TABLE IF NOT EXISTS observations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    specialist_id INTEGER NOT NULL REFERENCES users(id),
    area TEXT NOT NULL CHECK (area IN ('language', 'motor', 'social', 'cognitive', 'self_care')),
    observed_on TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    edited_at TEXT
  )
`);

// M8: whether the parent or a specialist found a week's AI summary useful or wrong
// (FR-M8-09). One answer per user, child and week; answering again replaces it.
db.exec(`
  CREATE TABLE IF NOT EXISTS summary_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK (role IN ('parent', 'specialist')),
    week TEXT NOT NULL,
    rating TEXT NOT NULL CHECK (rating IN ('useful', 'wrong')),
    rated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (child_id, user_id, week)
  )
`);

module.exports = db;