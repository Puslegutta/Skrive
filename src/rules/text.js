// Plain-text helpers shared by the rules, the views and the scripts in PusleguttaCMS.

export function plain(value) {
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return ''
  return value.map(b => (b.children || []).map(c => c.text || '').join('')).join(' ').trim()
}

/** The words marked with one kind of link, wherever the mark is split. */
export function marked(blocks, type) {
  if (!Array.isArray(blocks)) return null
  for (const block of blocks) {
    const keys = (block.markDefs || []).filter(m => m._type === type).map(m => m._key)
    const text = (block.children || []).filter(c => c.marks?.some(m => keys.includes(m))).map(c => c.text).join('')
    if (text) return text
  }
  return null
}

export function linkWord(question, type) {
  if (!question) return null
  return marked(question.question, type) || marked(question.answer, type) || marked(question.extraInfo, type) || question[type] || null
}

export const normal = text => text.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const words = text => normal(text).split(' ').filter(Boolean)
export const wordCount = text => text.trim().split(/\s+/).filter(Boolean).length

export const COMMON = new Set(('alle andre blant bare ble blir bli den denne deres dette disse eller enn etter fikk flere for fordi ' +
  'fra først første før gjennom hadde han hans har hele heter hun hvem hver hvilke hvilken hvilket hvor hvordan ikke ' +
  'inn inne kalles kan kom litt mange med mellom mens mer mest mot navn navnet når over samme seg selv siden sin sitt ' +
  'ham henne hennes noe noen norge norges norsk norske også opp skal som store under uten var ved ville være verden verdens ' +
  'the and with').split(' '))
/** The words in an answer that would give it away if a reader met them elsewhere on the page. */
export function tellingWords(answer) {
  const main = answer.replace(/\([^)]*\)/g, ' ')
  return [...new Set(words(main).filter(w => (w.length >= 4 || /^\d{2,}$/.test(w)) && !COMMON.has(w)))]
}

/** Moves the link marks and explanations from the old text to the new, where the marked words still stand. */
export function rewrite(oldBlocks, text) {
  const old = Array.isArray(oldBlocks) ? oldBlocks[0] : null
  const marks = (old?.markDefs || []).map(def => {
    const word = (old.children || []).filter(c => c.marks?.includes(def._key)).map(c => c.text).join('')
    const start = word ? place(text, word) : -1
    return start < 0 ? null : { def, start, end: start + word.length }
  }).filter(Boolean)
  const cuts = [...new Set([0, text.length, ...marks.flatMap(m => [m.start, m.end])])].sort((a, b) => a - b)
  const children = cuts.slice(0, -1).map((from, i) => ({
    _type: 'span',
    _key: `s${i}`,
    text: text.slice(from, cuts[i + 1]),
    marks: marks.filter(m => m.start <= from && m.end >= cuts[i + 1]).map(m => m.def._key),
  }))
  return [{
    _type: 'block', _key: old?._key || 'b0', style: 'normal',
    markDefs: marks.map(m => m.def),
    children: children.length ? children : [{ _type: 'span', _key: 's0', text: '', marks: [] }],
  }]
}

/** Where a word stands in a text, whole words first. Below 0 when it does not. */
export function place(text, word) {
  const hay = text.toLowerCase()
  const needle = word.toLowerCase()
  const whole = new RegExp(`(?<![\\p{L}\\p{N}])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').exec(hay)
  return whole ? whole.index : hay.indexOf(needle)
}

/** A block with the first place each link word stands marked. */
export function blocksFrom(text, links = {}) {
  const defs = Object.entries(links).filter(([, word]) => word).map(([type, word]) => ({ _key: type, _type: type, dummy: type === 'transitionIn' ? 'in' : 'out', word }))
  const marks = defs.map(({ word, ...def }) => ({ def, start: place(text, word), length: word.length })).filter(m => m.start >= 0)
  const source = marks.map(m => ({ markDefs: [m.def], children: [{ text: text.slice(m.start, m.start + m.length), marks: [m.def._key] }] }))
  return rewrite([{ markDefs: source.flatMap(s => s.markDefs), children: source.flatMap(s => s.children) }], text)
}
