// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isOwnPage, progress } from '../../local/claude.js'
import { chatPrompt, taskPrompt } from '../../local/prompt.js'

const from = (host, origin, method = 'POST') => isOwnPage({ method, headers: { host, origin } })

describe('who may use the local server', () => {
  it('lets in only its own page', () => {
    expect(from('localhost:5300', 'http://localhost:5300')).toBe(true)
    expect(from('localhost:5300', 'https://ond.example')).toBe(false)
    expect(from('localhost:5300', 'http://localhost:3000')).toBe(false)
    expect(from('localhost:5300', undefined)).toBe(false)
    expect(from('localhost:5300', undefined, 'GET')).toBe(true)
  })
  it('turns away another name for this machine', () => {
    expect(from('ond.example:5300', 'http://ond.example:5300')).toBe(false)
    expect(from('localhost.ond.example', undefined, 'GET')).toBe(false)
  })
})

describe('what Claude reads', () => {
  const questions = [{ question: 'Hvem?', answer: 'Ola', options: ['Kari'], notes: [] }, { question: 'Hva?', answer: 'Et tre', options: [], notes: ['Mangler gale svar.'] }]
  it('has the round, the task and the wish', () => {
    const text = taskPrompt({ channel: 'app', questions, number: 2, ask: 'short', wish: 'gjerne med humor' })
    for (const part of ['1. Hvem?', 'Gale svar: Kari', 'Mangler gale svar.', 'bare spørsmål 2', 'Kort ned', 'gjerne med humor']) expect(text).toContain(part)
  })
  it('leaves the options out of the book', () => {
    expect(taskPrompt({ channel: 'book', questions, number: 1, ask: 'short' })).not.toContain('Kari')
  })
})

describe('a conversation', () => {
  const questions = [{ question: 'Hvem?', answer: 'Ola', options: ['Kari'], notes: [] }]
  const talk = [
    { who: 'me', text: 'Gjør det kortere' },
    { who: 'claude', text: 'Her.', suggestions: [{ number: 1, question: 'Hvem da?', state: 'kept' }] },
    { who: 'me', text: 'Nei, morsommere' },
  ]
  it('has the round as it is now, what was said, and what became of the suggestions', () => {
    const text = chatPrompt({ channel: 'app', questions, scope: [1], talk })
    for (const part of ['1. Hvem?', 'Nicolay: Gjør det kortere', 'Du: Her.', 'Forslag til spørsmål 1, avvist: Hvem da?', 'Nicolay: Nei, morsommere', 'gjelder spørsmål 1', 'Høyst tre forslag']) expect(text).toContain(part)
  })
  it('locks what is not picked, and says what the links on each side ask for', () => {
    const chain = [['', 'bark'], ['bark', 'tre'], ['tre', 'rot'], ['rot', '']].map(([transitionIn, transitionOut]) => ({ question: 'Hva?', answer: 'Noe', transitionIn, transitionOut, notes: [] }))
    const text = chatPrompt({ channel: 'app', questions: chain, scope: [2, 3], talk })
    for (const part of ['Bare disse kan endres: 2, 3.', 'bygge på «bark» fra 1', 'føre til «rot» i spørsmål 4']) expect(text).toContain(part)
    expect(text).not.toContain('Fra 2 til 3')
    expect(text).not.toContain('helt nytt')
  })
  it('can write all the questions that are missing', () => {
    expect(chatPrompt({ channel: 'app', questions, talk })).toContain('til og med 10')
    expect(chatPrompt({ channel: 'app', questions, scope: [1, 2, 3], talk })).toContain('til og med 3')
  })
  it('does not offer an eleventh question, or options in the book', () => {
    expect(chatPrompt({ channel: 'app', questions: Array(10).fill(questions[0]), talk })).not.toContain('helt nytt')
    expect(chatPrompt({ channel: 'book', questions, talk })).not.toContain('Kari')
  })
})

describe('an answer that is still being written', () => {
  it('can be shown wherever it is cut', () => {
    const json = JSON.stringify({ message: 'Si «hei»\n\n"du" \\ ø', suggestions: [{ number: 1, question: 'A' }, { number: 2 }] }).replace('ø', '\\u00f8')
    for (let i = 0; i <= json.length; i++) expect('Si «hei»\n\n"du" \\ ø'.startsWith(progress(json.slice(0, i)).message)).toBe(true)
    expect(progress(json)).toEqual({ message: 'Si «hei»\n\n"du" \\ ø', suggestions: 2 })
  })
})
