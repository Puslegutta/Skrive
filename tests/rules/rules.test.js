import { describe, expect, it } from 'vitest'
import { checkRound, givenAway, makeIndex, sharedPart } from '../../src/rules/index.js'
import { blocksFrom, linkWord, plain, rewrite } from '../../src/rules/text.js'

const ask = (q, a, extra = {}) => ({ _key: q.slice(0, 12), question: blocksFrom(q, { transitionIn: extra.inn }), answer: blocksFrom(a, { transitionOut: extra.out }), options: extra.options || ['Oslo', 'Bergen', 'Bodø'], source: 'https://snl.no', ...(extra.raw || {}) })
const codes = (round, channel, i = 0) => checkRound(round, { channel }).questions[i].map(n => n.code)

describe('rules for one question', () => {
  it('leaves a short, clear question alone', () => {
    expect(codes({ questions: [ask('Hva betyr «toro» på spansk?', 'Okse', { options: ['Hest', 'Esel', 'Geit'] })] }, 'app')).toEqual([])
  })
  it('asks for fewer words', () => {
    const q = 'Hvilken britisk komiker og skuespiller, kjent for sin rolle som Mr. Bean, ga stemme til hovedkarakteren Rocky i den engelske originalversjonen av filmen?'
    expect(codes({ questions: [ask(q, 'Mel Gibson')] }, 'app')).toEqual(expect.arrayContaining(['long', 'filler']))
  })
  it('sees an answer that stands in its own question', () => {
    expect(codes({ questions: [ask('Hva heter hovedstaden på Island, Reykjavik?', 'Reykjavik')] }, 'app')).toContain('own-answer')
  })
  it('only warns when a part of the answer stands in the question', () => {
    const notes = checkRound({ questions: [ask('Hvilken norsk kommune har en sjøorm i våpenet?', 'Seljord kommune')] }).questions[0]
    expect(notes.map(n => [n.level, n.code])).toEqual([['look', 'own-answer']])
  })
  it('does not mind three letters inside an option', () => {
    expect(codes({ questions: [ask('Hvor ble Tor Milde kjent?', 'Idol', { inn: 'Tor', options: ['X Factor', 'Skal vi danse', 'Beat'] })] }, 'app')).toEqual([])
  })
  it('sees a link word that points at the answer or an option, but not one shared by all', () => {
    expect(codes({ questions: [ask('Hva heter Nash-byen for country?', 'Nashville', { inn: 'Nash' })] }, 'app')).toContain('link-tells')
    expect(codes({ questions: [ask('Hvem var gift med forfatteren fra Mora?', 'Halldis', { inn: 'Mora', options: ['Moraberg', 'Ane', 'Liv'] })] }, 'app')).toContain('link-tells')
    expect(codes({ questions: [ask('Hvilken dal er lengst?', 'Halldal', { inn: 'dal', options: ['Setesdal', 'Numedal', 'Gudbrandsdal'] })] }, 'app')).not.toContain('link-tells')
  })
})

describe('rules for a page in the book', () => {
  const round = { questions: [ask('Hva heter tegneserien om Tintin og hunden?', 'Terry', { inn: 'x' }), ask('Hvilket land kommer Skype fra?', 'Estland', { inn: 'y' }), ask('Hva heter hovedstaden i Estland?', 'Tallinn', { inn: 'Estland', raw: { gap: false } })] }
  it('finds answers told anywhere on the page', () => {
    expect(codes(round, 'book', 2)).toContain('tells-other')
    expect(codes(round, 'app', 2)).not.toContain('tells-other')
  })
  it('does not need options, but needs a source', () => {
    const bare = { questions: [{ ...ask('Hva betyr toro?', 'Okse'), options: [], source: '' }] }
    expect(codes(bare, 'book')).toEqual(['no-source'])
  })
  it('lets part of a word lead on', () => {
    expect(givenAway('Selen', 'Hva kalles et fylke på svensk?')).toEqual([])
    expect(givenAway('Kjøttbuljong', 'Hvem regisserte Kill Buljo?')).toEqual([])
    expect(sharedPart('Kjøttbuljong', 'Hvem regisserte Kill Buljo?')).toBe('buljo')
    expect(sharedPart('Anette Wirkola', 'Hvor kommer Ricola fra?')).toBe(null)
    expect(givenAway('Ludvig Holberg', 'Hva het Holbergs far?')).toEqual(['holberg'])
  })
})

describe('repeats', () => {
  it('finds the same question in another round, also when reworded', () => {
    const app = { _id: 'a', questions: [ask('Hva var det aller første TORO-produktet som kom på markedet i 1946?', 'Kjøttbuljong')] }
    const book = { _id: 'b', questions: [ask('Hva var det første TORO-produktet på markedet i 1946?', 'Kjøttbuljong')] }
    const known = makeIndex([{ round: app, channel: 'app', where: 'app 1' }, { round: book, channel: 'book', where: 'bok 1' }])
    const notes = checkRound(book, { channel: 'book', known }).questions[0]
    expect(notes.find(n => n.code === 'repeat')).toMatchObject({ level: 'look', text: 'Finnes også i app 1, spørsmål 1.' })
  })
})

describe('rewriting', () => {
  it('keeps the marks where the words still stand', () => {
    const old = blocksFrom('Hva het det aller første TORO-produktet i butikken?', { transitionIn: 'TORO' })
    const next = rewrite(old, 'Hva var det første TORO-produktet?')
    expect(plain(next)).toBe('Hva var det første TORO-produktet?')
    expect(linkWord({ question: next }, 'transitionIn')).toBe('TORO')
    expect(linkWord({ question: rewrite(old, 'Hva var det første produktet?') }, 'transitionIn')).toBe(null)
  })
})

describe('rules for the whole round', () => {
  it('notices when claim and question becomes a habit', () => {
    const q = n => ask(`Abel nummer ${n} fikk brevet sent. Hva døde han av?`, `Svar${n}${n}`)
    const notes = questions => checkRound({ questions }).round.map(n => n.code)
    expect(notes([q(1), q(2), q(3)])).toContain('claim-first')
    expect(notes([q(1), q(2)])).not.toContain('claim-first')
  })
})
