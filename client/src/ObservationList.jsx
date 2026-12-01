import { useEffect, useState } from 'react'
import { authFetch } from './api'
import { AREA_LABELS } from './taskAreas'
import './Observations.css'

function formatDate(value) {
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${day}.${month}.${year}`
}

// FR-M5-03: the parent and linked specialists see the child's observations,
// newest first. FR-M5-04: this screen is not shown to the child.
function ObservationList({ childId }) {
  const [observations, setObservations] = useState([])
  const [status, setStatus] = useState('loading')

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
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default ObservationList
