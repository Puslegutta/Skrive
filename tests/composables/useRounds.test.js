import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockFetch = vi.fn()
const mockCreate = vi.fn()
const mockDelete = vi.fn()
const mockPatch = vi.fn(() => ({ set: vi.fn(() => ({ commit: vi.fn() })) }))

vi.mock('../../src/composables/useSanityClient.js', () => ({
  useSanityClient: () => ({
    client: { fetch: mockFetch, create: mockCreate, delete: mockDelete, patch: mockPatch },
  }),
}))

import { useRounds } from '../../src/composables/useRounds.js'

describe('useRounds', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fetchRounds returns rounds from Sanity', async () => {
    const mockRounds = [
      { _id: 'r1', roundNumber: 1, status: 'done', questions: [{}, {}] },
      { _id: 'r2', roundNumber: null, status: 'draft', questions: [{}] },
    ]
    mockFetch.mockResolvedValue(mockRounds)
    const { fetchRounds, rounds } = useRounds()
    await fetchRounds()
    expect(rounds.value).toEqual(mockRounds)
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('iddiotRound'))
  })

  it('createRound creates a draft round', async () => {
    mockCreate.mockResolvedValue({ _id: 'new-id' })
    const { createRound } = useRounds()
    const id = await createRound()
    expect(id).toBe('new-id')
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ _type: 'iddiotRound', status: 'draft', questions: [] })
    )
  })

  it('deleteRound calls client.delete', async () => {
    mockDelete.mockResolvedValue(undefined)
    const { deleteRound } = useRounds()
    await deleteRound('r1')
    expect(mockDelete).toHaveBeenCalledWith('r1')
  })
})

describe('saving', () => {
  const commit = vi.fn(async () => ({ _rev: 'b' }))
  const chain = {}
  for (const k of ['set', 'unset', 'ifRevisionId']) chain[k] = vi.fn(() => chain)
  chain.commit = commit
  beforeEach(() => {
    vi.clearAllMocks()
    mockPatch.mockReturnValue(chain)
  })
  const stored = { _id: 'r1', _rev: 'a', note: 'gammelt', questions: [{ _key: 'k', extraImage: { asset: 1 }, question: 'før' }] }

  it('keeps fields the editor does not know and gives the new revision', async () => {
    mockFetch.mockResolvedValue(stored)
    const rev = await useRounds().saveRound('r1', { questions: [{ _key: 'k', question: 'etter' }] }, 'a')
    expect(chain.set).toHaveBeenCalledWith({ questions: [{ _type: 'roundQuestion', _key: 'k', extraImage: { asset: 1 }, question: 'etter' }] })
    expect(rev).toBe('b')
  })
  it('can empty a note', async () => {
    mockFetch.mockResolvedValue(stored)
    await useRounds().saveRound('r1', { note: null }, 'a')
    expect(chain.unset).toHaveBeenCalledWith(['note'])
  })
  it('does not write over a round that was saved elsewhere', async () => {
    mockFetch.mockResolvedValue({ ...stored, _rev: 'x' })
    await expect(useRounds().saveRound('r1', { note: 'nytt' }, 'a')).rejects.toThrow('endret et annet sted')
    expect(commit).not.toHaveBeenCalled()
  })
  it('gives book rounds an id Sanity keeps private', async () => {
    mockCreate.mockResolvedValue({ _id: 'bok.1' })
    await useRounds('book').createRound()
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ _id: 'bok.', _type: 'iddiotBookRound' }))
  })
})
