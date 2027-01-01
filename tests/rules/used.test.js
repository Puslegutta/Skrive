import { describe, expect, it } from 'vitest'
import { findUsed, makeLookup, usedAnswers } from '../../src/rules/used.js'
import { checkRound, makeIndex } from '../../src/rules/index.js'
import { blocksFrom } from '../../src/rules/text.js'

const ask = (_key, q, a, info = '') => ({ _key, question: blocksFrom(q), answer: blocksFrom(a), extraInfo: blocksFrom(info), options: ['Elba', 'Korsika', 'Malta'] })
const app = { _id: 'a', roundNumber: 4, questions: [ask('1', 'Hvor døde Napoleon i 1821?', 'St. Helena'), ask('2', 'Hvilken by er hovedstad i Norge?', 'Oslo', 'Byen het Christiania.')] }
const second = { _id: 'c', roundNumber: 9, questions: [ask('3', 'Hvilken øy har flyplass fra 2016?', 'St. Helena')] }
const book = { _id: 'bok.a', appRound: 'a', questions: [ask('4', 'Hvilken by het en gang Christiania?', 'Oslo')] }
const rounds = [{ round: app, channel: 'app', where: 'runde 4' }, { round: second, channel: 'app', where: 'runde 9' }, { round: book, channel: 'book', where: 'bokrunde 4' }]
const lookup = makeLookup(rounds)
const places = (text, more) => findUsed(lookup, text, more).map(e => [e.where, e.hit])

describe('what is used before', () => {
  it('finds the same answer first, then where it is mentioned', () => {
    expect(places('St. Helena')).toEqual([['runde 4, spørsmål 1', 'same'], ['runde 9, spørsmål 1', 'same']])
    expect(places('napoleon')).toEqual([['runde 4, spørsmål 1', 'question']])
    expect(places('christiania')).toEqual([['bokrunde 4, spørsmål 1', 'question'], ['runde 4, spørsmål 2', 'info']])
  })
  it('says so when nothing is found', () => {
    expect(places('Fargo')).toEqual([])
    expect(places('  ')).toEqual([])
  })
  it('finds something in a whole sentence', () => {
    expect(places('Har vi brukt Napoleon før?', { needAll: false })).toEqual([['runde 4, spørsmål 1', 'question']])
  })
  it('gathers the answers of the other rounds', () => {
    expect(usedAnswers(lookup, 'c')).toEqual(['St. Helena (4)', 'Oslo (4, bok utkast)'])
  })
})

describe('the same answer in a new wrapping', () => {
  const known = makeIndex(rounds)
  const notes = (round, channel) => checkRound(round, { channel, known }).questions[0].filter(n => ['repeat', 'same-answer'].includes(n.code))
  it('is noticed in another round', () => {
    expect(notes(second, 'app')).toEqual([{ level: 'look', code: 'same-answer', text: 'Samme svar i runde 4, spørsmål 1: «Hvor døde Napoleon i 1821?»' }])
  })
  it('is fine between the app and the book edition of one round', () => {
    expect(notes(book, 'book')).toEqual([])
  })
})

describe('a book round that is a copy of the app round', () => {
  it('may keep three questions', () => {
    const many = n => Array.from({ length: n }, (_, i) => ask(`${i}`, `Hvilket sted nummer ${i} ligger ved kysten nord for Ålesund?`, `Sted${i}`))
    const round = { _id: 'x', questions: many(5) }
    const codes = n => {
      const mine = { _id: 'bok.x', appRound: 'x', questions: many(n) }
      const index = makeIndex([{ round, channel: 'app', where: 'runde 5' }, { round: mine, channel: 'book', where: 'bokrunde 5' }])
      return checkRound(mine, { channel: 'book', known: index }).round.map(x => x.code)
    }
    expect(codes(3)).not.toContain('like-app')
    expect(codes(4)).toContain('like-app')
  })
})
