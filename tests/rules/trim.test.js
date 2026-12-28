import { describe, expect, it } from 'vitest'
import { asSentence, quickFixes } from '../../src/rules/trim.js'
import { blocksFrom } from '../../src/rules/text.js'

const fix = (question, answer, more = {}) => Object.fromEntries(quickFixes({ question: blocksFrom(question, more.links), answer: blocksFrom(answer), extraInfo: more.info && blocksFrom(more.info) }).map(f => [f.key, [f.question, f.extraInfo]]))

describe('changes a script can suggest', () => {
  it('moves an aside to the extra text', () => {
    expect(fix('Hva heter den dypeste innsjøen i Tanzania, som også er både nest dypest og nest eldst i verden?', 'Tanganyikasjøen').move)
      .toEqual(['Hva heter den dypeste innsjøen i Tanzania?', 'Tanganyikasjøen er også både nest dypest og nest eldst i verden.'])
    expect(fix('Hvilken italiensk bilprodusent, grunnlagt i 1914 i Bologna, har en trefork i logoen?', 'Maserati', { info: 'Treforken er Neptuns.' }).move)
      .toEqual(['Hvilken italiensk bilprodusent har en trefork i logoen?', 'Treforken er Neptuns. Maserati ble grunnlagt i 1914 i Bologna.'])
  })
  it('leaves an aside about something else than the answer', () => {
    expect(fix('Hva heter manusforfatteren bak filmen «Insomnia», som senere ble adaptert av Nolan?', 'Nikolaj Frobenius').move).toBeUndefined()
    expect(fix('Hva heter filmen av Joel Coen, som også laget Fargo?', 'Blood Simple').move).toBeUndefined()
  })
  it('does not take away the word that links in', () => {
    expect(fix('Hvilken fugl, kjent for sitt lange nebb, er logoen til Fuglen?', 'Terne', { links: { transitionIn: 'nebb' } })).toEqual({})
  })
  it('strikes praise only where nothing leans on it', () => {
    expect(fix('Hvilken berømt norsk forfatter skrev Markens grøde?', 'Hamsun').praise[0]).toBe('Hvilken norsk forfatter skrev Markens grøde?')
    expect(fix('Hvilken vei i California er populær blant bilister?', 'Highway 1')).toEqual({})
    expect(fix('Hvilket land er kjent for tulipaner og ost?', 'Nederland')).toEqual({})
  })
  it('asks straight', () => {
    expect(fix('Hva heter mannen som skjøt Franz Ferdinand i 1914?', 'Gavrilo Princip').direct[0]).toBe('Hvem skjøt Franz Ferdinand i 1914?')
    expect(fix('Hva heter mannen som Kari giftet seg med i 1914?', 'Ola')).toEqual({})
  })
  it('makes no sentence out of a number or a long answer', () => {
    expect(asSentence('som er et primtall', '17')).toBeNull()
    expect(asSentence('som Cleese var med i', 'Monty Python')).toBeNull()
  })
})
