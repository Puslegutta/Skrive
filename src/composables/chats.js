/** The chat about each round is kept on the device. */
const LONGEST = 40
const key = id => `skrive-chat-${id}`

export function readChat(id) {
  try {
    return JSON.parse(localStorage.getItem(key(id))) || []
  } catch {
    return []
  }
}
export function keepChat(id, talk) {
  if (talk.length) localStorage.setItem(key(id), JSON.stringify(talk.slice(-LONGEST)))
  else localStorage.removeItem(key(id))
}

/** The conversation as it is sent: the last turns, with suggestions numbered as the questions stand now. */
export const toSend = (talk, keys) => talk.slice(-16).map(({ who, text, suggestions = [] }) => ({
  who,
  text,
  suggestions: suggestions.filter(s => !s.key || keys.includes(s.key)).map(({ key: k, ...s }) => ({ ...s, number: k ? keys.indexOf(k) + 1 : s.number })),
}))

/** An answer as a turn. A suggestion holds on to its question, also when the questions change places. One number past the last is a new question. */
export const fromAnswer = ({ message, suggestions = [] }, keys) => ({
  who: 'claude',
  text: message || '',
  suggestions: suggestions.filter(s => keys[s.number - 1] || (s.number === keys.length + 1 && keys.length < 10 && s.question)).map(s => ({ ...s, key: keys[s.number - 1] || null, state: 'open' })),
})
