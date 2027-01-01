// Whether the chain still holds after something is changed. A script cannot hear a rhyme or a double meaning,
// so it does not judge a link that stands. It looks for links where one end is changed and the other is not.
import { linkPlace } from './links.js'
import { applySuggestion } from './suggest.js'
import { normal, place, plain } from './text.js'

const pairs = questions => questions.slice(1).map((to, i) => ({ id: `${questions[i]._key}>${to._key}`, from: questions[i], to, number: i + 1 }))
const standing = (question, type) => {
  const at = linkPlace(question, type)
  return at?.field ? at.word : ''
}
const has = (question, fields, word) => fields.some(field => place(plain(question[field]), word) >= 0)

/** The two words that link the questions, as they stand in the texts. Often only one is marked, and the other is the same word. */
export function linkBetween(from, to) {
  const out = standing(from, 'transitionOut')
  const inn = standing(to, 'transitionIn')
  return {
    out: out || (inn && has(from, ['answer', 'extraInfo'], inn) ? inn : ''),
    inn: inn || (out && has(to, ['question'], out) ? out : ''),
  }
}

/** The same word, or a good piece of it. */
export function related(a, b) {
  const [x, y] = [normal(a || ''), normal(b || '')]
  if (!x || !y) return false
  if (x.includes(y) || y.includes(x)) return true
  for (let i = 0; i + 4 <= x.length; i++) if (y.includes(x.slice(i, i + 4))) return true
  return false
}

/** All the links as they are now, to compare with later. */
export const linksOf = questions => Object.fromEntries(pairs(questions).map(({ id, from, to }) => [id, linkBetween(from, to)]))

/**
 * The links that no longer hold, compared with how they were: [{ id, from, to, number, out, inn }]. `number` is the question it leads from.
 * `plans` tells which question a new one was written to follow.
 */
export function brokenLinks(before, questions, plans = {}) {
  return pairs(questions).filter(({ from, to }) => plain(from.answer) && plain(to.question)).map(pair => ({ ...pair, ...linkBetween(pair.from, pair.to) })).filter(({ id, from, to, out, inn }) => {
    if (related(out, inn)) return false
    const was = before[id]
    if (!was) return !!plans[to._key] && plans[to._key] !== from._key
    const changed = (old, now) => !!old && normal(old) !== normal(now)
    const lost = (was.out && !out) || (was.inn && !inn)
    return !!lost || changed(was.out, out) !== changed(was.inn, inn)
  }).map(({ id, from, to, number, out, inn }) => ({ id, from: from._key, to: to._key, number, out, inn }))
}

/** What to compare with from now on. A link that is broken, or waits for an answer to a suggestion, is remembered as it was. */
export function keepLinks(before, questions, { plans = {}, waiting = [] } = {}) {
  const broken = new Set(brokenLinks(before, questions, plans).map(l => l.id))
  const now = linksOf(questions)
  for (const { id, from, to } of pairs(questions)) {
    const wait = broken.has(id) || waiting.includes(from._key) || waiting.includes(to._key)
    if (wait && before[id]) now[id] = before[id]
    else if (broken.has(id)) delete now[id]
  }
  return now
}

/** Where a new question goes: before the ones that were written to come after it, otherwise last. */
export function spotFor(keys, suggestion) {
  const at = keys.findIndex(key => suggestion.then?.includes(key))
  return at < 0 ? keys.length : at
}

/** The questions as they would be with these suggestions. */
export function withSuggestions(questions, suggestions) {
  const next = [...questions]
  for (const s of suggestions) {
    let at = next.findIndex(q => q._key === s.key)
    if (at < 0) {
      if (!s.isNew) continue
      at = spotFor(next.map(q => q._key), s)
      next.splice(at, 0, { _key: s.key, question: [], answer: [], options: [] })
    }
    next[at] = applySuggestion(next[at], s)
  }
  return next
}
