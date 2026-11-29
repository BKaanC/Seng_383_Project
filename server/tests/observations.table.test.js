process.env.DB_PATH = ':memory:';

const db = require('../db');

const insertObservation = db.prepare(
  `INSERT INTO observations (child_id, specialist_id, area, observed_on, text)
   VALUES (?, ?, ?, ?, ?)`
);

beforeAll(() => {
  const insertUser = db.prepare(
    "INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, 'x', ?, ?)"
  );
  insertUser.run(2, 'Parent', 'parent@test.com', 'parent', null);
  insertUser.run(1, 'Child', 'child@test.com', 'child', 2);
  insertUser.run(3, 'Specialist', 'specialist@test.com', 'specialist', null);
});

beforeEach(() => {
  db.exec('DELETE FROM observations');
});

afterAll(() => {
  db.close();
});

describe('observations table', () => {
  test('stores an observation, fills in created_at and leaves edited_at empty', () => {
    insertObservation.run(1, 3, 'language', '2026-11-30', 'Named five animals without help.');

    const observation = db.prepare('SELECT * FROM observations WHERE child_id = 1').get();
    expect(observation).toMatchObject({
      child_id: 1,
      specialist_id: 3,
      area: 'language',
      observed_on: '2026-11-30',
      text: 'Named five animals without help.',
      edited_at: null,
    });
    expect(observation.created_at).toBeTruthy();
  });

  test('does not allow an unknown area', () => {
    expect(() => insertObservation.run(1, 3, 'astronomy', '2026-11-30', 'Text')).toThrow(/CHECK/);
  });

  test('does not allow an observation without text or date', () => {
    expect(() => insertObservation.run(1, 3, 'motor', '2026-11-30', null)).toThrow(/NOT NULL/);
    expect(() => insertObservation.run(1, 3, 'motor', null, 'Text')).toThrow(/NOT NULL/);
  });
});
