// What Claude gets to read: the rulebook, the round, and what the writer has chosen before.
import { ASKS, PLACES } from '../src/config/asks.js'

const TEXT = { type: 'string' }
export const SCHEMA = {
  type: 'object',
  required: ['suggestions'],
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        required: ['number', 'reason'],
        properties: {
          number: { type: 'integer', description: 'Nummeret på spørsmålet' },
          question: TEXT,
          answer: TEXT,
          options: { type: 'array', items: TEXT, description: 'Tre gale svar' },
          extraInfo: { type: 'string', description: 'Visste du-teksten. Tom tekst tar den bort' },
          transitionIn: { type: 'string', description: 'Ordet i spørsmålet som henger sammen med forrige svar, skrevet nøyaktig som i teksten' },
          transitionOut: { type: 'string', description: 'Ordet i svaret som fører til neste spørsmål, skrevet nøyaktig som i teksten' },
          reason: { type: 'string', description: 'Hvorfor, i én kort setning uten ros' },
          verify: { type: 'string', description: 'Fakta som er nye eller usikre og må slås opp. Utelates når alt sto der fra før' },
        },
      },
    },
    message: { type: 'string', description: 'Bare når det ikke er noe å foreslå, eller når noe må sies: én kort setning' },
  },
}

/** In a chat the message comes first, so it can be read while the suggestions are written. */
export const CHAT = {
  type: 'object',
  required: ['message', 'suggestions'],
  properties: {
    message: { type: 'string', description: 'Svaret i samtalen. Ren tekst uten markdown, med blank linje mellom avsnitt' },
    suggestions: { ...SCHEMA.properties.suggestions, description: 'Ferdige tekster som kan settes rett inn. Tom når samtalen ikke trenger det' },
  },
}

export const systemPrompt = (guide, rules) => `${guide.trim()}

# Regelboka

${rules.trim()}`

const line = (label, value) => (value?.length ? `   ${label}: ${Array.isArray(value) ? value.join(' | ') : value}\n` : '')
const asText = (q, number, book) => `${number}. ${q.question || '(tomt)'}\n${line('Svar', q.answer)}${book ? '' : line('Gale svar', q.options)}${line('Visste du', q.extraInfo)}${line('Ord inn', q.transitionIn)}${line('Ord ut', q.transitionOut)}${line('Merknader fra Skrive', q.notes)}`

/** What the writer likes: finished questions, and what became of earlier suggestions. */
function likings({ taste = {}, tone = [] }) {
  const parts = []
  if (tone.length) parts.push(`Slik høres spørsmål ut som er ferdige og godkjent:\n${tone.map(t => `- ${t}`).join('\n')}`)
  if (taste.used?.length) parts.push(`Slik endte det sist noe ble foreslått og brukt. Legg merke til hva som ble skrevet om:\n${taste.used.map(t => `- Før: ${t.before}\n  Foreslått: ${t.suggested || '(ikke endret)'}\n  Ble: ${t.became}`).join('\n')}`)
  if (taste.kept?.length) parts.push(`Disse forslagene ble avvist:\n${taste.kept.map(t => `- ${t.before} → ${t.suggested}`).join('\n')}`)
  return parts
}
/** Where the round is going, and what it looks like in the other place. */
const place = (channel, other) => [PLACES[channel === 'book' ? 'book' : 'app'].aim, ...(other?.length ? [`Den samme runden i ${channel === 'book' ? 'appen' : 'boka'}, til sammenligning:\n${other.map((q, i) => `${i + 1}. ${q.question} → ${q.answer}`).join('\n')}`] : [])]
/** What is asked in all the other rounds. */
function usedBefore({ used = [], hits = [] }) {
  const parts = []
  if (used.length) parts.push(`Svar som er brukt i andre runder, med rundenummer. Foreslå noe annet enn disse. Må du bruke et av dem, si hvilken runde det står i:\n${used.join('; ')}`)
  if (hits.length) parts.push(`Treff i databasen på det det gjelder nå:\n${hits.map(h => `- ${h.where}: ${h.question} → ${h.answer}`).join('\n')}`)
  return parts
}
const theRound = (questions, book) => `Runden${questions.length ? '' : ' er tom'}:\n\n${questions.map((q, i) => asText(q, i + 1, book)).join('\n')}`

const STATE = { used: 'brukt', kept: 'avvist', replaced: 'erstattet av et nyere' }
const said = ({ who, text, suggestions = [] }) => `${who === 'claude' ? 'Du' : 'Nicolay'}: ${text}${suggestions.map(s => `\n  [Forslag til spørsmål ${s.number}, ${STATE[s.state] || 'ikke bestemt'}: ${['question', 'answer', 'extraInfo'].map(f => s[f]).filter(Boolean).join(' / ') || (s.options || []).join(' | ') || 'kobling'}]`).join('')}`

