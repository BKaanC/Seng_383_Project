const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');


class DocumentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// FR-M6-02: only these types, at most 5 MB.
const ALLOWED_TYPES = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

function uploadDir() {
  return process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
}

function hasExpectedSignature(buffer, mimeType) {
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('latin1') === '%PDF';
  }
  if (mimeType === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

const SELECT_DOCUMENT = `
  SELECT d.id, d.child_id AS childId, d.file_name AS fileName, d.mime_type AS mimeType,
         d.size_bytes AS sizeBytes, d.uploaded_at AS uploadedAt,
         d.uploaded_by AS uploadedBy, u.name AS uploaderName
  FROM documents d
  JOIN users u ON u.id = d.uploaded_by`;

// FR-M6-01, FR-M6-02
function saveDocument(childId, user, file) {
  if (!file) throw new DocumentError(400, 'file is required');

  const extension = ALLOWED_TYPES[file.mimetype];
  if (!extension || !hasExpectedSignature(file.buffer, file.mimetype)) {
    throw new DocumentError(400, 'Only PDF, JPEG and PNG files are allowed');
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new DocumentError(400, 'File must be at most 5 MB');
  }

 const storedPath = `${crypto.randomUUID()}${extension}`;
  fs.mkdirSync(uploadDir(), { recursive: true });
  fs.writeFileSync(path.join(uploadDir(), storedPath), file.buffer);

  const result = db
    .prepare(
      `INSERT INTO documents (child_id, uploaded_by, file_name, mime_type, size_bytes, stored_path)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(childId, user.id, file.originalname, file.mimetype, file.size, storedPath);

  return db.prepare(`${SELECT_DOCUMENT} WHERE d.id = ?`).get(result.lastInsertRowid);
}

module.exports = { saveDocument, uploadDir, SELECT_DOCUMENT, MAX_SIZE_BYTES, DocumentError };