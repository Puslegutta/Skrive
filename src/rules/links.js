// The word that carries over from one answer to the next question: where it stands, moving it, and how the book shows it.
import { COMMON, place, plain, tellingWords } from './text.js'
import { sharedPart } from './index.js'

export const FIELDS = ['question', 'answer', 'extraInfo']
const HOME = { transitionIn: 'question', transitionOut: 'answer' }

/** The range of one kind of mark in a field, or null. */
function range(blocks, type) {
  let at = 0
  let start = -1
  let end = -1
  for (const [i, block] of (Array.isArray(blocks) ? blocks : []).entries()) {
    if (i) at++ // plain() joins blocks with a space
    const keys = (block.markDefs || []).filter(m => m._type === type).map(m => m._key)
    for (const span of block.children || []) {
      const text = span.text || ''
      if (text && span.marks?.some(m => keys.includes(m))) {
        if (start < 0) start = at
        end = at + text.length
      }
      at += text.length
    }
  }
  return start < 0 ? null : { start, end }
}

/** { field, start, end, word }, or only { word } when the word is written down but stands nowhere. */
export function linkPlace(question, type) {
  if (!question) return null
  for (const field of FIELDS) {
    const found = range(question[field], type)
    if (found) return { field, ...found, word: plain(question[field]).slice(found.start, found.end) }
  }
  const word = question[type]?.trim()
  if (!word) return null
  const text = plain(question[HOME[type]])
  const start = place(text, word)
  return start < 0 ? { word } : { field: HOME[type], start, end: start + word.length, word: text.slice(start, start + word.length) }
}

/** The blocks with a mark removed, and set again over a new range when one is given. */
function remark(blocks, type, at) {
  return blocks.map((block, i) => {
    const clean = without(block, type)
    if (i || !at) return clean
    const def = { _key: `${type}-${block._key || 'b0'}`, _type: type, dummy: type === 'transitionIn' ? 'in' : 'out' }
    const children = []
    let from = 0
    for (const span of clean.children || []) {
      const to = from + (span.text || '').length
      const cuts = [...new Set([from, Math.min(Math.max(at.start, from), to), Math.min(Math.max(at.end, from), to), to])]
      for (let c = 0; c < cuts.length - 1; c++) {
        const inside = cuts[c] >= at.start && cuts[c + 1] <= at.end
        children.push({ ...span, _key: `s${children.length}`, text: span.text.slice(cuts[c] - from, cuts[c + 1] - from), marks: [...(span.marks || []), ...(inside ? [def._key] : [])] })
      }
      from = to
    }
    return { ...clean, markDefs: [...(clean.markDefs || []), def], children }
  })
}

function without(block, type) {
  const gone = (block.markDefs || []).filter(m => m._type === type).map(m => m._key)
  if (!gone.length) return block
  return { ...block, markDefs: block.markDefs.filter(m => !gone.includes(m._key)), children: block.children.map(c => ({ ...c, marks: (c.marks || []).filter(m => !gone.includes(m)) })) }
}

/** The question with its link word moved to `at` ({ field, start, end }), or taken away when `at` is null. */
export function setLink(question, type, at) {
  const next = { ...question, [type]: undefined }
  for (const field of FIELDS) if (Array.isArray(next[field])) next[field] = remark(next[field], type, at?.field === field && at.end > at.start ? at : null)
  return next
}

const LETTERS = /[\p{L}\p{N}]+/gu
const pieces = text => [...text.matchAll(LETTERS)].map(m => ({ word: m[0], low: m[0].toLowerCase(), start: m.index }))

/** Links that are already there, waiting to be marked: the same word, or the same letters inside two words. Best first. */
export function findLinks(from, to, most = 4) {
  const target = plain(to?.question)
  const found = []
  for (const field of ['answer', 'extraInfo']) {
    const text = plain(from?.[field])
    for (const a of pieces(text)) {
      for (const b of pieces(target)) {
        const whole = a.low === b.low
        if (COMMON.has(a.low) || COMMON.has(b.low)) continue
        let best = null
        for (let size = Math.min(a.low.length, b.low.length); size >= (whole ? 3 : 4) && !best; size--) {
          for (let i = 0; i + size <= a.low.length && !best; i++) {
            const j = b.low.indexOf(a.low.slice(i, i + size))
            if (j >= 0) best = { size, i, j }
          }
        }
        if (!best) continue
        const { size, i, j } = best
        found.push({
          out: { field, start: a.start + i, end: a.start + i + size, word: text.slice(a.start + i, a.start + i + size) },
          inn: { field: 'question', start: b.start + j, end: b.start + j + size, word: target.slice(b.start + j, b.start + j + size) },
          // A hidden word is a better link than a repeated one, and the answer a better home than the extra text
          score: size + (whole ? 0 : 2) + (field === 'answer' ? 4 : 0),
        })
      }
    }
  }
  const seen = new Set()
  return found.sort((a, b) => b.score - a.score).filter(l => {
    const key = `${l.out.word}|${l.inn.word}`.toLowerCase()
    return !seen.has(key) && seen.add(key)
  }).slice(0, most)
}

/** In the book every question is visible at once, so a word that tells the answer before it must become a line to fill in. */
export function tellsPrevious(previous, question) {
  const inn = linkPlace(question, 'transitionIn')
  if (!previous || inn?.field !== 'question') return false
  const answer = plain(previous.answer)
  const word = inn.word.toLowerCase()
  return tellingWords(answer).some(w => w === word || word.split(/[^\p{L}\p{N}]+/u).includes(w)) || !!sharedPart(answer, inn.word)
}

/** Whether the book shows a line where the link word stands. The writer decides, otherwise the rule does. */
export function isGap(previous, question) {
  if (linkPlace(question, 'transitionIn')?.field !== 'question' || !previous) return false
  return question.gap ?? tellsPrevious(previous, question)
}

export const GAP = '_____'
/** The question as the reader of the book meets it. */
export function bookText(previous, question) {
  const text = plain(question.question)
  if (!isGap(previous, question)) return text
  const { start, end } = linkPlace(question, 'transitionIn')
  return text.slice(0, start) + GAP + text.slice(end)
}
