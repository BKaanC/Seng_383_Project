import { useEffect, useState } from 'react'
import { authFetch } from './api'
import { formatLinkDate, typeLabel } from './specialistTypes'
import './Specialists.css'

// FR-M2-06: a specialist sees the children they are linked to.
function MyChildrenPage() {
  const [children, setChildren] = useState([])
  const [status, setStatus] = useState('loading')

  useEffect(() => {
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
  }, [])

  return (
    <section className="specialists" aria-labelledby="my-children-title">
      <h2 id="my-children-title">Çocuklarım</h2>

      {status === 'loading' && <p>Yükleniyor…</p>}
      {status === 'error' && (
        <p role="alert" className="error">
          Çocuk listesi yüklenemedi.
        </p>
      )}
      {status === 'ready' && children.length === 0 && (
        <p className="schedule-empty">Henüz bağlı olduğunuz bir çocuk yok.</p>
      )}
      {status === 'ready' && children.length > 0 && (
        <ul className="specialist-list">
          {children.map((child) => (
            <li key={child.id}>
              <div className="specialist-main">
                <strong>{child.name}</strong>
                {child.linkedAt && (
                  <span>{`${typeLabel(child.specialistType)} · Bağlantı tarihi ${formatLinkDate(child.linkedAt)}`}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default MyChildrenPage