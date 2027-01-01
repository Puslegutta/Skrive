import { spotFor } from '../rules/chain.js'

/** The chat about each round is kept on the device: what is said, what is half written, and which questions it is about. */
const LONGEST = 40
export const MOST = 10 // questions in a round
const key = id => `skrive-chat-${id}`

/** `picked` is the questions Claude may change, where none means all. `links` is how the links were before the help began. */
export const newChat = () => ({ talk: [], text: '', picked: [], byHand: false, links: null })

export function readChat(id) {
  try {
    const kept = JSON.parse(localStorage.getItem(key(id)))
    return { ...newChat(), ...(Array.isArray(kept) ? { talk: kept } : kept) }
  } catch {
    return newChat()
  }
}
export function keepChat(id, chat) {
  if (!chat?.talk.length && !chat?.text && !chat?.links) return localStorage.removeItem(key(id))
  try {
    localStorage.setItem(key(id), JSON.stringify({ ...chat, talk: chat.talk.slice(-LONGEST) }))
  } catch (e) {
    console.warn('Samtalen ble ikke tatt vare på:', e)
  }
}

const everySuggestion = talk => talk.flatMap(turn => turn.suggestions || [])
/** The suggestions nobody has taken a stand on. */
export const waitingIn = talk => everySuggestion(talk).filter(s => s.state === 'open')
/** Which question each new one was written to follow. */
export const plansIn = suggestions => Object.fromEntries(suggestions.filter(s => s.isNew && s.after).map(s => [s.key, s.after]))
export const allPlans = talk => plansIn(everySuggestion(talk))

/** Everything that was suggested is used and saved, or turned down, and nothing is said since. Then the chat has done its job. */
export const isFinished = ({ talk, text }) => !text && !!talk.at(-1)?.suggestions?.length && everySuggestion(talk).every(s => s.state !== 'open' && !s.helpId)

/** A suggestion that was put in, but is taken out again without being saved, waits for an answer once more. `ids` is the help that still stands. */
export function reopen(talk, ids) {
  for (const s of everySuggestion(talk)) {
    if (s.state !== 'used' || !s.helpId || ids.includes(s.helpId)) continue
    s.state = 'open'
    delete s.helpId
  }
}
/** The help is saved, so it can no longer be undone from the chat. */
export function settle(talk, ids) {
  for (const s of everySuggestion(talk)) if (ids.includes(s.helpId)) delete s.helpId
}

/** Gives the number of the question a suggestion is about, or the number a new one would get. */
export function numbering(talk, keys) {
  const fresh = [...new Map(waitingIn(talk).filter(s => s.isNew && !keys.includes(s.key)).map(s => [s.key, s])).values()].sort((a, b) => a.number - b.number)
  return s => {
    if (s.key && keys.includes(s.key)) return keys.indexOf(s.key) + 1
    const at = fresh.findIndex(f => f.key === s.key)
    return at < 0 ? s.number : spotFor(keys, s) + at + 1
  }
}

/** The conversation as it is sent: the last turns, with suggestions numbered as the questions stand now. */
export function toSend(talk, keys) {
  const numberOf = numbering(talk, keys)
  return talk.slice(-16).map(({ who, text, suggestions = [] }) => ({
    who,
    text,
    suggestions: suggestions.filter(s => keys.includes(s.key) || !s.key || (s.isNew && s.state !== 'used')).map(s => {
      const { key: k, isNew, after, then, before, edit, helpId, ...rest } = s
      return { ...rest, number: numberOf(s) }
    }),
  }))
}

const randomKey = () => Math.random().toString(36).slice(2, 10)

/**
 * An answer as a turn. A suggestion holds on to its question, also when the questions change places. Numbers past the last are new questions.
 * Only the questions in `scope` can be changed, whatever the answer says. `texts` is the questions as they were when it was asked.
 */
export function fromAnswer({ message, suggestions = [] }, keys, { scope = null, texts = [], newKeys = {} } = {}) {
  const may = suggestions.filter(s => !scope || scope.includes(s.number))
  const fresh = {}
  for (let n = keys.length + 1; n <= MOST && may.some(s => s.number === n && s.question); n++) fresh[n] = newKeys[n] || randomKey()
  const keyAt = n => keys[n - 1] || fresh[n]
  return {
    who: 'claude',
    text: message || '',
    at: 0,
    suggestions: may.filter(s => keys[s.number - 1] || (fresh[s.number] && s.question)).map(s => ({
      ...s,
      key: keyAt(s.number),
      state: 'open',
      ...(keys[s.number - 1]
        ? texts[s.number - 1] && { before: texts[s.number - 1] }
        : { isNew: true, after: keyAt(s.number - 1), then: Object.keys(fresh).filter(n => n > s.number).map(n => fresh[n]) }),
    })),
  }
}

/** Puts the turn last, and takes along what still waits, so there is only one pile to go through. A newer suggestion replaces an older one. */
export function addTurn(talk, turn, keys) {
  const fresh = [...turn.suggestions]
  const waiting = []
  for (const old of talk) {
    if (!old.suggestions?.length) continue
    for (const s of old.suggestions) if (s.state === 'open' && fresh.some(f => f.key === s.key)) s.state = 'replaced'
    waiting.push(...old.suggestions.filter(s => s.state === 'open'))
    old.suggestions = old.suggestions.filter(s => s.state !== 'open')
  }
  turn.suggestions = [...fresh, ...waiting]
  talk.push(turn)
  const numberOf = numbering(talk, keys)
  turn.suggestions.sort((a, b) => numberOf(a) - numberOf(b))
  turn.at = Math.max(0, turn.suggestions.indexOf(turn.suggestions.find(s => fresh.includes(s))))
}

/** Picked questions are kept by key, and a place that is still empty by its number. */
export const tokenFor = (number, keys) => keys[number - 1] || `+${number}`
export const numbersOf = (picked, keys) => [...new Set(picked.map(p => (p.startsWith('+') ? Number(p.slice(1)) : keys.indexOf(p) + 1)))].filter(Boolean).sort((a, b) => a - b)

/** «4, 7 og 9», or «4 til 10» when they stand in a row. */
export function inWords(numbers) {
  const row = numbers.length > 2 && numbers.at(-1) - numbers[0] === numbers.length - 1
  if (row) return `${numbers[0]} til ${numbers.at(-1)}`
  return numbers.length > 1 ? `${numbers.slice(0, -1).join(', ')} og ${numbers.at(-1)}` : `${numbers[0] ?? ''}`
}
