import { describe, expect, it } from 'vitest'
import { brokenLinks, keepLinks, linksOf, related, withSuggestions } from '../../src/rules/chain.js'
import { blocksFrom } from '../../src/rules/text.js'

const q = (_key, question, answer, inn, out) => ({ _key, question: blocksFrom(question, { transitionIn: inn }), answer: blocksFrom(answer, { transitionOut: out }) })
const round = [
  q('a', 'Hva vokser i skogen?', 'Et bjørketre', '', 'bjørk'),
  q('b', 'Hvem heter Bjørk til fornavn?', 'Sangeren fra Island', 'Bjørk', 'Island'),
  q('c', 'Hva spiser man på Island?', 'Hai', 'Island', 'Hai'),
  q('d', 'Hvem laget filmen om en hai?', 'Spielberg', 'hai', ''),
]
const before = linksOf(round)
const broken = (suggestions, plans) => brokenLinks(before, withSuggestions(round, suggestions), plans).map(l => `${l.number}: ${l.out} → ${l.inn}`)

describe('a chain that is changed', () => {
  it('holds as it is, and when the words are kept', () => {
    expect(broken([])).toEqual([])
    expect(broken([{ key: 'b', question: 'Hvilken Bjørk har sunget om hyperballader?' }])).toEqual([])
  })
  it('breaks when only one end is changed', () => {
    expect(broken([{ key: 'b', answer: 'En fisker', transitionOut: 'fisker' }])).toEqual(['2: fisker → Island'])
    expect(broken([{ key: 'c', question: 'Hva lukter vondt?' }])).toEqual(['2: Island → '])
  })
  it('holds when both ends are changed together', () => {
    expect(broken([{ key: 'b', answer: 'En fisker', transitionOut: 'fisker' }, { key: 'c', question: 'Hva spiser en måke?', transitionIn: 'måke' }])).toEqual([])
  })
  it('notices a changed answer also when only the word in is marked', () => {
    const loose = [q('a', 'Hvor?', 'På Island', '', ''), q('b', 'Hva er størst på Island?', 'En bre', 'Island', '')]
    expect(brokenLinks(linksOf(loose), withSuggestions(loose, [{ key: 'a', answer: 'I Peru' }]))).toHaveLength(1)
  })
  it('puts a new question where it was written to stand, and sees that the one before it is missing', () => {
    const six = { key: 'f', isNew: true, after: 'e', then: [], question: 'Hvem sang om sol?', answer: 'Ola', transitionIn: 'sol' }
    const five = { key: 'e', isNew: true, after: 'd', then: ['f'], question: 'Hva kan man spille på berg?', answer: 'Solo', transitionIn: 'berg', transitionOut: 'Solo' }
    const plans = { e: 'd', f: 'e' }
    expect(withSuggestions(round, [six, five]).map(x => x._key)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(broken([five, six], plans)).toEqual([])
    expect(broken([six], plans)).toHaveLength(1)
  })
  it('remembers how a broken link was, and lets go of the ones that hold', () => {
    const now = withSuggestions(round, [{ key: 'b', question: 'Hvem er bjørken?', transitionIn: 'bjørk', answer: 'En fisker', transitionOut: 'fisker' }])
    const kept = keepLinks(before, now)
    expect(kept['b>c']).toEqual(before['b>c'])
    expect(kept['a>b'].inn).toBe('bjørk')
    expect(brokenLinks(kept, now)).toHaveLength(1)
  })
  it('knows a piece of a word', () => {
    expect(related('Nashville', 'Nash')).toBe(true)
    expect(related('Kjøttbuljong', 'Kill Buljo')).toBe(true)
    expect(related('fisker', 'Island')).toBe(false)
    expect(related('', 'Island')).toBe(false)
  })
})
