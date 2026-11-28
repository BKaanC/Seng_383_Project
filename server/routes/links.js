const express = require('express')
const { requireAuth } = require('../auth')
const {
  linkSpecialist,
  listSpecialists,
  unlinkSpecialist,
  listChildren,
  LinkError,
} = require('../services/linkService')

const router = express.Router()


function parseId(value) {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}


function run(res, work) {
  try {
    return work()
  } catch (err) {
    if (err instanceof LinkError) {
      return res.status(err.status).json({ error: err.message })
    }
    throw err
  }
}


router.get('/children', requireAuth, (req, res) => {
  res.json(listChildren(req.user))
})


router.get('/children/:childId/specialists', requireAuth, (req, res) => {
  const childId = parseId(req.params.childId)
  if (!childId) return res.status(400).json({ error: 'Invalid child id' })
  run(res, () => res.json(listSpecialists(req.user, childId)))
})


router.post('/children/:childId/specialists', requireAuth, (req, res) => {
  const childId = parseId(req.params.childId)
  if (!childId) return res.status(400).json({ error: 'Invalid child id' })
  run(res, () => res.status(201).json(linkSpecialist(req.user, childId, req.body)))
})


router.delete('/children/:childId/specialists/:specialistId', requireAuth, (req, res) => {
  const childId = parseId(req.params.childId)
  const specialistId = parseId(req.params.specialistId)
  if (!childId || !specialistId) {
    return res.status(400).json({ error: 'Invalid id' })
  }
  run(res, () => {
    unlinkSpecialist(req.user, childId, specialistId)
    res.status(204).end()
  })
})

module.exports = router