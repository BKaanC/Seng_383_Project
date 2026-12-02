import { useState } from 'react'
import { AREA_LABELS } from './taskAreas'

const EMPTY = { area: 'language', observedOn: '', text: '' }

// FR-M5-01: an observation has a development area, a date and text.
// onSave sends the observation and throws an Error with a message if it fails.
function ObservationForm({ label, title, submitLabel, initial = EMPTY, onSave, onCancel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(field) {
    return (event) => setForm({ ...form, [field]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!form.observedOn) {
      setError('Gözlem tarihini gün, ay ve yıl olarak seçin.')
      return
    }
    if (!form.text.trim()) {
      setError('Gözlem metnini yazın.')
      return
    }
    setSaving(true)
    try {
      await onSave({ area: form.area, observedOn: form.observedOn, text: form.text.trim() })
      setForm(initial)
    } catch (err) {
      setError(`Gözlem kaydedilemedi: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="observation-form" onSubmit={handleSubmit} aria-label={label} noValidate>
      {title && <h3>{title}</h3>}
      <label>
        Gelişim alanı
        <select value={form.area} onChange={update('area')}>
          {Object.entries(AREA_LABELS).map(([value, areaLabel]) => (
            <option key={value} value={value}>
              {areaLabel}
            </option>
          ))}
        </select>
      </label>
      <label>
        Gözlem tarihi
        <input type="date" value={form.observedOn} onChange={update('observedOn')} required />
      </label>
      <label>
        Gözlem
        <textarea value={form.text} onChange={update('text')} required maxLength={1000} rows={3} />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="observation-form-buttons">
        <button type="submit" disabled={saving}>
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={saving}>
            Vazgeç
          </button>
        )}
      </div>
    </form>
  )
}

export default ObservationForm
