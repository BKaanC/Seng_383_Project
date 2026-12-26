import { useState } from 'react'
import { authFetch } from './api'
import { AREA_LABELS } from './taskAreas'
import SummaryFeedback from './SummaryFeedback'
import './AiSummaryCard.css'

// Where each kind of source record is shown on the same screen.
const SOURCE_KINDS = {
  event: { label: 'Etkinlik', href: '#weekly-schedule-title' },
  task: { label: 'Görev', href: '#task-list-title' },
  observation: { label: 'Gözlem', href: '#observations-title' },
}

function formatDate(value) {
  const [year, month, day] = value.split('-')
  return `${day}.${month}.${year}`
}

function sourceText(source) {
  const name = source.title ?? AREA_LABELS[source.area] ?? source.area
  return `${name} · ${formatDate(source.date)}`
}

async function requestSummary(childId, week) {
  let res
  try {
    res = await authFetch(`/api/children/${childId}/summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ week }),
    })
  } catch {
    throw new Error('Sunucuya ulaşılamadı.')
  }
  if (res.status === 503) {
    throw new Error('AI özeti şu an oluşturulamıyor. Lütfen daha sonra tekrar deneyin.')
  }
  if (!res.ok) throw new Error(`Özet oluşturulamadı (HTTP ${res.status}).`)
  const data = await res.json().catch(() => null)
  if (!data || !Array.isArray(data.sources)) throw new Error('Özet oluşturulamadı.')
  return data
}

// FR-M8-01: the parent or a linked specialist asks for a summary of the selected week.
// FR-M8-04: the summary is labelled "AI-generated" and lists its source records.
// FR-M8-07: if the AI service fails, only this card shows a message.
// FR-M8-09: under the summary the user can mark it as useful or wrong.
function AiSummaryCard({ childId, week }) {
  // The result is kept with its week, so another week never shows an old summary.
  const [result, setResult] = useState(null)
  const current = result && result.week === week ? result : null
  const loading = current?.status === 'loading'

  async function handleClick() {
    setResult({ week, status: 'loading' })
    try {
      const data = await requestSummary(childId, week)
      setResult((latest) => (latest?.week === week ? { week, status: 'ready', data } : latest))
    } catch (err) {
      setResult((latest) =>
        latest?.week === week ? { week, status: 'error', message: err.message } : latest
      )
    }
  }

  return (
    <section className="ai-summary" aria-labelledby="ai-summary-title">
      <h2 id="ai-summary-title">Haftalık AI özeti</h2>
      <button type="button" onClick={handleClick} disabled={loading}>
        {current?.status === 'ready' ? 'Özeti yenile' : 'Özet oluştur'}
      </button>

      {loading && <p>Özet hazırlanıyor…</p>}
      {current?.status === 'error' && (
        <p role="alert" className="error">
          {current.message}
        </p>
      )}
      {current?.status === 'ready' && current.data.summary === null && (
        <p className="ai-summary-empty">Bu hafta özetlenecek kayıt yok.</p>
      )}
      {current?.status === 'ready' && current.data.summary !== null && (
        <article className="ai-summary-card">
          <p className="ai-summary-label">
            <span className="ai-summary-badge">{current.data.label}</span>
            {current.data.mode === 'mock' && <span> Örnek özet (mock mod)</span>}
          </p>
          <p className="ai-summary-text">{current.data.summary}</p>
          <p className="ai-summary-note">
            Bu özet yalnızca bir öneridir; tanı koymaz ve karar vermez. Kararı aile ve uzmanlar verir.
          </p>
          <h3>Kaynaklar</h3>
          <ul className="ai-summary-sources">
            {current.data.sources.map((source) => {
              const kind = SOURCE_KINDS[source.type] ?? { label: source.type, href: undefined }
              return (
                <li key={source.code}>
                  <a href={kind.href}>
                    [{source.code}] {kind.label}: {sourceText(source)}
                  </a>
                </li>
              )
            })}
          </ul>
          <SummaryFeedback childId={childId} week={week} />
        </article>
      )}
    </section>
  )
}

export default AiSummaryCard
