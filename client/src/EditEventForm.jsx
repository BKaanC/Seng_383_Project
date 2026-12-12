import { useState } from 'react'
import { authFetch } from './api'
import { DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH, checkEvent } from './eventForm'

// The API gives times as '2026-11-09T17:00:00'; the form uses date and HH:MM.
function formOf(event) {
  return {
    title: event.title,
    date: event.startTime.slice(0, 10),
    startTime: event.startTime.slice(11, 16),
    endTime: event.endTime.slice(11, 16),
    description: event.description ?? '',
  }
}

// FR-M3-06: the user who added the event changes it. FR-M3-05 applies as when adding.
function EditEventForm({ event, onSaved, onCancel }) {
  const [form, setForm] = useState(() => formOf(event))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const problem = checkEvent(form)
    setError(problem)
    if (problem) return

    setSaving(true)
    try {
      let res
      try {
        res = await authFetch(`/api/events/${event.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        })
      } catch {
        throw new Error('Sunucuya ulaşılamadı. Sunucunun çalıştığından emin olun.')
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `Etkinlik kaydedilemedi (HTTP ${res.status})`)
      onSaved(data)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="edit-event-form" onSubmit={handleSubmit} aria-label="Etkinliği düzenle" noValidate>
      <label>
        Başlık
        <input type="text" maxLength={TITLE_MAX_LENGTH} value={form.title} onChange={update('title')} />
      </label>
      <div className="edit-event-row">
        <label>
          Tarih
          <input type="date" value={form.date} onChange={update('date')} />
        </label>
        <label>
          Başlangıç
          <input type="time" value={form.startTime} onChange={update('startTime')} />
        </label>
        <label>
          Bitiş
          <input type="time" value={form.endTime} onChange={update('endTime')} />
        </label>
      </div>
      <label>
        Açıklama (isteğe bağlı)
        <textarea
          rows={2}
          maxLength={DESCRIPTION_MAX_LENGTH}
          value={form.description}
          onChange={update('description')}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="event-buttons">
        <button type="submit" disabled={saving}>
          Kaydet
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Vazgeç
        </button>
      </div>
    </form>
  )
}

export default EditEventForm
