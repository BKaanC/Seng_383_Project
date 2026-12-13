import { useEffect, useState } from 'react'
import { authFetch } from './api'
import AddEventForm from './AddEventForm'
import AiSummaryCard from './AiSummaryCard'
import DocumentsPage from './DocumentsPage'
import MyChildrenPage from './MyChildrenPage'
import ObservationList from './ObservationList'
import SpecialistsPage from './SpecialistsPage'
import TaskList from './TaskList'
import WeeklySchedule from './WeeklySchedule'
import WeeklyStats from './WeeklyStats'

// FR-M3-01: only parents and specialists add events.
const ROLES_THAT_ADD_EVENTS = ['parent', 'specialist']

// FR-M7-04: the parent and specialists see the weekly statistics.
const ROLES_THAT_SEE_STATS = ['parent', 'specialist']

// FR-M5-03, FR-M5-04: the parent and specialists see the observations, the child does not.
const ROLES_THAT_SEE_OBSERVATIONS = ['parent', 'specialist']

// FR-M8-01: the parent and specialists ask for the AI summary; the child does not see it.
const ROLES_THAT_SEE_SUMMARY = ['parent', 'specialist']

// FR-M6-03, FR-M6-05: the parent and specialists see the documents, the child does not.
const ROLES_THAT_SEE_DOCUMENTS = ['parent', 'specialist']

const ROLE_TITLES = {
  parent: 'Ebeveyn',
  specialist: 'Uzman',
  child: 'Çocuk',
}

// Everything that belongs to one child. RoleScreen gives it key={childId},
// so choosing another child starts it fresh (week, forms, lists).
function ChildWorkspace({ user, childId }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [week, setWeek] = useState(null)
  const [taskVersion, setTaskVersion] = useState(0)

  return (
    <>
      {ROLES_THAT_ADD_EVENTS.includes(user.role) && (
        <AddEventForm childId={childId} onAdded={() => setReloadKey((key) => key + 1)} />
      )}
      <WeeklySchedule
        childId={childId}
        userId={user.id}
        reloadKey={reloadKey}
        onWeekChange={setWeek}
      />
      {ROLES_THAT_SEE_STATS.includes(user.role) && week && (
        <WeeklyStats childId={childId} week={week} reloadKey={taskVersion} />
      )}
      <TaskList
        childId={childId}
        role={user.role}
        onChanged={() => setTaskVersion((version) => version + 1)}
      />
      {ROLES_THAT_SEE_OBSERVATIONS.includes(user.role) && (
        <ObservationList childId={childId} role={user.role} userId={user.id} />
      )}
      {ROLES_THAT_SEE_SUMMARY.includes(user.role) && week && (
        <AiSummaryCard childId={childId} week={week} />
      )}
      {ROLES_THAT_SEE_DOCUMENTS.includes(user.role) && <DocumentsPage childId={childId} />}
      {user.role === 'parent' && <SpecialistsPage childId={childId} />}
    </>
  )
}

function RoleScreen({ user }) {
  const title = ROLE_TITLES[user.role] ?? user.role
  const isChild = user.role === 'child'
  const [children, setChildren] = useState([])
  const [status, setStatus] = useState(isChild ? 'ready' : 'loading')
  const [selectedId, setSelectedId] = useState(null)

  // FR-M2: the parent sees their own children, a specialist the linked ones.
  useEffect(() => {
    if (isChild) return undefined
    let ignore = false
    authFetch('/api/children')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Unexpected response')
        if (!ignore) {
          setChildren(data)
          setStatus('ready')
        }
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true
    }
  }, [isChild])

  // FR-M3-04: a child sees only their own data. Others start with the first child.
  const childId = isChild ? user.id : (selectedId ?? children[0]?.id ?? null)

  return (
    <main className="app">
      <h1>Synergy</h1>
      <h2>{`${title} ekranı`}</h2>
      <p>Hoş geldin, {user.name}.</p>

      {!isChild && status === 'loading' && <p>Yükleniyor…</p>}
      {!isChild && status === 'error' && (
        <p role="alert" className="error">
          Çocuk listesi yüklenemedi.
        </p>
      )}
      {!isChild && status === 'ready' && children.length === 0 && (
        <p className="schedule-empty">
          {user.role === 'parent'
            ? 'Henüz kayıtlı bir çocuk yok.'
            : 'Henüz bağlı olduğunuz bir çocuk yok.'}
        </p>
      )}
      {!isChild && children.length > 0 && (
        <label className="child-select">
          Çocuk
          <select value={childId} onChange={(event) => setSelectedId(Number(event.target.value))}>
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {childId && <ChildWorkspace key={childId} user={user} childId={childId} />}
      {user.role === 'specialist' && <MyChildrenPage />}
    </main>
  )
}

export default RoleScreen