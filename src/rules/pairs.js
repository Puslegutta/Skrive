// A round can have an edition in the app and one in the book. The book round remembers where it came from.
import { normal, plain, rewrite } from './text.js'

/** The id of the app round a book round belongs to. */
export const appRoundOf = book => book.appRound || book.questions?.find(q => q.origin)?.origin.split(':')[0] || null

/** The other edition of a round, among [{ round, channel }]. */
export function otherEdition(all, channel, round) {
  if (!round) return null
  if (channel === 'app') return all.find(r => r.channel === 'book' && appRoundOf(r.round) === round._id)?.round || null
  const id = appRoundOf(round)
  return (id && all.find(r => r.channel === 'app' && r.round._id === id)?.round) || null
}

const CARRIED = ['question', 'answer', 'extraInfo', 'source']
const text = value => (typeof value === 'string' ? value : plain(value))

/**
 * What a save changed that fits the other edition too: the texts that were the same in both before.
 * A question with its own wording over there is left alone.
 * Gives { questions, changed: [number] }, with the questions of the other edition as they would become.
 */
export function carryOver(before, after, other, channel) {
  const origin = key => `${before?._id}:${key}`
  const partner = q => (channel === 'app' ? other.questions.find(o => o.origin === origin(q._key)) : other.questions.find(o => q.origin === `${other._id}:${o._key}`))
  const changed = []
  let questions = other?.questions || []
  if (!before || !other) return { questions, changed }
  for (const now of after.questions || []) {
    const was = before.questions?.find(q => q._key === now._key)
    const there = was && partner(now)
    if (!there) continue
    const next = { ...there }
    let touched = false
    for (const field of CARRIED) {
      const [old, fresh] = [text(was[field] || ''), text(now[field] || '')]
      if (old === fresh || normal(text(there[field] || '')) !== normal(old)) continue
      if (field === 'source') Object.assign(next, { source: now.source, checkedAt: now.checkedAt })
      else next[field] = fresh ? rewrite(there[field], fresh) : undefined
      touched = true
    }
    if (!touched) continue
    questions = questions.map(q => (q === there ? next : q))
    changed.push(other.questions.indexOf(there) + 1)
  }
  return { questions, changed }
}
