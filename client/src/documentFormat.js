// FR-M6-02: the same limits as the server; the server checks again.
export const MAX_SIZE_BYTES = 5 * 1024 * 1024

export const TYPE_LABELS = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
}

export function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// SQLite stores "2026-12-09 12:10:00" in UTC.
export function formatUploadDate(value) {
  const date = new Date(`${String(value).replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })
}