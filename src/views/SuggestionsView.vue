<script setup>
import { computed, onMounted, ref } from 'vue'
import ChannelTabs from '../components/ChannelTabs.vue'
import SuggestionCard from '../components/SuggestionCard.vue'
import { useLibrary } from '../composables/useLibrary.js'
import { useRounds } from '../composables/useRounds.js'
import { editPath, roundName } from '../config/channels.js'
import { applySuggestion } from '../rules/suggest.js'
import { plain } from '../rules/text.js'

const { all, suggestions, fetchLibrary, decide } = useLibrary()
const rounds = { app: useRounds('app'), book: useRounds('book') }
const loading = ref(true)
const busy = ref(null)
const error = ref('')
const done = ref(0)
const SHOWN = 20

const items = computed(() => suggestions.value.map(s => {
  const home = all.value.find(r => r.round._id === s.roundId)
  const at = home?.round.questions?.findIndex(q => q._key === s.questionKey) ?? -1
  return {
    s, home, at,
    question: home?.round.questions?.[at] || null,
    title: home ? `${roundName(home.channel, home.round)}, spørsmål ${at + 1}` : 'Runden finnes ikke lenger',
    next: plain(home?.round.questions?.[at + 1]?.question),
  }
}))

async function load() {
  try {
    await fetchLibrary()
  } catch (e) {
    error.value = `Fikk ikke hentet forslagene: ${e.message}`
  }
  loading.value = false
}
onMounted(load)

async function use({ home, question }, s) {
  busy.value = s._id
  error.value = ''
  try {
    const questions = home.round.questions.map(q => (q === question ? applySuggestion(q, s) : q))
    // The library was fetched a while ago, so take the newest round and change only this question in it
    const store = rounds[home.channel]
    await store.fetchRounds()
    const fresh = store.rounds.value.find(r => r._id === home.round._id)
    if (!fresh) throw new Error('Runden finnes ikke lenger.')
    const changed = questions.find(q => q._key === s.questionKey)
    await store.saveRound(fresh._id, { questions: fresh.questions.map(({ extraImage, ...q }) => (q._key === s.questionKey ? { ...q, ...pick(changed) } : q)) }, fresh._rev)
    home.round.questions = questions
    await decide(s, 'used')
    done.value++
  } catch (e) {
    error.value = `Ble ikke lagret: ${e.message}`
  }
  busy.value = null
}
const pick = ({ question, answer, options, extraInfo, transitionIn, transitionOut, source }) => ({ question, answer, options, extraInfo, transitionIn, transitionOut, source })

async function keep({ s }) {
  busy.value = s._id
  try {
    await decide(s, 'kept')
    done.value++
  } catch (e) {
    error.value = `Ble ikke lagret: ${e.message}`
  }
  busy.value = null
}
</script>

<template>
  <div>
    <ChannelTabs current="suggestions" />
    <h1>Forslag</h1>
    <p class="lead">Bruk forslaget, behold ditt eget, eller åpne runden og skriv det om. I appen får spillerne endringen neste gang de starter den.</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" class="lead">Henter forslag …</p>
    <p v-else-if="!items.length && !error" class="lead">Ingen forslag nå.</p>
    <p v-else-if="items.length" class="left" aria-live="polite">{{ items.length }} igjen<template v-if="done">, {{ done }} gått gjennom</template></p>
    <section v-for="item in items.slice(0, SHOWN)" :key="item.s._id" class="item">
      <h2>
        <router-link v-if="item.home" :to="{ path: editPath(item.home.channel, item.home.round._id), hash: `#q-${item.s.questionKey}` }">{{ item.title }}</router-link>
        <template v-else>{{ item.title }}</template>
      </h2>
      <SuggestionCard :suggestion="item.s" :question="item.question" show-before :busy="busy === item.s._id" @use="use(item, $event)" @keep="keep(item)" />
      <p v-if="item.next" class="next">Neste spørsmål: {{ item.next }}</p>
    </section>
  </div>
</template>

<style scoped>
h1 { font-size: 1.5rem; margin-bottom: var(--space-xs); }
.lead { color: var(--color-text-secondary); margin-bottom: var(--space-md); }
.left { font-family: var(--font-ui); font-size: 0.9rem; color: var(--color-text-secondary); margin-bottom: var(--space-lg); }
.error { color: var(--color-chain-break); margin-bottom: var(--space-md); }
.item { margin-bottom: var(--space-xl); }
.item h2 { font-family: var(--font-ui); font-size: 0.95rem; margin-bottom: var(--space-sm); }
.item h2 a { text-decoration: underline; text-underline-offset: 3px; color: var(--color-text); }
.next { margin-top: var(--space-sm); font-size: 0.9rem; color: var(--color-text-secondary); }
</style>
