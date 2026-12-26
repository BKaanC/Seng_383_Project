import { useState } from 'react'
import { authFetch } from './api'

const RATINGS = [
  { value: 'useful', label: 'Faydalı' },
  { value: 'wrong', label: 'Yanlış' },
]

async function sendRating(childId, week, rating) {
  let res
  try {
    res = await authFetch(`/api/children/${childId}/summary/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ week, rating }),
    })
  } catch {
    throw new Error('Sunucuya ulaşılamadı.')
  }
  if (!res.ok) throw new Error(`Geri bildirim kaydedilemedi (HTTP ${res.status}).`)
}

// FR-M8-09: the parent or the specialist marks the summary as useful or wrong.
// They can change their answer; the server keeps the last one for the week.
function SummaryFeedback({ childId, week }) {
  const [saved, setSaved] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  async function handleClick(rating) {
    setSaving(true)
    setError(null)
    try {
      await sendRating(childId, week, rating)
      setSaved(rating)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="ai-summary-feedback" role="group" aria-labelledby="ai-summary-feedback-question">
      <p id="ai-summary-feedback-question">Bu özet faydalı mıydı?</p>
      <div className="ai-summary-feedback-buttons">
        {RATINGS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={saved === value}
            disabled={saving}
            onClick={() => handleClick(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {saved && !error && <p role="status">Geri bildiriminiz kaydedildi.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}

export default SummaryFeedback
