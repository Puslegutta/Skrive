export const STATUSES = [
  { key: 'draft', label: 'Utkast' },
  { key: 'inProgress', label: 'Under arbeid' },
  { key: 'review', label: 'Til sjekk' },
  { key: 'done', label: 'Ferdig' },
]
export const statusName = status => STATUSES.find(s => s.key === (status || 'draft'))?.label || status
