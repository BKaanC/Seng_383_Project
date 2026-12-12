// Shared by the add and edit event forms (FR-M3-01, FR-M3-05, FR-M3-06).
export const TITLE_MAX_LENGTH = 100
export const DESCRIPTION_MAX_LENGTH = 500

// Returns a message for the first problem, or '' when the input is fine.
// The server checks the same rules again.
export function checkEvent(form) {
  if (!form.title.trim()) return 'Başlık gerekli.'
  if (!form.date) return 'Tarih gerekli.'
  if (!form.startTime || !form.endTime) return 'Başlangıç ve bitiş saati gerekli.'
  // "HH:MM" strings compare correctly as text.
  if (form.endTime <= form.startTime) return 'Bitiş saati başlangıç saatinden sonra olmalı.'
  return ''
}
