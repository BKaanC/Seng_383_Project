process.env.DB_PATH = ':memory:';
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), '.syn-docs-get-'));

const request = require('supertest');
const app = require('../app');
const db = require('../db');
const { signToken } = require('../auth');
const { saveDocument } = require('../services/documentService');

const PDF = Buffer.from('%PDF-1.4\n% test\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

const bearer = (id, role) => `Bearer ${signToken({ id, role })}`;
const PARENT = bearer(10, 'parent');
const LINKED = bearer(20, 'specialist');
const UNLINKED = bearer(21, 'specialist');
const CHILD = bearer(1, 'child');

const fileOf = (buffer, originalname, mimetype) => ({ buffer, originalname, mimetype, size: buffer.length });

let reportId;

beforeAll(() => {
  const insert = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insert.run(10, 'Parent', 'parent@test.com', 'x', 'parent', null);
  insert.run(1, 'Child', 'child@test.com', 'x', 'child', 10);
  insert.run(2, 'Sibling', 'sibling@test.com', 'x', 'child', 10);
  insert.run(20, 'Linked', 'linked@test.com', 'x', 'specialist', null);
  insert.run(21, 'Unlinked', 'unlinked@test.com', 'x', 'specialist', null);
  db.prepare(
    "INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (1, 20, 'psychologist')"
  ).run();

  reportId = saveDocument(1, { id: 10 }, fileOf(PDF, 'report.pdf', 'application/pdf')).id;
  saveDocument(1, { id: 20 }, fileOf(PNG, 'drawing.png', 'image/png'));
  saveDocument(2, { id: 10 }, fileOf(PDF, 'sibling.pdf', 'application/pdf'));
});

afterAll(() => fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }));

describe('GET /api/children/:childId/documents (FR-M6-03)', () => {
  it('lists the child documents with name, type, uploader and date, newest first', async () => {
    const res = await request(app).get('/api/children/1/documents').set('Authorization', PARENT);

    expect(res.status).toBe(200);
    expect(res.body.map((d) => d.fileName)).toEqual(['drawing.png', 'report.pdf']);
    expect(res.body[0]).toMatchObject({
      childId: 1,
      mimeType: 'image/png',
      uploaderName: 'Linked',
    });
    expect(res.body[0].uploadedAt).toBeTruthy();
    expect(res.body[0].storedPath).toBeUndefined();
  });

  it('lets a linked specialist list the documents', async () => {
    const res = await request(app).get('/api/children/1/documents').set('Authorization', LINKED);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it.each([
    ['the child (FR-M6-05)', CHILD],
    ['an unlinked specialist', UNLINKED],
  ])('returns 403 for %s', async (_name, token) => {
    const res = await request(app).get('/api/children/1/documents').set('Authorization', token);
    expect(res.status).toBe(403);
  });
});

describe('GET /api/documents/:documentId/file (FR-M6-04)', () => {
  it('sends the file with its type and name to the parent', async () => {
    const res = await request(app)
      .get(`/api/documents/${reportId}/file`)
      .set('Authorization', PARENT)
      .responseType('blob');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('report.pdf');
    expect(Buffer.compare(res.body, PDF)).toBe(0);
  });

  it('sends the file to a linked specialist', async () => {
    const res = await request(app)
      .get(`/api/documents/${reportId}/file`)
      .set('Authorization', LINKED)
      .responseType('blob');
    expect(res.status).toBe(200);
  });

  it.each([
    ['the child (FR-M6-05)', CHILD],
    ['an unlinked specialist', UNLINKED],
  ])('returns 403 for %s', async (_name, token) => {
    const res = await request(app).get(`/api/documents/${reportId}/file`).set('Authorization', token);
    expect(res.status).toBe(403);
  });

  it('returns 404 for a document that does not exist', async () => {
    const res = await request(app).get('/api/documents/999/file').set('Authorization', PARENT);
    expect(res.status).toBe(404);
  });

  it('returns 400 for an invalid id', async () => {
    const res = await request(app).get('/api/documents/abc/file').set('Authorization', PARENT);
    expect(res.status).toBe(400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(`/api/documents/${reportId}/file`);
    expect(res.status).toBe(401);
  });
});