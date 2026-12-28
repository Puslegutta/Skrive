// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isOwnPage } from '../../local/claude.js'
import { taskPrompt } from '../../local/prompt.js'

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
