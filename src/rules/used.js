// Looks up whether something is used before, in every round in the app and the book.
import { COMMON, linkWord, normal, plain, words } from './text.js'

const WEIGHT = { answer: 6, question: 3, info: 2, options: 1 }

/** How well a word fits: as a word of its own, at the start of one, or inside one. */
const fit = (wanted, text) => {
  if (text.some(w => w === wanted)) return 1
  if (wanted.length >= 3 && text.some(w => w.startsWith(wanted))) return 0.8
  if (wanted.length >= 4 && text.some(w => w.includes(wanted) || (w.length >= 5 && wanted.startsWith(w)))) return 0.6
  return 0
}

/** Everything that is asked, ready to be searched. `rounds` is [{ round, channel, where }]. */
export const makeLookup = rounds => rounds.flatMap(({ round, channel, where }) => (round.questions || []).map((question, i) => {
  const texts = { answer: plain(question.answer), question: plain(question.question), info: plain(question.extraInfo), options: (question.options || []).filter(Boolean).join(' ') }
  return {
    id: round._id, key: question._key, channel, roundNumber: round.roundNumber, where: `${where}, spørsmål ${i + 1}`, ...texts,
    out: linkWord(question, 'transitionOut') || '',
    words: Object.fromEntries(Object.entries(texts).map(([field, text]) => [field, words(text)])),
  }
})).filter(e => e.question || e.answer)

/**
 * Where a text is used, the closest first. Short searches need every word, longer ones most of them.
 * With `needAll` off the text can be a whole sentence: any word will do, and the rare ones count the most.
 */
export function findUsed(lookup, text, { needAll = true } = {}) {
  const all = words(text)
  const telling = all.filter(w => !COMMON.has(w) && (w.length > (needAll ? 1 : 2) || all.length === 1))
  const wanted = [...new Set(telling.length ? telling : all)]
  if (!wanted.length) return []
  const need = needAll ? (wanted.length < 3 ? wanted.length : Math.ceil(wanted.length * 0.6)) : 1
  const same = normal(text)
  const rarity = word => (needAll ? 1 : Math.log(lookup.length / (1 + lookup.filter(e => Object.keys(WEIGHT).some(f => e.words[f].includes(word))).length)))
  const worth = new Map(wanted.map(word => [word, rarity(word)]))
  return lookup.map(entry => {
    let score = 0
    let hits = 0
    let hit = 'options'
    for (const word of wanted) {
      const best = Object.keys(WEIGHT).map(field => [fit(word, entry.words[field]) * WEIGHT[field], field]).sort((a, b) => b[0] - a[0])[0]
      if (!best[0]) continue
      hits++
      score += best[0] * worth.get(word)
      if (WEIGHT[best[1]] > WEIGHT[hit]) hit = best[1]
    }
    const answer = normal(entry.answer) === same
    return { ...entry, hit: answer ? 'same' : hit, hits, score: score + (answer ? 20 : 0) }
  }).filter(e => e.hits >= need).sort((a, b) => b.score - a.score)
}

/** Every answer and the rounds it is in, short enough for Claude to read: «Oslo (4, 31)». */
export function usedAnswers(lookup, exceptId) {
  const found = new Map()
  for (const { id, answer, roundNumber, channel } of lookup) {
    if (!answer || id === exceptId) continue
    const key = normal(answer)
    const entry = found.get(key) || found.set(key, { answer, places: new Set() }).get(key)
    entry.places.add(`${channel === 'book' ? 'bok ' : ''}${roundNumber || 'utkast'}`)
  }
  return [...found.values()].map(({ answer, places }) => `${answer} (${[...places].join(', ')})`)
}
