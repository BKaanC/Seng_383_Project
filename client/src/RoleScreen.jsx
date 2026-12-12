import { useState } from 'react'
import AddEventForm from './AddEventForm'
import AiSummaryCard from './AiSummaryCard'
import DocumentsPage from './DocumentsPage'
import MyChildrenPage from './MyChildrenPage'
import ObservationList from './ObservationList'
import SpecialistsPage from './SpecialistsPage'
import TaskList from './TaskList'
import WeeklySchedule from './WeeklySchedule'
import WeeklyStats from './WeeklyStats'


// Until child selection (M2) is added, parents and specialists see the demo
// child from the seed data. A child sees their own schedule (FR-M3-04).
const DEMO_CHILD_ID = 1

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

function RoleScreen({ user }) {
  const title = ROLE_TITLES[user.role] ?? user.role
  const childId = user.role === 'child' ? user.id : DEMO_CHILD_ID
  const [reloadKey, setReloadKey] = useState(0)
  const [week, setWeek] = useState(null)
  const [taskVersion, setTaskVersion] = useState(0)

  return (
    <main className="app">
      <h1>Synergy</h1>
      <h2>{`${title} ekranı`}</h2>
      <p>Hoş geldin, {user.name}.</p>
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
      {user.role === 'specialist' && <MyChildrenPage />}
    </main>
  )
}

export default RoleScreen