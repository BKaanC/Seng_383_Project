const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { saveDocument, MAX_SIZE_BYTES, DocumentError } = require('../services/documentService');


const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_BYTES, files: 1 },
});

const router = express.Router({ mergeParams: true });
router.use(requireAuth);

// FR-M6-05: no allowChild, so the child gets 403.
// The access check runs before multer, so a user without access cannot send a file.
router.post('/', requireChildAccess(), upload.single('file'), (req, res) => {
  res.status(201).json(saveDocument(req.childId, req.user, req.file));
});

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File must be at most 5 MB' : err.message;
    return res.status(400).json({ error: message });
  }
  if (err instanceof DocumentError) return res.status(err.status).json({ error: err.message });
  next(err);
});

module.exports = router;