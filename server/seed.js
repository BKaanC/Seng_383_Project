const bcrypt = require('bcryptjs');
const db = require('./db');


const DEMO_PASSWORD = 'Test1234';
const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);

const CHILD_ID = 1;
const sampleUsers = [
  { id: 2, name: 'Ayşe Demir', email: 'ayse@test.com', role: 'parent', parentId: null },
  { id: 1, name: 'Ali Demir', email: 'ali@test.com', role: 'child', parentId: 2 },
  { id: 3, name: 'Zeynep Kaya', email: 'zeynep@test.com', role: 'specialist', parentId: null },
  { id: 4, name: 'Murat Yıldız', email: 'murat@test.com', role: 'specialist', parentId: null },
];


const sampleLinks = [
  { childId: CHILD_ID, specialistId: 3, specialistType: 'psychologist' },
];

function dayOfThisWeek(daysAfterMonday) {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + daysAfterMonday);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
const monday = dayOfThisWeek(0);
const tuesday = dayOfThisWeek(1);
const wednesday = dayOfThisWeek(2);

const sampleEvents = [
  {
    childId: CHILD_ID,
    title: 'Speech therapy session',
    description: 'Weekly session with the speech therapist.',
    start: `${monday}T10:00:00`,
    end: `${monday}T10:45:00`,
    createdBy: 3, // Zeynep, the linked specialist
  },
  {
    childId: CHILD_ID,
    title: 'Reading time',
    description: 'Read one chapter of a book together.',
    start: `${tuesday}T16:00:00`,
    end: `${tuesday}T16:30:00`,
    createdBy: 2, // Ayşe, the parent
  },
];


// M4 and M7: tasks due in the current week, so the task list, the weekly statistics
// and the AI summary have data whenever the seed runs; the first one is already done.
const sampleTasks = [
  { childId: CHILD_ID, assignedBy: 3, title: 'Name five animals', description: 'Look at the picture book and name the animals.', area: 'language', dueDate: monday, status: 'done', completedAt: `${monday} 17:30:00` },
  { childId: CHILD_ID, assignedBy: 3, title: 'Read for 20 minutes', description: 'Any book you like.', area: 'language', dueDate: tuesday, status: 'pending', completedAt: null },
  { childId: CHILD_ID, assignedBy: 2, title: 'Tidy your room', description: null, area: 'self_care', dueDate: wednesday, status: 'pending', completedAt: null },
];

// M5: observations the linked specialist (3) wrote this week; the last one was edited.
const sampleObservations = [
  { childId: CHILD_ID, specialistId: 3, area: 'language', observedOn: monday, text: 'Named five animals in the picture book without help.', editedAt: null },
  { childId: CHILD_ID, specialistId: 3, area: 'social', observedOn: tuesday, text: 'Waited for his turn in a group game twice.', editedAt: null },
  { childId: CHILD_ID, specialistId: 3, area: 'motor', observedOn: wednesday, text: 'Cut along a straight line with scissors, with a little help.', editedAt: `${wednesday} 18:00:00` },
];

const insertUser = db.prepare(
  `INSERT INTO users (id, name, email, password_hash, role, parent_id)
   VALUES (@id, @name, @email, @passwordHash, @role, @parentId)`
);
const insertEvent = db.prepare(
  'INSERT INTO events (child_id, title, description, start_time, end_time, created_by) VALUES (@childId, @title, @description, @start, @end, @createdBy)'
);

const insertTask = db.prepare(
  `INSERT INTO tasks (child_id, assigned_by, title, description, area, due_date, status, completed_at)
   VALUES (@childId, @assignedBy, @title, @description, @area, @dueDate, @status, @completedAt)`
);

const insertLink = db.prepare(
  `INSERT INTO specialist_links (child_id, specialist_id, specialist_type)
   VALUES (@childId, @specialistId, @specialistType)`
);

const insertObservation = db.prepare(
  `INSERT INTO observations (child_id, specialist_id, area, observed_on, text, edited_at)
   VALUES (@childId, @specialistId, @area, @observedOn, @text, @editedAt)`
);

const reseed = db.transaction((users, events, tasks, links, observations) => {
  // Rows that point to users (documents, events.created_by, ...) are deleted
  // before the users, otherwise SQLite stops with FOREIGN KEY constraint failed.
  db.exec('DELETE FROM summary_feedback');
  db.exec('DELETE FROM documents');
  db.exec('DELETE FROM observations');
  db.exec('DELETE FROM specialist_links');
  db.exec('DELETE FROM tasks');
  db.exec('DELETE FROM events');
  db.exec('DELETE FROM users');
  db.exec(
    "DELETE FROM sqlite_sequence WHERE name IN ('users', 'events', 'tasks', 'specialist_links', 'observations', 'documents', 'summary_feedback')"
  );
  for (const u of users) {
    insertUser.run({
      id: u.id,
      name: u.name,
      email: u.email,
      passwordHash,
      role: u.role,
      parentId: u.parentId,
    });
  }
  for (const e of events) insertEvent.run(e);
  for (const t of tasks) insertTask.run(t);
  for (const l of links) insertLink.run(l);
  for (const o of observations) insertObservation.run(o);
});

reseed(sampleUsers, sampleEvents, sampleTasks, sampleLinks, sampleObservations);
console.log(
  `Seeded ${sampleUsers.length} users, ${sampleEvents.length} events, ${sampleTasks.length} tasks, ${sampleLinks.length} specialist link and ${sampleObservations.length} observations.`
);