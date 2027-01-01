import { linkPlace } from '../../src/rules/links.js'
import { describe, expect, it } from 'vitest'
import { chosenFrom, applySuggestion, isStale } from '../../src/rules/suggest.js'
import { blocksFrom, linkWord, plain } from '../../src/rules/text.js'

const question = {
  _key: 'k',
  question: blocksFrom('Hva var det aller første TORO-produktet som kom på markedet i 1946?', { transitionIn: 'TORO' }),
  answer: blocksFrom('Kjøttbuljong', { transitionOut: 'buljong' }),
  options: ['Tomatsuppe'],
}
const before = { question: plain(question.question), answer: 'Kjøttbuljong' }

describe('using a suggestion', () => {
  it('changes the text and keeps link words and options', () => {
    const next = applySuggestion(question, { before, question: 'Hva var det første TORO-produktet?' })
    expect(plain(next.question)).toBe('Hva var det første TORO-produktet?')
    expect([linkWord(next, 'transitionIn'), linkWord(next, 'transitionOut'), next.options]).toEqual(['TORO', 'buljong', ['Tomatsuppe']])
  })
  it('keeps a link word as text when it falls out of the question', () => {
    const next = applySuggestion(question, { before, question: 'Hva var det første posemiddagfirmaet solgte?' })
    expect(next.transitionIn).toBe('TORO')
  })
  it('can move a link to another word', () => {
    const next = applySuggestion(question, { before, answer: 'Kjøttbuljong i terninger', transitionOut: 'terning' })
    expect(linkWord(next, 'transitionOut')).toBe('terning')
    expect(plain(next.answer)).toBe('Kjøttbuljong i terninger')
    expect(next.answer[0].markDefs).toHaveLength(1)
  })
  it('knows when the question was edited after the suggestion', () => {
    expect(isStale(question, { before })).toBe(false)
    expect(isStale({ ...question, answer: blocksFrom('Suppe') }, { before })).toBe(true)
  })
  it('marks the word out in the answer, also when it stands in the question too', () => {
    const next = applySuggestion({ question: [], answer: [] }, { question: 'Hva heter sola?', answer: 'Sol', transitionOut: 'Sol' })
    expect(linkPlace(next, 'transitionOut').field).toBe('answer')
  })
  it('takes along what the writer changed, and leaves out what they did not want', () => {
    const edit = { texts: { question: ' Hvem  da? ', options: ['Kari', ''] }, left: ['extraInfo'] }
    expect(chosenFrom({ question: 'Hvem?', answer: '', extraInfo: 'Nei', edit })).toEqual({ question: 'Hvem da?', options: ['Kari'] })
  })
})
