const express = require('express');
const { requireAuth } = require('../auth');
const { requireChildAccess } = require('../middleware/childAccess');
const {
  listTasks,
  createTask,
  completeTask,
  ValidationError,
  ForbiddenError,
  NotFoundError,
} = require('../services/taskService');

// M4 tasks. Every request needs a login (FR-M1-04).
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function handleErrors(err, req, res, next) {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if (err instanceof ForbiddenError) return res.status(403).json({ error: err.message });
  if (err instanceof NotFoundError) return res.status(404).json({ error: err.message });
  next(err);
}

// /api/children/:childId/tasks
// requireChildAccess (FR-M2-05): 400 for an invalid id, 404 for an unknown child,
// 403 for anyone but the parent, a linked specialist or (for reading) the child.
const childTasksRouter = express.Router({ mergeParams: true });
childTasksRouter.use(requireAuth);

// FR-M4-02: the child sees their own tasks.
childTasksRouter.get('/', requireChildAccess({ allowChild: true }), (req, res) => {
  res.json(listTasks(req.childId, req.query.week));
});

// FR-M4-01: the parent or a linked specialist assigns a task.
childTasksRouter.post('/', requireChildAccess(), (req, res) => {
  res.status(201).json(createTask(req.user, req.childId, req.body));
});

childTasksRouter.use(handleErrors);

// /api/tasks/:taskId
const tasksRouter = express.Router();
tasksRouter.use(requireAuth);

tasksRouter.patch('/:taskId', (req, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: 'Invalid task id' });
  res.json(completeTask(req.user, taskId, req.body));
});

tasksRouter.use(handleErrors);

module.exports = { childTasksRouter, tasksRouter };
