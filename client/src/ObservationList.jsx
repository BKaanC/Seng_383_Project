import { useEffect, useState } from 'react'
import { authFetch } from './api'
import ObservationForm from './ObservationForm'
import { AREA_LABELS } from './taskAreas'
import './Observations.css'

function formatDate(value) {
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${day}.${month}.${year}`
}

// Newest first, like the API: by date, then by the order they were added.
function newestFirst(a, b) {
  return b.observedOn.localeCompare(a.observedOn) || b.id - a.id
}

async function saveObservation(url, method, observation) {
  const res = await authFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(observation),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

// FR-M5-03: the parent and linked specialists see the child's observations,
// newest first. FR-M5-04: this screen is not shown to the child.
// FR-M5-01: a linked specialist adds an observation.
// FR-M5-02, FR-M5-05: a specialist edits only their own observations.
function ObservationList({ childId, role, userId }) {
  const [observations, setObservations] = useState([])
  const [status, setStatus] = useState('loading')
  const [editingId, setEditingId] = useState(null)

  useEffect(() => {
    let ignore = false
    authFetch(`/api/children/${childId}/observations`)
      .then((res) => {
        if (res.status === 403) throw new Error('forbidden')
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Unexpected response')
        if (!ignore) {
          setObservations(data)
          setStatus('ready')
        }
      })
      .catch((err) => {
        if (!ignore) setStatus(err.message === 'forbidden' ? 'forbidden' : 'error')
      })
    return () => {
      ignore = true
    }
  }, [childId])

  async function addObservation(observation) {
    const created = await saveObservation(`/api/children/${childId}/observations`, 'POST', observation)
    setObservations((current) => [...current, created].sort(newestFirst))
  }

  async function editObservation(id, observation) {
    const updated = await saveObservation(`/api/observations/${id}`, 'PUT', observation)
    setObservations((current) =>
      current.map((o) => (o.id === updated.id ? updated : o)).sort(newestFirst)
    )
    setEditingId(null)
  }

  // Only a linked specialist can add; an unlinked one gets 403 for the list.
  const canAdd = role === 'specialist' && status === 'ready'
  const canEdit = (observation) => role === 'specialist' && observation.specialistId === userId

  return (
    <section className="observations" aria-labelledby="observations-title">
      <h2 id="observations-title">Gözlemler</h2>

      {status === 'loading' && <p>Yükleniyor…</p>}
      {status === 'forbidden' && (
        <p role="alert" className="error">
          Bu çocuğun gözlemlerini yalnızca ebeveyni ve bağlı uzmanları görebilir.
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="error">
          Gözlemler yüklenemedi.
        </p>
      )}
      {status === 'ready' && observations.length === 0 && (
        <p className="schedule-empty">Henüz gözlem yok.</p>
      )}
      {status === 'ready' && observations.length > 0 && (
        <ul className="observation-list">
          {observations.map((observation) => (
            <li key={observation.id} className="observation">
              {editingId === observation.id ? (
                <ObservationForm
                  label="Gözlemi düzenle"
                  submitLabel="Değişiklikleri kaydet"
                  initial={{
                    area: observation.area,
                    observedOn: observation.observedOn,
                    text: observation.text,
                  }}
                  onSave={(changes) => editObservation(observation.id, changes)}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <>
                  <span className="observation-meta">
                    {AREA_LABELS[observation.area] ?? observation.area} ·{' '}
                    {formatDate(observation.observedOn)} · {observation.specialistName}
                  </span>
                  <p>{observation.text}</p>
                  {observation.editedAt && (
                    <span className="observation-edited">
                      Düzenlendi ({formatDate(observation.editedAt)})
                    </span>
                  )}
                  {canEdit(observation) && (
                    <button
                      type="button"
                      className="observation-edit-button"
                      onClick={() => setEditingId(observation.id)}
                    >
                      Düzenle
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {canAdd && (
        <ObservationForm
          label="Gözlem ekle"
          title="Yeni gözlem ekle"
          submitLabel="Gözlemi kaydet"
          onSave={addObservation}
        />
      )}
    </section>
  )
}

export default ObservationList
