// What makes a question good, as far as a script can tell. See docs/innhold/REGLER.md in PusleguttaCMS.
// Skrive shows the notes while you write; the scripts in PusleguttaCMS run the same checks on everything.
import { linkWord, normal, plain, tellingWords, wordCount, words } from './text.js'
import { bookText, isGap } from './links.js'
import { appRoundOf } from './pairs.js'

export const LIMITS = { aim: 12, long: 15, max: 20, answer: 8, info: 30, perRound: 10, likeApp: 3 }

/** Phrases that fill a question without helping anyone answer it, and that machines love. */
export const FILLER = [
  ['kjent for|kjent som|best kjent|mest kjent|spesielt kjent', '«kjent for»'],
  ['berømte?|ikoniske?|legendariske?|anerkjente?|innflytelsesrike?|banebrytende|bemerkelsesverdige?|fascinerende', 'ros'],
  ['ofte (assosiert|forbundet|omtalt|brukt)|regnes (ofte )?som|assosieres', 'forbehold'],
  ['spiller en (viktig|sentral|avgjørende) rolle|en viktig del av|et av de mest|en av de mest|et av verdens mest|en av verdens mest', 'floskel'],
]
const STALE = /\b(nyeste|sist(e)? (år|gang)|nåværende|i dag|for tiden|rekorden?|per 20\d\d|eldste|lengste|høyeste|største|raskeste|yngste)\b/i

const has = (text, word) => new RegExp(`(?<![\\p{L}\\p{N}])${word}`, 'iu').test(text)
const note = (level, code, text) => ({ level, code, text })

function flat(question) {
  return {
    key: question._key,
    q: plain(question.question),
    a: plain(question.answer),
    info: plain(question.extraInfo),
    options: (question.options || []).filter(Boolean),
    inn: linkWord(question, 'transitionIn'),
    out: linkWord(question, 'transitionOut'),
    source: question.source || '',
  }
}

/** The words of an answer that stand in another question's text. */
export function givenAway(answer, questionText) {
  const inText = words(questionText)
  return tellingWords(answer).filter(w => inText.some(t => t === w || (w.length >= 5 && t.startsWith(w))))
}

/** Part of a word in an answer that also stands in another question: Kjøttbuljong and Kill Buljo. */
export function sharedPart(answer, questionText) {
  const inText = words(questionText)
  for (const word of tellingWords(answer)) {
    for (let size = word.length; size >= 5; size--) {
      for (let at = 0; at + size <= word.length; at++) {
        const part = word.slice(at, at + size)
        if (inText.some(t => t.includes(part))) return part
      }
    }
  }
  return null
}

