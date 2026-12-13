import { useEffect, useRef, useState } from 'react'
import { authFetch } from './api'
import { MAX_SIZE_BYTES, TYPE_LABELS, formatSize, formatUploadDate } from './documentFormat'
import './Documents.css'

async function errorMessage(res, fallback) {
  const data = await res.json().catch(() => ({}))
  return data.error || fallback
}

// FR-M6-01..04: the parent and linked specialists list, upload and download documents.
// FR-M6-05: RoleScreen does not show this screen to the child; the API also returns 403.
function DocumentsPage({ childId }) {
  const [documents, setDocuments] = useState([])
  const [status, setStatus] = useState('loading')
  const [file, setFile] = useState(null)
  const [formError, setFormError] = useState('')
  const [listError, setListError] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef(null)

  useEffect(() => {
    let ignore = false
    authFetch(`/api/children/${childId}/documents`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Unexpected response')
        if (!ignore) {
          setDocuments(data)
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

  function clearFileInput() {
    setFile(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  function handleFileChange(event) {
    const chosen = event.target.files[0] ?? null
    setFormError('')
    if (!chosen) {
      setFile(null)
      return
    }
    if (!TYPE_LABELS[chosen.type]) {
      setFormError('Sadece PDF, JPEG ve PNG dosyaları yüklenebilir.')
      clearFileInput()
      return
    }
    if (chosen.size > MAX_SIZE_BYTES) {
      setFormError('Dosya en fazla 5 MB olabilir.')
      clearFileInput()
      return
    }
    setFile(chosen)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!file) {
      setFormError('Lütfen bir dosya seçin.')
      return
    }
    setFormError('')
    setUploading(true)
    const body = new FormData()
    body.append('file', file)
    try {
      // No Content-Type header: the browser sets multipart/form-data with the boundary.
      const res = await authFetch(`/api/children/${childId}/documents`, { method: 'POST', body })
      if (!res.ok) {
        setFormError(await errorMessage(res, `Dosya yüklenemedi (HTTP ${res.status})`))
        return
      }
      const created = await res.json()
      setDocuments((current) => [created, ...current])
      clearFileInput()
    } catch {
      setFormError('Sunucuya ulaşılamadı.')
    } finally {
      setUploading(false)
    }
  }

  // The file route needs the token, so a plain link would get 401.
  // We fetch the file, then let the browser save it under its original name.
  async function handleDownload(item) {
    setListError('')
    try {
      const res = await authFetch(`/api/documents/${item.id}/file`)
      if (!res.ok) {
        setListError(await errorMessage(res, `Dosya açılamadı (HTTP ${res.status})`))
        return
      }
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = url
            link.download = item.fileName
      // The link must be in the page, otherwise some browsers ignore the click.
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setListError('Sunucuya ulaşılamadı.')
    }
  }

  return (
    <section className="documents" aria-labelledby="documents-title">
      <h2 id="documents-title">Dokümanlar</h2>

      {status === 'loading' && <p>Yükleniyor…</p>}
      {status === 'error' && (
        <p role="alert" className="error">
          Dokümanlar yüklenemedi.
        </p>
      )}
      {listError && (
        <p role="alert" className="error">
          {listError}
        </p>
      )}
      {status === 'ready' && documents.length === 0 && (
        <p className="schedule-empty">Henüz doküman yok.</p>
      )}
      {status === 'ready' && documents.length > 0 && (
        <ul className="document-list">
          {documents.map((item) => (
            <li key={item.id}>
              <div className="document-main">
                <strong>{item.fileName}</strong>
                <span>
                  {`${TYPE_LABELS[item.mimeType] ?? item.mimeType} · ${formatSize(item.sizeBytes)} · ${item.uploaderName} · ${formatUploadDate(item.uploadedAt)}`}
                </span>
              </div>
              <button
                type="button"
                aria-label={`${item.fileName} dosyasını indir`}
                onClick={() => handleDownload(item)}
              >
                İndir
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="document-form" onSubmit={handleSubmit}>
        <h3>Doküman yükle</h3>
        <label>
          Dosya (PDF, JPEG veya PNG, en fazla 5 MB)
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={handleFileChange}
          />
        </label>
        {formError && (
          <p role="alert" className="error">
            {formError}
          </p>
        )}
        <button type="submit" disabled={uploading}>
          {uploading ? 'Yükleniyor…' : 'Yükle'}
        </button>
      </form>
    </section>
  )
}

export default DocumentsPage