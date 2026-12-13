const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const {
  saveDocument,
  listDocuments,
  findDocument,
  filePathOf,
  MAX_SIZE_BYTES,
  DocumentError,
} = require('../services/documentService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_BYTES, files: 1 },
});

function handleErrors(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File must be at most 5 MB' : err.message;
    return res.status(400).json({ error: message });
  }
  if (err instanceof DocumentError) return res.status(err.status).json({ error: err.message });
  next(err);
}


// FR-M6-05: requireChildAccess() without allowChild, so the child gets 403 everywhere.
const childDocumentsRouter = express.Router({ mergeParams: true });
childDocumentsRouter.use(requireAuth);

// FR-M6-03
childDocumentsRouter.get('/', requireChildAccess(), (req, res) => {
  res.json(listDocuments(req.childId));
});

// FR-M6-01, FR-M6-02: the access check runs before multer reads the file.
childDocumentsRouter.post('/', requireChildAccess(), upload.single('file'), (req, res) => {
  res.status(201).json(saveDocument(req.childId, req.user, req.file));
});

childDocumentsRouter.use(handleErrors);

function loadDocument(req, res, next) {
  const documentId = Number(req.params.documentId);
  if (!Number.isInteger(documentId) || documentId <= 0) {
    return res.status(400).json({ error: 'Invalid document id' });
  }
  req.document = findDocument(documentId);
  req.params.childId = String(req.document.childId);
  next();
}

const documentFilesRouter = express.Router();
documentFilesRouter.use(requireAuth);

// FR-M6-04: "inline" lets the browser show the file; the client can still save it.
documentFilesRouter.get('/:documentId/file', loadDocument, requireChildAccess(), (req, res) => {
  const { fileName, mimeType } = req.document;
  res.sendFile(filePathOf(req.document), {
      dotfiles: 'allow',
    headers: {
      'Content-Type': mimeType,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

documentFilesRouter.use(handleErrors);

module.exports = { childDocumentsRouter, documentFilesRouter };