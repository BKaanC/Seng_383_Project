process.env.DB_PATH = ':memory:';
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'syn-docs-'));

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');

const PDF = Buffer.from('%PDF-1.4\n% test\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

const bearer = (id, role) => `Bearer ${signToken({ id, role })}`;
const PARENT = bearer(10, 'parent');
const OTHER_PARENT = bearer(11, 'parent');
const LINKED = bearer(20, 'specialist');
const UNLINKED = bearer(21, 'specialist');
const CHILD = bearer(1, 'child');

function upload(token, childId, buffer, filename, contentType) {
  return request(app)
    .post(`/api/children/${childId}/documents`)
    .set('Authorization', token)
    .attach('file', buffer, { filename, contentType });
}

const countDocuments = () => db.prepare('SELECT COUNT(*) AS n FROM documents').get().n;

beforeAll(() => {
  const insert = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insert.run(10, 'Parent', 'parent@test.com', 'x', 'parent', null);
  insert.run(11, 'Other Parent', 'other@test.com', 'x', 'parent', null);
  insert.run(1, 'Child', 'child@test.com', 'x', 'child', 10);
  insert.run(20, 'Linked', 'linked@test.com', 'x', 'specialist', null);
  insert.run(21, 'Unlinked', 'unlinked@test.com', 'x', 'specialist', null);
  db.prepare(
    "INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (1, 20, 'psychologist')"
  ).run();
});

beforeEach(() => db.exec('DELETE FROM documents'));

afterAll(() => fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }));

describe('POST /api/children/:childId/documents (FR-M6-01, FR-M6-02)', () => {
  it('lets the parent upload a PDF and stores it on disk', async () => {
    const res = await upload(PARENT, 1, PDF, 'report.pdf', 'application/pdf');

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      childId: 1,
      fileName: 'report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: PDF.length,
      uploadedBy: 10,
      uploaderName: 'Parent',
    });
    expect(res.body.storedPath).toBeUndefined();

    const row = db.prepare('SELECT stored_path FROM documents WHERE id = ?').get(res.body.id);
    expect(fs.existsSync(path.join(process.env.UPLOAD_DIR, row.stored_path))).toBe(true);
  });

  it('lets a linked specialist upload a PNG', async () => {
    const res = await upload(LINKED, 1, PNG, 'drawing.png', 'image/png');
    expect(res.status).toBe(201);
    expect(res.body.uploaderName).toBe('Linked');
  });

  it('rejects other file types', async () => {
    const res = await upload(PARENT, 1, Buffer.from('hello'), 'notes.txt', 'text/plain');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Only PDF, JPEG and PNG files are allowed');
    expect(countDocuments()).toBe(0);
  });

  it('rejects a file that only claims to be a PDF', async () => {
    const res = await upload(PARENT, 1, Buffer.from('hello'), 'fake.pdf', 'application/pdf');
    expect(res.status).toBe(400);
    expect(countDocuments()).toBe(0);
  });

  it('rejects files larger than 5 MB', async () => {
    const big = Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await upload(PARENT, 1, big, 'big.pdf', 'application/pdf');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('File must be at most 5 MB');
    expect(countDocuments()).toBe(0);
  });

  it('returns 400 when no file is sent', async () => {
    const res = await request(app).post('/api/children/1/documents').set('Authorization', PARENT);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('file is required');
  });

  it.each([
    ['the child (FR-M6-05)', CHILD],
    ['an unlinked specialist', UNLINKED],
    ['another parent', OTHER_PARENT],
  ])('returns 403 for %s', async (_name, token) => {
    const res = await upload(token, 1, PDF, 'report.pdf', 'application/pdf');
    expect(res.status).toBe(403);
    expect(countDocuments()).toBe(0);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app)
      .post('/api/children/1/documents')
      .attach('file', PDF, { filename: 'report.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(401);
  });

  it('returns 404 for a child that does not exist', async () => {
    const res = await upload(PARENT, 999, PDF, 'report.pdf', 'application/pdf');
    expect(res.status).toBe(404);
  });
});