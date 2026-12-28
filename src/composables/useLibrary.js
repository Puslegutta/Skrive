import { ref, shallowRef } from 'vue'
import { useSanityClient } from './useSanityClient.js'
import { CHANNELS, channelOf, roundName } from '../config/channels.js'
import { makeIndex } from '../rules/index.js'

const TYPES = Object.values(CHANNELS).map(c => `"${c.type}"`).join(', ')
const all = shallowRef([]) // every round in the app and the book: { round, channel, where }
const known = shallowRef(null) // finds the same question elsewhere
const suggestions = ref([])

/** Everything that is written, so a question can be compared with all the others. */
export function useLibrary() {
  const { client } = useSanityClient()

  async function fetchLibrary() {
    const { rounds, open } = await client.fetch(`{
      "rounds": *[_type in [${TYPES}]] | order(roundNumber asc) { _id, _type, _rev, roundNumber, status, appRound, questions[] { _key, question, answer, extraInfo, options, transitionIn, transitionOut, source, checkedAt, origin, gap } },
      "open": *[_type == "iddiotSuggestion" && state == "open"] | order(order asc)
    }`)
    all.value = rounds.map(round => {
      const channel = channelOf(round._type)
      return { round, channel, where: `${roundName(channel, round).toLowerCase()}` }
    })
    known.value = makeIndex(all.value)
    suggestions.value = open
  }

  /** `final` is the texts as they were saved, so before and after can be shown later. */
  async function decide(suggestion, state, final) {
    await client.patch(suggestion._id).set({ state, decidedAt: new Date().toISOString(), ...(final && { final }) }).commit()
    suggestions.value = suggestions.value.filter(s => s._id !== suggestion._id)
  }

  /** Help that was used without lying in Sanity first. */
  async function remember(entry) {
    await client.create({ ...entry, _id: 'forslag.', _type: 'iddiotSuggestion', state: 'used', decidedAt: new Date().toISOString() })
  }

  /** What the help has changed in this round, and what the writer has chosen lately everywhere. */
  async function fetchHistory(roundId) {
    const { here, lately } = await client.fetch(`{
      "here": *[_type == "iddiotSuggestion" && state == "used" && roundId == $id] | order(decidedAt desc) [0...50],
      "lately": *[_type == "iddiotSuggestion" && state in ["used", "kept"]] | order(decidedAt desc) [0...30] { state, before, question, final }
    }`, { id: roundId })
    return { here, lately }
  }

  return { remember, fetchHistory, all, known, suggestions, fetchLibrary, decide }
}
