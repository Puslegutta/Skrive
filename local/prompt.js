// What Claude gets to read: the rulebook, the round, and what the writer has chosen before.
import { ASKS } from '../src/config/asks.js'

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

export const systemPrompt = (guide, rules) => `${guide.trim()}

# Regelboka

${rules.trim()}`

const line = (label, value) => (value?.length ? `   ${label}: ${Array.isArray(value) ? value.join(' | ') : value}\n` : '')
const asText = (q, number, book) => `${number}. ${q.question || '(tomt)'}\n${line('Svar', q.answer)}${book ? '' : line('Gale svar', q.options)}${line('Visste du', q.extraInfo)}${line('Ord inn', q.transitionIn)}${line('Ord ut', q.transitionOut)}${line('Merknader fra Skrive', q.notes)}`

/** The request as Claude reads it. Everything from the page is material, and only the task tells what to do. */
export function taskPrompt({ channel, questions, number, ask, wish, earlier = [], taste = {}, tone = [] }) {
  const book = channel === 'book'
  const known = ASKS.find(a => a.key === ask)
  const parts = [`Runden er til ${book ? 'boka. Leseren ser hele siden samtidig og har ingen svaralternativer, så ikke foreslå options' : 'appen'}.`]
  if (tone.length) parts.push(`Slik høres spørsmål ut som er ferdige og godkjent:\n${tone.map(t => `- ${t}`).join('\n')}`)
  if (taste.used?.length) parts.push(`Slik endte det sist noe ble foreslått og brukt. Legg merke til hva som ble skrevet om:\n${taste.used.map(t => `- Før: ${t.before}\n  Foreslått: ${t.suggested || '(ikke endret)'}\n  Ble: ${t.became}`).join('\n')}`)
  if (taste.kept?.length) parts.push(`Disse forslagene ble avvist:\n${taste.kept.map(t => `- ${t.before} → ${t.suggested}`).join('\n')}`)
  parts.push(`Runden:\n\n${questions.map((q, i) => asText(q, i + 1, book)).join('\n')}`)
  if (earlier.length) parts.push(`Disse forslagene til spørsmål ${number} er vist allerede. Lag noe annet, eller bygg videre på dem hvis oppgaven ber om det:\n${earlier.map(e => `- ${e.question || ''}${e.extraInfo ? ` (Visste du: ${e.extraInfo})` : ''}${e.options ? ` (Gale svar: ${e.options.join(' | ')})` : ''}`).join('\n')}`)
  const task = [known?.task, wish && `Ønsket fra den som skriver: ${wish}`].filter(Boolean).join('\n')
  parts.push(number
    ? `Oppgaven gjelder bare spørsmål ${number}.\n${task}\n\nGi to eller tre forslag som er tydelig forskjellige, det beste først. Ta bare med feltene som endres. Er det godt nok som det er, gi ingen forslag og si det i message.`
    : `Gå gjennom hele runden. ${task || 'Finn det som bør bli bedre: for lange spørsmål, fyll, svake koblinger, dårlige gale svar og fakta som hører hjemme i Visste du.'}\n\nGi høyst ett forslag per spørsmål, og bare der det faktisk blir bedre. La resten være. Ta bare med feltene som endres.`)
  return parts.join('\n\n')
}
