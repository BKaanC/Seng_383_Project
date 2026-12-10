const express = require('express');
const cors = require('cors');
const db = require('./db');
const bcrypt = require('bcryptjs');
const { signToken, requireAuth } = require('./auth');
const { childEventsRouter, eventsRouter } = require('./routes/events');
const { childTasksRouter, tasksRouter } = require('./routes/tasks');
const statsRouter = require('./routes/stats');
const { childObservationsRouter, observationsRouter } = require('./routes/observations');
const summaryRouter = require('./routes/summary');
const linksRouter = require('./routes/links')
const documentsRouter = require('./routes/documents');const { childDocumentsRouter, documentFilesRouter } = require('./routes/documents');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// M1: log in with email and password, receive a signed token.
app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = db
    .prepare(
      'SELECT id, name, password_hash AS passwordHash, role FROM users WHERE email = ?'
    )
    .get(email.trim().toLowerCase());

  // Same message for unknown email and wrong password (FR-M1-02).
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  res.json({
    token: signToken(user),
    user: { id: user.id, name: user.name, role: user.role },
  });
});


app.get('/api/me', requireAuth, (req, res) => {
  const user = db
    .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
    .get(req.user.id);
  if (!user) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  res.json(user);
});

app.use('/api/children/:childId/events', childEventsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/children/:childId/tasks', childTasksRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/children/:childId/stats', statsRouter);
app.use('/api/children/:childId/observations', childObservationsRouter);
app.use('/api/observations', observationsRouter);
app.use('/api/children/:childId/documents', childDocumentsRouter);
app.use('/api/documents', documentFilesRouter);
app.use('/api/children/:childId/summary', summaryRouter);
app.use('/api', linksRouter)

module.exports = app;
