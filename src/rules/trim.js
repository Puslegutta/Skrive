// Changes a script can suggest by itself: take out what does not help anyone answer, and keep it as extra text.
import { linkPlace } from './links.js'
import { plain, wordCount } from './text.js'

const PAST = 'var|ble|fikk|hadde|vant|skrev|skjøt|sang|spilte|malte|regisserte|grunnla|oppfant|oppdaget|laget|ledet|komponerte|sto|satt|kom|gikk|døde|levde|tok|ga|slo|bygde|tegnet|kombinerte|besto|startet|debuterte|giftet|flyttet|erobret|styrte|bodde|solgte|produserte'
const VERB = new RegExp(`^(?:${PAST}|(?!etter|under|over|eller|heller|her|der|hver|før|mer|flere)[a-zæøå]+(?:er|år|ør)|har|er|sier|gir|tar|ser|ligger|består)$`, 'i')
const BEFORE_VERB = /^(også|ofte|egentlig|opprinnelig|aldri|nå|senere|fortsatt|tidligere|faktisk)$/i
const MADE = 'dannet|grunnlagt|utgitt|skrevet|regissert|produsert|bygget|tegnet|malt|skapt|komponert|utviklet|stiftet|lansert|åpnet|innspilt'
const PRAISE = 'berømte?|ikoniske?|legendariske?|anerkjente?|innflytelsesrike?|banebrytende|bemerkelsesverdige?|fascinerende|verdenskjente?|velkjente?|kjente?|populære?'
const PEOPLE = 'personen|mannen|kvinnen|skuespilleren|forfatteren|artisten|regissøren|kunstneren|maleren|sangeren|komponisten|politikeren|kongen|dronningen|forskeren|filosofen'

const clean = text => text.replace(/\s+/g, ' ').replace(/\s+([?,.])/g, '$1').trim()
const capital = text => text[0].toLocaleUpperCase('no') + text.slice(1)

/** The clause as a sentence about the answer, or null when it would not be good Norwegian. */
export function asSentence(clause, answer) {
  const who = clean(answer.replace(/\([^)]*\)/g, ''))
  if (!who || wordCount(who) > 5 || /^\d/.test(who)) return null
  const made = new RegExp(`^(?:${MADE})\\s`, 'i').test(clause)
  let says = null
  if (made) says = `ble ${clause}`
  else if (/^født\s/i.test(clause)) says = `ble ${clause}`
  else if (/^(best |mest |også )?kjent (for|som)\s/i.test(clause)) says = `er ${clause}`
  else if (/^som\s/i.test(clause)) {
    const [first, second, ...rest] = clause.slice(4).trim().split(' ')
    if (second && BEFORE_VERB.test(first) && VERB.test(second)) says = [second, first.toLowerCase(), ...rest].join(' ')
    else if (VERB.test(first) && second) says = [first, second, ...rest].join(' ')
  }
  return says && `${capital(who)} ${says.replace(/[.?!]+$/, '')}.`
}

/** The part between commas that only tells something about the answer: { rest, clause }. */
function aside(text) {
  const body = text.replace(/\?\s*$/, '')
  if (body === text || body.includes('?')) return null
  const at = body.indexOf(', ')
  if (at < 0 || !/^(hvilke[nt]?|hva heter|hvem)\b/i.test(body)) return null
  const head = body.slice(0, at)
  const tail = body.slice(at + 2)
  // «… av Coen-brødrene, som også laget …» is about the brothers and not about the answer, and so is a title in quotes
  if (/\b(av|med|til|om|sin|sitt|sine) (\p{Lu}\S*)( \p{Lu}\S*)*$/u.test(head) || /[»"”]$/.test(head) || /\bbestående\b/i.test(tail)) return null
  const inner = tail.lastIndexOf(', ')
  if (inner > 0) {
    const after = tail.slice(inner + 2)
    return VERB.test(after.split(' ')[0]) ? { rest: `${head} ${after}?`, clause: tail.slice(0, inner) } : null
  }
  if (!/^som\s/i.test(tail) && !new RegExp(`^(?:${MADE}|født|kjent)\\s`, 'i').test(tail)) return null
  return /^hva heter|^hvem (er|var)\b/i.test(head) ? { rest: `${head}?`, clause: tail } : null
}

/** «Hvilken berømt norsk maler» without the praise. Only right after the question word, where nothing else leans on it. */
const withoutPraise = text => clean(text.replace(new RegExp(`(?<![\\p{L}])(hvilke[nt]? )(?:${PRAISE}) (?!for\\b|som\\b|og\\b|av\\b)`, 'iu'), '$1'))

/** The link in must still stand in the question afterwards. */
function keepsLink(question, next) {
  const inn = linkPlace(question, 'transitionIn')
  return inn?.field !== 'question' || next.toLowerCase().includes(inn.word.toLowerCase())
}

/** [{ key, label, reason, question?, extraInfo? }], ready to be shown as suggestions. */
export function quickFixes(question) {
  const text = clean(plain(question?.question))
  const answer = plain(question?.answer)
  const info = plain(question?.extraInfo)
  const fixes = []
  const add = (key, label, reason, change) => {
    if (change.question === text || wordCount(change.question) < 4 || !keepsLink(question, change.question)) return
    fixes.push({ key, label, reason, ...change })
  }
  if (!text) return fixes

  const found = aside(text)
  if (found) {
    const shorter = withoutPraise(clean(found.rest))
    const sentence = asSentence(found.clause, answer)
    if (sentence && !info.toLowerCase().includes(found.clause.toLowerCase())) add('move', 'Flytt til Visste du', 'Kortere spørsmål, og innskuddet blir noe å få vite etterpå.', { question: shorter, extraInfo: clean(`${info} ${sentence}`) })
    else add('cut', 'Stryk innskuddet', 'Kortere uten innskuddet.', { question: shorter })
  }

  add('praise', 'Stryk rosen', 'Rosen hjelper ingen å svare.', { question: withoutPraise(text) })

  const direct = text.replace(new RegExp(`^Hva heter (?:${PEOPLE}) som (?=(\\S+))`, 'i'), (all, next) => (VERB.test(next) ? 'Hvem ' : all)).replace(/^Hva er navnet på /i, 'Hva heter ')
  add('direct', 'Rett på', 'Begynner med det du spør etter.', { question: direct })
  return fixes
}
