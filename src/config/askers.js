/** The people who can ask a question in the app. The keys are the ones Iddiotquiz knows them by. */
export const ASKERS = [
  { key: 'berrum', label: 'Berrum' },
  { key: 'beyer', label: 'Beyer' },
  { key: 'sandra', label: 'Sandra' },
  { key: 'mabbro', label: 'Mabbro' },
  { key: 'beltedyret', label: 'Beltedyret' },
  { key: 'rossmann', label: 'Rossmann' },
]
export const askerName = key => ASKERS.find(a => a.key === key)?.label || ''
/** How many questions each one asks, in the order above, with those nobody is chosen for last. */
export function askerCounts(questions = []) {
  const count = key => questions.filter(q => (q.asker || '') === key).length
  return [...ASKERS, { key: '', label: 'Ikke valgt' }].map(a => ({ ...a, count: count(a.key) })).filter(a => a.count)
}
