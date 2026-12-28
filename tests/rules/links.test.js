import { describe, expect, it } from 'vitest'
import { bookText, findLinks, isGap, linkPlace, setLink } from '../../src/rules/links.js'
import { checkRound } from '../../src/rules/index.js'
import { appRoundOf, carryOver, otherEdition } from '../../src/rules/pairs.js'
import { blocksFrom, linkWord, plain } from '../../src/rules/text.js'

const ask = (q, a, { inn, out, ...rest } = {}) => ({ _key: q.slice(0, 9), question: blocksFrom(q, { transitionIn: inn }), answer: blocksFrom(a, { transitionOut: out }), source: 'https://snl.no', ...rest })
const lake = ask('Hva heter den dypeste innsjøen i Tanzania?', 'Tanganyikasjøen', { out: 'Tanga' })
const thong = ask('Fra hvilken språkfamilie kommer ordet tangatruse?', 'Bantu', { inn: 'tanga' })

describe('link words', () => {
  it('finds where the word stands', () => {
    expect(linkPlace(lake, 'transitionOut')).toEqual({ field: 'answer', start: 0, end: 5, word: 'Tanga' })
    expect(linkPlace({ ...ask('Hvem malte Skrik?', 'Munch'), transitionIn: 'skrik' }, 'transitionIn')).toMatchObject({ field: 'question', word: 'Skrik' })
    expect(linkPlace({ ...ask('Hvem malte Skrik?', 'Munch'), transitionIn: 'norsk' }, 'transitionIn')).toEqual({ word: 'norsk' })
    expect(linkPlace(ask('Hvem?', 'Jeg'), 'transitionIn')).toBeNull()
  })
  it('moves the word and keeps everything else', () => {
    const both = setLink(lake, 'transitionIn', { field: 'question', start: 0, end: 3 })
    const moved = setLink(both, 'transitionOut', { field: 'answer', start: 10, end: 15 })
    expect(linkWord(moved, 'transitionOut')).toBe('sjøen')
    expect(linkWord(moved, 'transitionIn')).toBe('Hva')
    expect(plain(moved.answer)).toBe('Tanganyikasjøen')
    expect(moved.answer[0].markDefs).toHaveLength(1)
    expect(linkWord(setLink(moved, 'transitionOut', null), 'transitionOut')).toBeNull()
    expect(linkWord(lake, 'transitionOut')).toBe('Tanga')
  })
  it('can move the word to another field, and replaces one that was only written down', () => {
    const q = { ...ask('Hva?', 'Fargo'), extraInfo: blocksFrom('Coen-brødrene laget filmen'), transitionOut: 'film' }
    const moved = setLink(q, 'transitionOut', { field: 'extraInfo', start: 5, end: 13 })
    expect(linkPlace(moved, 'transitionOut')).toMatchObject({ field: 'extraInfo', word: 'brødrene' })
    expect(moved.transitionOut).toBeUndefined()
  })
  it('sees links nobody has marked', () => {
    expect(findLinks(lake, thong)[0]).toMatchObject({ out: { word: 'Tanga', start: 0 }, inn: { word: 'tanga' } })
    expect(findLinks(ask('Hva?', 'Oslo'), ask('Hvem malte Skrik?', 'Munch'))).toEqual([])
  })
})

describe('links in the book', () => {
  it('turns the word into a line when it tells the answer before', () => {
    expect(isGap(lake, thong)).toBe(true)
    expect(bookText(lake, thong)).toBe('Fra hvilken språkfamilie kommer ordet _____truse?')
    expect(isGap(ask('Bank?', 'Lehman Brothers', { out: 'Brothers' }), ask('Serie av Coen-brødrene?', 'Fargo', { inn: 'brødrene' }))).toBe(false)
    expect(isGap(null, thong)).toBe(false)
  })
  it('lets the writer decide', () => {
    expect(isGap(lake, { ...thong, gap: false })).toBe(false)
    expect(isGap(ask('Bank?', 'Lehman Brothers'), { ...ask('Serie av Coen-brødrene?', 'Fargo', { inn: 'brødrene' }), gap: true })).toBe(true)
  })
  it('no longer counts a hidden word as a giveaway', () => {
    const codes = gap => checkRound({ questions: [ask('Hvilken TV-serie kom i 2014?', 'Fargo', { out: 'Fargo' }), { ...ask('Hvem er politisjef i Fargo?', 'Frances McDormand', { inn: 'Fargo' }), gap }] }, { channel: 'book' }).questions[1].map(n => n.code)
    expect(codes(false)).toContain('tells-other')
    expect(codes(undefined)).not.toContain('tells-other')
  })
})

describe('the app and the book edition of a round', () => {
  const app = { _id: 'iddiot-round-1', questions: [{ ...lake, _key: 'a' }, { ...thong, _key: 'b' }] }
  const book = { _id: 'bok.1', questions: [{ ...lake, _key: 'x', origin: 'iddiot-round-1:a' }, { ...ask('Hvor kommer tanga fra?', 'Bantu', { inn: 'tanga' }), _key: 'y', origin: 'iddiot-round-1:b' }] }
  const all = [{ round: app, channel: 'app' }, { round: book, channel: 'book' }, { round: { _id: 'bok.2', questions: [] }, channel: 'book' }]

  it('find each other', () => {
    expect(appRoundOf(book)).toBe('iddiot-round-1')
    expect(otherEdition(all, 'app', app)).toBe(book)
    expect(otherEdition(all, 'book', book)).toBe(app)
    expect(otherEdition(all, 'book', all[2].round)).toBeNull()
    expect(appRoundOf({ appRound: 'z', questions: [] })).toBe('z')
  })
  it('share a correction only where the text was the same', () => {
    const fix = q => ({ ...app, questions: app.questions.map(x => (x._key === q._key ? q : x)) })
    const shorter = { ...app.questions[0], question: blocksFrom('Hva heter Tanzanias dypeste innsjø?') }
    const { questions, changed } = carryOver(app, fix(shorter), book, 'app')
    expect(changed).toEqual([1])
    expect(plain(questions[0].question)).toBe('Hva heter Tanzanias dypeste innsjø?')
    expect(linkWord(questions[0], 'transitionOut')).toBe('Tanga')
    expect(questions[0].origin).toBe('iddiot-round-1:a')
    expect(carryOver(app, fix({ ...app.questions[1], question: blocksFrom('Noe helt annet?') }), book, 'app').changed).toEqual([])
    expect(carryOver(app, app, book, 'app').changed).toEqual([])
  })
  it('works from the book to the app too', () => {
    const after = { ...book, questions: [{ ...book.questions[0], answer: blocksFrom('Lake Tanganyika') }, book.questions[1]] }
    const { questions, changed } = carryOver(book, after, app, 'book')
    expect(changed).toEqual([1])
    expect(plain(questions[0].answer)).toBe('Lake Tanganyika')
  })
})