function checkText(x) {
  const notes = []
  const length = wordCount(x.q)
  if (!x.q) return [note('fix', 'empty', 'Spørsmålet er tomt.')]
  if (!x.a) notes.push(note('fix', 'no-answer', 'Svaret mangler.'))
  if (length > LIMITS.max) notes.push(note('fix', 'long', `${length} ord. Kutt til ${LIMITS.long} eller færre.`))
  else if (length > LIMITS.long) notes.push(note('look', 'long', `${length} ord. Sikt mot ${LIMITS.aim}.`))
  const own = givenAway(x.a, x.q)
  if (own.length && own.length === tellingWords(x.a).length) notes.push(note('fix', 'own-answer', `Svaret står i spørsmålet: «${own[0]}».`))
  else if (own.length) notes.push(note('look', 'own-answer', `«${own[0]}» står både i spørsmålet og i svaret.`))
  const filler = FILLER.filter(([pattern]) => has(x.q, `(?:${pattern})(?![\\p{L}])`))
  if (filler.length) notes.push(note('look', 'filler', `Fyll som kan strykes: ${filler.map(f => f[1]).join(', ')}.`))
  if (/—/.test(x.q + x.a + x.info)) notes.push(note('fix', 'dash', 'På norsk brukes «–», ikke «—».'))
  else if (/ – /.test(x.q)) notes.push(note('look', 'dash', 'Tankestrek i spørsmålet. Prøv punktum eller komma.'))
  if (/ikke (bare|kun)\b[^?]*\b(men|også)\b/i.test(`${x.q} ${x.info}`)) notes.push(note('look', 'not-just', '«Ikke bare …, men …» er et mønster maskiner elsker.'))
  if (/^(hva kjennetegner|beskriv|hva er spesielt|hvorfor er)/i.test(x.q)) notes.push(note('look', 'vague', 'Spør etter noe bestemt: en person, et sted, en ting.'))
  if (/["“”]/.test(x.q + x.a + x.info)) notes.push(note('look', 'quotes', 'Bruk « » som anførselstegn.'))
  if (wordCount(x.a.replace(/\([^)]*\)/g, '')) > LIMITS.answer) notes.push(note('look', 'long-answer', `Svaret bør være høyst ${LIMITS.answer} ord.`))
  if (wordCount(x.info) > LIMITS.info) notes.push(note('look', 'long-info', `«Visste du» er ${wordCount(x.info)} ord. Sikt mot ${LIMITS.info}.`))
  if (STALE.test(x.q) && !/\b(1[0-9]|20)\d\d\b/.test(x.q)) notes.push(note('look', 'stale', 'Svaret kan bli utdatert. Skriv årstall, eller spør om noe som står seg.'))
  if ((x.q.match(/\?/g) || []).length > 1) notes.push(note('look', 'two-asks', 'To spørsmål i ett.'))
  return notes
}

function checkOptions(x) {
  if (!x.options.length) return [note('look', 'no-options', 'Mangler gale svar.')]
  const notes = []
  const all = [x.a, ...x.options].map(normal)
  if (x.options.length !== 3) notes.push(note('look', 'options-count', `${x.options.length} gale svar, det skal være 3.`))
  if (new Set(all).size < all.length) notes.push(note('fix', 'options-same', 'To av svarene er like.'))
  const lengths = x.options.map(o => o.length)
  if (x.a.length > 18 && x.a.length > 1.5 * Math.max(...lengths)) notes.push(note('look', 'options-long', 'Det riktige svaret er mye lengre enn de gale.'))
  return notes
}

/** The word that leads in stands in the question, so it must not point at the answer or at one of the options. */
function checkIncoming(x, book) {
  if (!x.inn || normal(x.inn).length < 3 || !has(x.q, x.inn.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))) return []
  const link = normal(x.inn)
  // Three letters inside a longer word is chance, at the start of one it is a hint
  const points = text => ` ${normal(text)}`.includes(link.length > 3 ? link : ` ${link}`)
  const hit = [x.a, ...(book ? [] : x.options)].filter(points)
  // The same word in all the options tells nothing
  if (!hit.length || hit.length === x.options.length + 1) return []
  return [note('fix', 'link-tells', hit[0] === x.a ? `Koblingsordet «${x.inn}» røper svaret.` : `Koblingsordet «${x.inn}» peker mot «${hit[0]}».`)]
}

/**
 * Notes for a whole round: { questions: [[note]], round: [note] }.
 * `known` finds the same question elsewhere, see makeIndex.
 */
