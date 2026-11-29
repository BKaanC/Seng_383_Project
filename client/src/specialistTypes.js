export const SPECIALIST_TYPES = [
  { value: 'teacher', label: 'Öğretmen' },
  { value: 'psychologist', label: 'Psikolog' },
  { value: 'doctor', label: 'Doktor' },
  { value: 'special_ed', label: 'Özel eğitim uzmanı' },
  { value: 'coach', label: 'Koç' },
]

export function typeLabel(value) {
  const found = SPECIALIST_TYPES.find((type) => type.value === value)
  return found ? found.label : value
}


export function formatLinkDate(value) {
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${day}.${month}.${year}`
}