/** Which questions can be changed, and what that asks of the links to the ones that cannot. */
function limits(questions, scope, book) {
  const free = n => !scope?.length || scope.includes(n)
  const parts = []
  if (scope?.length) parts.push(`Bare disse kan endres: ${scope.join(', ')}. Alle andre er låst og blir stående ord for ord, så gi aldri forslag til dem. Må et låst spørsmål endres for at det skal bli bra, sier du det i message.`)
  const edges = questions.slice(1).flatMap((to, i) => {
    const [n, next] = [i + 1, i + 2]
    if (free(n) === free(next)) return []
    return free(n)
      ? [`- Fra ${n} til ${next}: spørsmål ${next} er låst. Svaret på ${n} må fortsatt føre til ${to.transitionIn ? `«${to.transitionIn}» i spørsmål ${next}` : `spørsmål ${next}`}.`]
      : [`- Fra ${n} til ${next}: spørsmål ${n} er låst. Spørsmål ${next} må fortsatt bygge på ${questions[i].transitionOut ? `«${questions[i].transitionOut}» fra ${n}` : `svar ${n}`}.`]
  })
  parts.push(`Kjeden må holde:
${edges.map(e => `${e}\n`).join('')}- Behold koblingene når du kan. Nicolay tar stilling til forslagene ett for ett.
- Må en kobling byttes, gir du forslag til begge spørsmålene den går mellom, og de skal passe sammen. Oppgi transitionOut og transitionIn. Er det ene låst, kan ikke koblingen byttes.
- Gå gjennom hele kjeden fra 1 og utover til slutt, og se at hver overgang holder med forslagene dine.`)
  const next = questions.length + 1
  const empty = Array.from({ length: Math.max(0, 11 - next) }, (_, i) => next + i).filter(free)
  if (empty[0] === next) parts.push(`Et helt nytt spørsmål får nummer ${next}${empty.length > 1 ? `, det neste ${next + 1} og så videre, til og med ${empty.at(-1)}` : ''}. Da må question, answer${book ? '' : ', options'} og transitionIn være med, og transitionOut når det kommer et spørsmål etter.`)
  return parts.join('\n\n')
}

/** How many suggestions to give. */
function amount(scope) {
  if (scope?.length === 1) return 'Høyst tre forslag, og de skal være tydelig forskjellige.'
  const each = 'høyst ett forslag per spørsmål, i rekkefølge, og bare der det faktisk blir bedre'
  return scope?.length ? `Gi ${each}. Ber Nicolay om noe nytt, gir du forslag til alle som kan endres.` : `Gjelder det flere spørsmål, gir du ${each}. Gjelder det bare ett, kan du gi opptil tre som er tydelig forskjellige.`
}

/** A conversation about the round. The round is always sent as it is now, so what is changed along the way is known. */
export function chatPrompt({ channel, questions, scope, review, talk, other, ...rest }) {
  const book = channel === 'book'
  return [
    ...place(channel, other),
    ...likings(rest),
    ...usedBefore(rest),
    `${theRound(questions, book)}\nSlik er runden akkurat nå, også når samtalen sier noe annet.`,
    `Samtalen så langt:\n\n${talk.map(said).join('\n\n')}`,
    limits(questions, scope, book),
    ...(review ? [PLACES[book ? 'book' : 'app'].review] : []),
    `Svar på det siste Nicolay skrev.${scope?.length === 1 ? ` Det gjelder spørsmål ${scope[0]}.` : ''}
- Se alltid på hele runden, også når bare noe av den kan endres.
- Skriv som i en samtale: kort, rett på sak, sjelden mer enn fire setninger.
- Si hva du faktisk mener, også når du er uenig. Er noe uklart, spør heller enn å gjette.
- Skal noe skrives om, legger du ferdig tekst i suggestions og gjentar den ikke i message. Ta bare med feltene som endres. ${amount(scope)}
- Spør Nicolay om noe er brukt før, svarer du ut fra listene over, med runde og spørsmål. Listene er hele databasen, så står det ikke der, er det ikke brukt.
- Vil Nicolay bare tenke høyt eller spør om noe, svarer du uten forslag.`,
  ].join('\n\n')
}

/** One task for one question. Everything from the page is material, and only the task tells what to do. */
export function taskPrompt({ channel, questions, number, ask, wish, earlier = [], other, ...rest }) {
  const book = channel === 'book'
  const known = ASKS.find(a => a.key === ask)
  const parts = [...place(channel, other), ...likings(rest), ...usedBefore(rest), theRound(questions, book)]
  if (earlier.length) parts.push(`Disse forslagene til spørsmål ${number} er vist allerede. Lag noe annet, eller bygg videre på dem hvis oppgaven ber om det:\n${earlier.map(e => `- ${e.question || ''}${e.extraInfo ? ` (Visste du: ${e.extraInfo})` : ''}${e.options ? ` (Gale svar: ${e.options.join(' | ')})` : ''}`).join('\n')}`)
  const task = [known?.task, wish && `Ønsket fra den som skriver: ${wish}`].filter(Boolean).join('\n')
  parts.push(`Oppgaven gjelder bare spørsmål ${number}.\n${task}\n\nGi to eller tre forslag som er tydelig forskjellige, det beste først. Ta bare med feltene som endres. Er det godt nok som det er, gi ingen forslag og si det i message.`)
  return parts.join('\n\n')
}
