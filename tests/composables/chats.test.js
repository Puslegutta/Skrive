import { beforeEach, describe, expect, it } from 'vitest'
import { fromAnswer, keepChat, readChat, toSend } from '../../src/composables/chats.js'

describe('the chat about a round', () => {
  beforeEach(() => localStorage.clear())

  it('is kept on the device until it is started over', () => {
    keepChat('a', [{ who: 'me', text: 'Hei' }])
    expect(readChat('a')).toEqual([{ who: 'me', text: 'Hei' }])
    expect(readChat('b')).toEqual([])
    keepChat('a', [])
    expect(localStorage.length).toBe(0)
  })
  it('follows a question that is moved, and forgets one that is deleted', () => {
    const turn = fromAnswer({ message: 'Her', suggestions: [{ number: 1, question: 'A?' }, { number: 2, question: 'B?' }] }, ['a', 'b'])
    expect(toSend([turn], ['b', 'c'])[0].suggestions).toEqual([{ number: 1, question: 'B?', state: 'open' }])
  })
  it('takes one number past the last as a new question, and leaves out the rest', () => {
    const numbers = (keys, ...list) => fromAnswer({ suggestions: list.map(number => ({ number, question: 'Ny?' })) }, keys).suggestions.map(s => [s.number, s.key])
    expect(numbers(['a'], 2, 3)).toEqual([[2, null]])
    expect(numbers(Array.from('abcdefghij'), 11)).toEqual([])
  })
})
