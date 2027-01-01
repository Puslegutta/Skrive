import { linkWord, normal, plain, rewrite } from './text.js'

const FIELDS = ['question', 'answer', 'extraInfo']
const LINKS = ['transitionIn', 'transitionOut']
export const LABELS = { question: 'Spørsmål', answer: 'Svar', options: 'Gale svar', extraInfo: 'Visste du', transitionIn: 'Ord inn', transitionOut: 'Ord ut' }

/** Everything a suggestion can change, as plain text. */
export const textsOf = question => ({
  question: plain(question?.question),
  answer: plain(question?.answer),
  options: (question?.options || []).filter(Boolean),
  extraInfo: plain(question?.extraInfo),
  transitionIn: linkWord(question, 'transitionIn') || '',
  transitionOut: linkWord(question, 'transitionOut') || '',
})

const asText = value => (Array.isArray(value) ? value.join(', ') : value || '')
/** What differs between two sets of texts: [{ field, label, from, to }]. A field that is missing in one of them is not compared. */
export const changes = (before, after) => Object.keys(LABELS)
  .filter(field => before?.[field] != null && after?.[field] != null && asText(before[field]) !== asText(after[field]))
  .map(field => ({ field, label: LABELS[field], from: asText(before[field]), to: asText(after[field]) }))

/** A suggestion as it is after the writer has worked on it: `edit` holds the changed texts and the fields that are left out. */
export function chosenFrom({ edit, ...suggestion }) {
  const result = { ...suggestion, ...edit?.texts }
  for (const field of edit?.left || []) delete result[field]
  for (const field of [...FIELDS, ...LINKS]) if (result[field] != null) result[field] = result[field].trim().replace(/\s+/g, ' ')
  for (const field of ['question', 'answer', ...LINKS]) if (!result[field]) delete result[field]
  if (result.options) result.options = result.options.map(o => o.trim()).filter(Boolean)
  return result
}

/** The question someone suggested a change to has been edited since. */
export const isStale = (question, suggestion) =>
  !question || plain(question.question) !== suggestion.before.question || plain(question.answer) !== suggestion.before.answer

/** The question with the suggested texts. Link words keep their marks, or are kept as text when they no longer stand in it. */
export function applySuggestion(question, suggestion) {
  const next = { ...question }
  for (const field of FIELDS) if (suggestion[field] != null) next[field] = suggestion[field] ? rewrite(question[field], suggestion[field]) : undefined
  if (suggestion.options) next.options = [...suggestion.options]
  if (suggestion.source) next.source = suggestion.source
  for (const type of LINKS) {
    const word = suggestion[type] || linkWord(question, type)
    if (!word) continue
    if (linkWord(next, type) && normal(linkWord(next, type)) === normal(word)) continue
    for (const field of FIELDS) if (Array.isArray(next[field])) next[field] = unmark(next[field], type)
    next[type] = undefined
    // The word out belongs in the answer, also when it stands in the question too
    const home = (type === 'transitionOut' ? ['answer', 'extraInfo', 'question'] : FIELDS).find(f => Array.isArray(next[f]) && plain(next[f]).toLowerCase().includes(word.toLowerCase()))
    if (home) next[home] = mark(next[home], type, word)
    else next[type] = word
  }
  return next
}

function unmark(blocks, type) {
  return blocks.map(b => {
    const gone = (b.markDefs || []).filter(m => m._type === type).map(m => m._key)
    if (!gone.length) return b
    return { ...b, markDefs: b.markDefs.filter(m => !gone.includes(m._key)), children: b.children.map(c => ({ ...c, marks: (c.marks || []).filter(m => !gone.includes(m)) })) }
  })
}

function mark(blocks, type, word) {
  const [block] = blocks
  const def = { _key: `${type}-${block._key}`, _type: type, dummy: type === 'transitionIn' ? 'in' : 'out' }
  // rewrite() finds a mark by the text under it, so hand it the word as an extra span
  const withMark = { ...block, markDefs: [...(block.markDefs || []), def], children: [...block.children, { _type: 'span', text: word, marks: [def._key] }] }
  return rewrite([withMark], plain(blocks))
}