export function checkRound(round, { channel = 'app', known = null } = {}) {
  const book = channel === 'book'
  const list = (round.questions || []).map(flat)
  let likeApp = 0 // questions the book has straight from the app
  const questions = list.map((x, i) => {
    const notes = checkText(x)
    if (!book) notes.push(...checkOptions(x))
    if (!book || !isGap(round.questions[i - 1], round.questions[i])) notes.push(...checkIncoming(x, book))
    if (i > 0 && !x.inn && !list[i - 1].out) notes.push(note('fix', 'no-link', 'Ingen kobling fra forrige spørsmål.'))
    if (book) {
      // The whole page is visible, so any question can answer any other. A line hides the link word
      const seen = bookText(round.questions[i - 1], round.questions[i])
      list.forEach((other, j) => {
        if (j === i) return
        const told = givenAway(other.a, seen)
        if (told.length) return notes.push(note('fix', 'tells-other', `Røper svaret på spørsmål ${j + 1}: «${told[0]}».`))
        const part = sharedPart(other.a, seen)
        if (part) notes.push(note('look', 'tells-part', `«${part}» kan hjelpe med svaret på spørsmål ${j + 1}.`))
      })
      if (!x.source) notes.push(note('look', 'no-source', 'Mangler kilde.'))
    }
    const before = known?.(x, round._id) || []
    for (const same of before) {
      if (same.alike) notes.push(note(same.channel === channel ? 'fix' : 'look', 'repeat', `Finnes også i ${same.where}.`))
      else notes.push(note('look', 'same-answer', `Samme svar i ${same.where}: «${same.q}»`))
    }
    if (book && before.some(same => same.alike && same.channel === 'app')) likeApp++
    return notes
  })

  const all = []
  if (list.length !== LIMITS.perRound) all.push(note('look', 'count', `${list.length} av ${LIMITS.perRound} spørsmål.`))
  if (likeApp > LIMITS.likeApp) all.push(note('look', 'like-app', `${likeApp} spørsmål er som i appen. Høyst ${LIMITS.likeApp}, gi resten ny vinkel.`))
  const starts = {}
  for (const x of list) {
    const start = words(x.q).slice(0, 2).join(' ')
    starts[start] = (starts[start] || 0) + 1
  }
  for (const [start, n] of Object.entries(starts)) if (n >= 4) all.push(note('look', 'same-start', `${n} spørsmål begynner med «${start}».`))
  const claims = list.filter(x => /[.!] .+\?$/.test(x.q)).length
  if (claims >= 3) all.push(note('look', 'claim-first', `${claims} spørsmål har en påstand først. Varier.`))
  const links = {}
  for (const x of list) if (x.out) links[normal(x.out)] = (links[normal(x.out)] || 0) + 1
  for (const [word, n] of Object.entries(links)) if (n >= 3) all.push(note('look', 'same-link', `«${word}» er kobling ${n} ganger.`))
  return { questions, round: all }
}

/**
 * Finds questions that are asked more than once, in the app and in the book. `alike` is the same question,
 * otherwise only the answer is the same. The two editions of a round may share answers.
 */
export function makeIndex(rounds) {
  const byText = new Map()
  const byAnswer = new Map()
  const pairOf = new Map(rounds.map(({ round, channel }) => [round._id, (channel === 'book' && appRoundOf(round)) || round._id]))
  for (const { round, channel, where } of rounds) {
    (round.questions || []).forEach((question, i) => {
      const x = flat(question)
      if (!x.q) return
      const entry = { id: round._id, key: x.key, channel, q: x.q, where: `${where}, spørsmål ${i + 1}`, words: new Set(words(x.q).filter(w => w.length > 3)) }
      const put = (map, k) => map.has(k) ? map.get(k).push(entry) : map.set(k, [entry])
      put(byText, normal(x.q))
      if (x.a) put(byAnswer, normal(x.a))
    })
  }
  return (x, roundId) => {
    const mine = new Set(words(x.q).filter(w => w.length > 3))
    const alike = e => {
      const shared = [...mine].filter(w => e.words.has(w)).length
      return shared >= 3 && shared / Math.min(mine.size, e.words.size) >= 0.7
    }
    const other = e => !(e.id === roundId && e.key === x.key)
    const answers = byAnswer.get(normal(x.a)) || []
    const found = [...new Set([...(byText.get(normal(x.q)) || []), ...answers.filter(alike)])].filter(other)
    if (found.length) return found.slice(0, 2).map(e => ({ ...e, alike: true }))
    return answers.filter(e => other(e) && pairOf.get(e.id) !== (pairOf.get(roundId) || roundId)).slice(0, 2).map(e => ({ ...e, alike: false }))
  }
}

export const count = ({ questions, round }, level) => [...questions.flat(), ...round].filter(n => !level || n.level === level).length
