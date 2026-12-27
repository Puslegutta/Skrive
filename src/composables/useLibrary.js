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
      "rounds": *[_type in [${TYPES}]] | order(roundNumber asc) { _id, _type, roundNumber, status, questions[] { _key, question, answer, extraInfo, options, transitionIn, transitionOut, source } },
      "open": *[_type == "iddiotSuggestion" && state == "open"] | order(order asc)
    }`)
    all.value = rounds.map(round => {
      const channel = channelOf(round._type)
      return { round, channel, where: `${roundName(channel, round).toLowerCase()}` }
    })
    known.value = makeIndex(all.value)
    suggestions.value = open
  }

  async function decide(suggestion, state) {
    await client.patch(suggestion._id).set({ state, decidedAt: new Date().toISOString() }).commit()
    suggestions.value = suggestions.value.filter(s => s._id !== suggestion._id)
  }

  return { all, known, suggestions, fetchLibrary, decide }
}
