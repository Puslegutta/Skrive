import { describe, it, expect } from 'vitest'
import { askerCounts, askerName } from '../../src/config/askers.js'
import { contentOf } from '../../src/rules/content.js'

describe('who asks', () => {
  it('names the people the app knows', () => {
    expect(askerName('rossmann')).toBe('Rossmann')
    expect(askerName('nobody')).toBe('')
    expect(askerName(undefined)).toBe('')
  })

  it('counts the questions each one asks and puts the unchosen last', () => {
    const questions = [{ asker: 'sandra' }, {}, { asker: 'berrum' }, { asker: 'sandra' }, { asker: '' }]
    expect(askerCounts(questions).map(a => [a.label, a.count])).toEqual([['Berrum', 1], ['Sandra', 2], ['Ikke valgt', 2]])
    expect(askerCounts()).toEqual([])
  })

  it('counts a new asker as a change to the round', () => {
    const round = asker => ({ questions: [{ _key: 'a', question: 'Hvem?', answer: 'Hun', asker }] })
    expect(contentOf(round('sandra'))).not.toBe(contentOf(round(undefined)))
    expect(contentOf(round(''))).toBe(contentOf(round(undefined)))
  })
})
