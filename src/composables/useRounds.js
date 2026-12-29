import { ref } from 'vue'
import { useSanityClient } from './useSanityClient.js'
import { CHANNELS } from '../config/channels.js'

const FIELDS = `
  _id,
  _rev,
  roundNumber,
  status,
  cardPitch,
  note,
  appRound,
  "questionCount": count(questions),
  "firstQuestion": questions[0].question,
  questions[] {
    _key,
    question,
    answer,
    options,
    asker,
    transitionIn,
    transitionOut,
    extraInfo,
    source,
    checkedAt,
    origin,
    gap,
    shouldHaveImage,
    imageNote,
    "extraImage": extraImage.asset->url
  }`

/** Someone saved the round after we fetched it. */
export class RoundChanged extends Error {
  constructor() { super('Runden er endret et annet sted siden du åpnet den.') }
}

export function useRounds(channel = 'app') {
  const { client } = useSanityClient()
  const { type, prefix } = CHANNELS[channel]
  const rounds = ref([])
  const loading = ref(false)
  const error = ref(null)

  async function fetchRounds() {
    loading.value = true
    error.value = null
    try {
      rounds.value = await client.fetch(`*[_type == "${type}"] | order(roundNumber asc) {${FIELDS}\n}`)
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
    return rounds
  }

  async function createRound(content = {}) {
    // An id that ends with a dot gets the rest from Sanity
    const doc = { ...(prefix && { _id: prefix }), _type: type, status: 'draft', questions: [], ...content }
    const result = await client.create(doc)
    return result._id
  }

  /** Saves only what changed. With `rev`, refuses when the round has been saved elsewhere since. Gives the new revision. */
  async function saveRound(id, data, rev) {
    const existing = await client.fetch(`*[_id == $id][0]`, { id })
    if (rev && existing?._rev !== rev) throw new RoundChanged()
    const set = {}
    const unset = []
    for (const key of ['status', 'roundNumber', 'cardPitch', 'note']) {
      if (data[key] === undefined || data[key] === existing?.[key]) continue
      if (data[key] === null || data[key] === '') existing?.[key] != null && unset.push(key)
      else set[key] = data[key]
    }
    if (data.questions) {
      set.questions = data.questions.map(q => ({ _type: 'roundQuestion', ...existing?.questions?.find(e => e._key === q._key), ...q }))
    }
    if (!Object.keys(set).length && !unset.length) return existing?._rev
    let patch = client.patch(id).set(set)
    if (unset.length) patch = patch.unset(unset)
    if (existing?._rev) patch = patch.ifRevisionId(existing._rev)
    try {
      return (await patch.commit())?._rev
    } catch (e) {
      throw e?.statusCode === 409 ? new RoundChanged() : e
    }
  }

  async function deleteRound(id) {
    await client.delete(id)
  }

  async function reorderRounds(orderedRounds) {
    const existing = await client.fetch(`*[_type == "${type}"] { _id, roundNumber }`)
    const existingMap = Object.fromEntries(existing.map(r => [r._id, r.roundNumber]))
    const transaction = client.transaction()
    let changed = 0
    for (const r of orderedRounds) {
      if (existingMap[r._id] !== r.roundNumber) {
        transaction.patch(r._id, { set: { roundNumber: r.roundNumber } })
        changed++
      }
    }
    if (changed > 0) {
      await transaction.commit()
    }
    return changed
  }

  return { rounds, loading, error, fetchRounds, createRound, saveRound, deleteRound, reorderRounds }
}
