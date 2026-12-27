// A round as plain text, for pasting into a chat, and the instructions for a check by an AI.
import { CHANNELS, roundName } from '../config/channels.js'
import { LIMITS } from './index.js'
import { linkWord, plain } from './text.js'

function explained(blocks) {
  if (!Array.isArray(blocks)) return []
  return blocks.flatMap(b => (b.markDefs || []).filter(d => d._type === 'wordTooltip' && d.text).map(d => {
    const word = b.children.filter(c => c.marks?.includes(d._key)).map(c => c.text).join('')
    return `«${word}» = ${d.text}`
  }))
}

export function roundText(round, channel) {
  const lines = [roundName(channel, round)]
  if (round.cardPitch) lines.push(`Kortpitch: ${round.cardPitch}`)
  if (round.note) lines.push(`Notat: ${round.note}`)
  ;(round.questions || []).forEach((q, i) => {
    lines.push('', `${i + 1}. ${plain(q.question)}`, `   Svar: ${plain(q.answer)}`)
    const add = (label, value) => value && lines.push(`   ${label}: ${value}`)
    if (channel === 'app') add('Gale svar', (q.options || []).filter(Boolean).join(', '))
    add('Tilleggstekst', plain(q.extraInfo))
    add('Kilde', q.source)
    if (channel === 'app') add('Bilde', q.extraImage ? 'ja' : q.shouldHaveImage && `mangler${q.imageNote ? ` (${q.imageNote})` : ''}`)
    add('Ordforklaringer', [q.question, q.answer, q.extraInfo].flatMap(explained).join('; '))
    add('Overgangsord', [['inn', 'transitionIn'], ['ut', 'transitionOut']].map(([name, type]) => linkWord(q, type) && `${name}: ${linkWord(q, type)}`).filter(Boolean).join(', '))
  })
  return lines.join('\n')
}

const PLACE = {
  app: `Runden er til appen. Spilleren ser ett spørsmål om gangen og får svaret før neste spørsmål. Neste spørsmål kan derfor bruke forrige svar. Ordet som kobler inn, er markert i spørsmålet før spilleren svarer. Det må ikke røpe svaret eller peke mot ett av alternativene. Eksempel: «Nash» markert i et spørsmål der svaret er «Nashville».
De gale svarene skal være av samme type og omtrent like lange som det riktige, og ingen av dem må kunne forsvares som riktig.`,
  book: `Runden er til boka. Leseren ser alle ti spørsmålene samtidig, uten alternativer. Ingen spørsmål må inneholde svaret på et annet, heller ikke en tydelig del av det. Koblingen skal først bli synlig når svarene er kjent.
Boka kan ikke rettes. Alt som kan endre seg, må ha årstall i spørsmålet eller byttes ut.`,
}

export function reviewPrompt(round, channel) {
  return `Du er faktasjekker og redaktør for Iddiotquiz. Gå gjennom ${CHANNELS[channel].name.toLowerCase()}n under.

Ti spørsmål henger sammen i en kjede. Koblingen kan være samme ord, del av et ord, lyd eller rim, eller en dobbeltbetydning. Den skal være usynlig før svaret og opplagt etterpå.

${PLACE[channel]}

Slik jobber du:
1. Svar på hvert spørsmål selv før du leser fasiten. Slå opp, og oppgi en lenke du faktisk har åpnet. Skriv «ikke bekreftet» når du ikke finner noe. Ikke gjett.
2. Prøv å forsvare et annet svar. Finnes det, må spørsmålet skrives om.
3. Se etter spørsmål over ${LIMITS.long} ord. Sikt mot ${LIMITS.aim}. Kutt «kjent for», «ofte», ros og innskudd som ikke hjelper noen å svare.
4. Skriv vanlig, muntlig norsk. Ikke bytt ut ordspill, humor eller egne formuleringer som virker. Foreslå ingenting når spørsmålet er godt nok.

Svar med bare det som bør endres: spørsmålsnummer, hva som er galt, og ny tekst som kan limes rett inn. Avslutt med hvilke fakta du ikke fikk bekreftet.

${roundText(round, channel)}
`
}
