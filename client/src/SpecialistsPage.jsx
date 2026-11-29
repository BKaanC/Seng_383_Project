import { useEffect, useState } from 'react'
import { authFetch } from './api'
import { SPECIALIST_TYPES, formatLinkDate, typeLabel } from './specialistTypes'
import './Specialists.css'

async function errorMessage(res, fallback) {
  const data = await res.json().catch(() => ({}))
  return data.error || fallback
}

// FR-M2-01, 02, 03, 04, 07: a parent links, lists and removes specialists.
function SpecialistsPage({ childId }) {
  const [specialists, setSpecialists] = useState([])
  const [status, setStatus] = useState('loading')
  const [email, setEmail] = useState('')
  const [specialistType, setSpecialistType] = useState(SPECIALIST_TYPES[0].value)
  const [formError, setFormError] = useState('')
  const [listError, setListError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmingId, setConfirmingId] = useState(null)

  useEffect(() => {
    let ignore = false
    authFetch(`/api/children/${childId}/specialists`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Unexpected response')
        if (!ignore) {
          setSpecialists(data)
          setStatus('ready')
        }
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true
    }
  }, [childId])

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setSubmitting(true)
    try {
      const res = await authFetch(`/api/children/${childId}/specialists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, specialistType }),
      })
      if (!res.ok) {
        setFormError(await errorMessage(res, `Uzman bağlanamadı (HTTP ${res.status})`))
        return
      }
      const link = await res.json()
      setSpecialists((current) => [...current, link])
      setEmail('')
    } catch {
      setFormError('Sunucuya ulaşılamadı.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleUnlink(specialistId) {
    setListError('')
    try {
      const res = await authFetch(
        `/api/children/${childId}/specialists/${specialistId}`,
        { method: 'DELETE' }
      )
      if (!res.ok) {
        setListError(await errorMessage(res, `Bağlantı kaldırılamadı (HTTP ${res.status})`))
      } else {
        setSpecialists((current) =>
          current.filter((item) => item.specialistId !== specialistId)
        )
      }
    } catch {
      setListError('Sunucuya ulaşılamadı.')
    }
    setConfirmingId(null)
  }

  return (
    <section className="specialists" aria-labelledby="specialists-title">
      <h2 id="specialists-title">Uzmanlar</h2>

      {status === 'loading' && <p>Yükleniyor…</p>}
      {status === 'error' && (
        <p role="alert" className="error">
          Uzmanlar yüklenemedi.
        </p>
      )}
      {listError && (
        <p role="alert" className="error">
          {listError}
        </p>
      )}
      {status === 'ready' && specialists.length === 0 && (
        <p className="schedule-empty">Henüz bağlı uzman yok.</p>
      )}
      {status === 'ready' && specialists.length > 0 && (
        <ul className="specialist-list">
          {specialists.map((item) => (
            <li key={item.id}>
              <div className="specialist-main">
                <strong>{item.name}</strong>
                <span>{`${typeLabel(item.specialistType)} · Bağlantı tarihi ${formatLinkDate(item.linkedAt)}`}</span>
              </div>
              {confirmingId === item.specialistId ? (
                <div className="specialist-confirm">
                  <span>Bağlantıyı kaldırmak istediğinize emin misiniz?</span>
                  <button type="button" onClick={() => handleUnlink(item.specialistId)}>
                    Evet, kaldır
                  </button>
                  <button type="button" onClick={() => setConfirmingId(null)}>
                    Vazgeç
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={`${item.name} bağlantısını kaldır`}
                  onClick={() => setConfirmingId(item.specialistId)}
                >
                  Kaldır
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form className="specialist-form" onSubmit={handleSubmit}>
        <h3>Uzman bağla</h3>
        <label>
          Uzmanın e-postası
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label>
          Uzmanlık türü
          <select
            value={specialistType}
            onChange={(event) => setSpecialistType(event.target.value)}
          >
            {SPECIALIST_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        {formError && (
          <p role="alert" className="error">
            {formError}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          Uzmanı bağla
        </button>
      </form>
    </section>
  )
}

export default SpecialistsPage