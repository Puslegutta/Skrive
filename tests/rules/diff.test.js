import { describe, expect, it } from 'vitest'
import { diffWords } from '../../src/rules/diff.js'
import { changes, textsOf } from '../../src/rules/suggest.js'
import { blocksFrom } from '../../src/rules/text.js'

const side = (parts, without) => parts.filter(p => p.kind !== without).map(p => p.text).join('')
const show = parts => parts.map(p => ({ same: p.text, gone: `[-${p.text}-]`, new: `{+${p.text}+}` })[p.kind]).join('')

describe('what changed between two texts', () => {
  it('marks the words that went out and came in', () => {
    expect(show(diffWords('Hvilken berømt maler malte Skrik?', 'Hvilken maler malte Skrik?'))).toBe('Hvilken [-berømt -]maler malte Skrik?')
    expect(show(diffWords('Hva heter mannen', 'Hvem er mannen'))).toBe('[-Hva heter-]{+Hvem er+} mannen')
  })
  it('does not leave lone words between changes', () => {
    expect(show(diffWords('Som også er både dypest i verden?', 'Hvilken innsjø er nest dypest i verden?'))).toBe('[-Som også er både-]{+Hvilken innsjø er nest+} dypest i verden?')
  })
  it('always gives both texts back', () => {
    const texts = ['', 'Fargo', 'Hva heter TV-serien fra 2014, som også er en film?', 'Hvilken TV-serie fra 2014 har navn fra en Coen-film?', 'Å  være – eller ikke?']
    for (const a of texts) for (const b of texts) {
      const parts = diffWords(a, b)
      expect([side(parts, 'new'), side(parts, 'gone')]).toEqual([a, b])
    }
  })
  it('lists only the fields that differ', () => {
    const before = textsOf({ question: blocksFrom('Hvem?'), answer: blocksFrom('Ola'), options: ['Kari', ''] })
    expect(changes(before, { question: 'Hvem da?', answer: 'Ola', options: ['Kari'], extraInfo: 'Ny.' }).map(c => [c.field, c.from, c.to])).toEqual([['question', 'Hvem?', 'Hvem da?'], ['extraInfo', '', 'Ny.']])
  })
})
