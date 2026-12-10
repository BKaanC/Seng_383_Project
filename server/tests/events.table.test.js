const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');

// A database file made before events had a created_by column.
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'syn-events-'));
const dbPath = path.join(folder, 'old.db');
const old = new Database(dbPath);
old.exec(`
  CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL
  )
`);
old
  .prepare("INSERT INTO events (child_id, title, start_time, end_time) VALUES (1, 'Old event', ?, ?)")
  .run('2026-11-30T10:00:00', '2026-11-30T11:00:00');
old.close();

process.env.DB_PATH = dbPath;
const db = require('../db');

afterAll(() => {
  db.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

describe('events table', () => {
  test('an old database file gets the created_by column when the server starts', () => {
    const columns = db.prepare('PRAGMA table_info(events)').all().map((c) => c.name);
    expect(columns).toContain('created_by');
  });

  test('old events stay and have no creator', () => {
    const event = db.prepare("SELECT title, created_by FROM events WHERE title = 'Old event'").get();
    expect(event).toEqual({ title: 'Old event', created_by: null });
  });
});
