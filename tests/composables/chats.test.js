import { beforeEach, describe, expect, it } from 'vitest'
import { addTurn, fromAnswer, inWords, isFinished, keepChat, newChat, numbering, numbersOf, readChat, reopen, settle, toSend, tokenFor } from '../../src/composables/chats.js'

const numbers = (turn, keys) => turn.suggestions.map(numbering([turn], keys))

describe('the chat about a round', () => {
  beforeEach(() => localStorage.clear())

  it('is kept on the device until it is started over', () => {
    const chat = { ...newChat(), talk: [{ who: 'me', text: 'Hei' }], text: 'halvskrev', picked: ['a', '+5'] }
    keepChat('a', chat)
    expect(readChat('a')).toEqual(chat)
    expect(readChat('b')).toEqual(newChat())
    keepChat('a', newChat())
    expect(localStorage.length).toBe(0)
  })
  it('reads a chat from before more than the talk was kept', () => {
    localStorage.setItem('skrive-chat-a', '[{"who":"me","text":"Hei"}]')
    expect(readChat('a').talk).toEqual([{ who: 'me', text: 'Hei' }])
  })
  it('follows a question that is moved, and forgets one that is deleted', () => {
    const turn = fromAnswer({ message: 'Her', suggestions: [{ number: 1, question: 'A?' }, { number: 2, question: 'B?' }] }, ['a', 'b'])
    expect(toSend([turn], ['b', 'c'])[0].suggestions).toEqual([{ number: 1, question: 'B?', state: 'open' }])
  })
  it('takes numbers past the last as new questions, as long as none is skipped', () => {
    const fresh = (keys, ...list) => fromAnswer({ suggestions: list.map(number => ({ number, question: 'Ny?' })) }, keys).suggestions.map(s => s.number)
    expect(fresh(['a'], 2, 3, 5)).toEqual([2, 3])
    expect(fresh(Array.from('abcdefghij'), 11)).toEqual([])
  })
  it('leaves a locked question alone, whatever the answer says', () => {
    const answer = { suggestions: [3, 4, 5].map(number => ({ number, question: 'Ny?' })) }
    expect(fromAnswer(answer, Array.from('abcde'), { scope: [4] }).suggestions.map(s => s.key)).toEqual(['d'])
  })
})

describe('the pile of suggestions', () => {
  const answer = (...list) => ({ suggestions: list.map(number => ({ number, question: 'Ny?' })) })
  it('is one pile, where a newer suggestion replaces an older', () => {
    const talk = []
    const keys = Array.from('abcd')
    addTurn(talk, fromAnswer(answer(1, 2, 4), keys), keys)
    talk[0].suggestions[0].state = 'used'
    addTurn(talk, fromAnswer(answer(2), keys), keys)
    expect(talk[0].suggestions.map(s => [s.key, s.state])).toEqual([['a', 'used'], ['b', 'replaced']])
    expect(talk[1].suggestions.map(s => s.key)).toEqual(['b', 'd'])
  })
  it('numbers new questions as they would stand when one of them is turned down', () => {
    const turn = fromAnswer(answer(2, 3, 4), ['a'])
    expect(numbers(turn, ['a'])).toEqual([2, 3, 4])
    turn.suggestions[0].state = 'kept'
    expect(numbers(turn, ['a']).slice(1)).toEqual([2, 3])
    turn.suggestions[2].state = 'used'
    // It is put in before the one that was written to follow it, and takes its number
    expect(numbers(turn, ['a', turn.suggestions[2].key]).slice(1)).toEqual([2, 2])
  })
  it('has done its job when all is decided and saved', () => {
    const chat = { ...newChat(), talk: [{ who: 'me', text: 'Hei' }, fromAnswer(answer(1, 2), ['a', 'b'])] }
    const [one, two] = chat.talk[1].suggestions
    expect(isFinished(chat)).toBe(false)
    Object.assign(one, { state: 'used', helpId: 'h' })
    two.state = 'kept'
    expect(isFinished(chat)).toBe(false)
    settle(chat.talk, ['h'])
    expect(isFinished(chat)).toBe(true)
    expect(isFinished({ ...chat, text: 'og så' })).toBe(false)
    expect(isFinished({ ...newChat(), talk: [{ who: 'me', text: 'Hei' }, { who: 'claude', text: 'Hei' }] })).toBe(false)
  })
  it('asks again about a suggestion that was put in and then undone', () => {
    const turn = fromAnswer(answer(1, 2), ['a', 'b'])
    turn.suggestions.forEach((s, i) => Object.assign(s, { state: 'used', helpId: `h${i}` }))
    reopen([turn], ['h1'])
    expect(turn.suggestions.map(s => s.state)).toEqual(['open', 'used'])
  })
})

describe('the picked questions', () => {
  it('follow their questions, and an empty place becomes the question that is written there', () => {
    const picked = [2, 4].map(n => tokenFor(n, ['a', 'b', 'c']))
    expect(numbersOf(picked, ['b', 'a', 'c', 'd'])).toEqual([1, 4])
    expect(numbersOf(picked, ['a'])).toEqual([4])
  })
  it('are said in words', () => {
    expect([[4], [4, 5], [4, 7, 9], [4, 5, 6, 7]].map(inWords)).toEqual(['4', '4 og 5', '4, 7 og 9', '4 til 7'])
  })
})
