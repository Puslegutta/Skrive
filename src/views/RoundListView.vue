<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useRounds } from '../composables/useRounds.js'
import { getRating } from '../composables/useLocalRatings.js'
import { useLibrary } from '../composables/useLibrary.js'
import { editPath, roundName } from '../config/channels.js'
import { checkRound, count } from '../rules/index.js'
import { otherEdition } from '../rules/pairs.js'
import { plain } from '../rules/text.js'
import ChannelTabs from '../components/ChannelTabs.vue'
import RoundCard from '../components/RoundCard.vue'

const props = defineProps({ channel: { type: String, default: 'app' } })

const router = useRouter()
const { rounds, loading, error, fetchRounds, createRound, reorderRounds } = useRounds(props.channel)
const { all, known, suggestions, fetchLibrary } = useLibrary()
const LAST = `skrive-last-edited${props.channel === 'book' ? '-book' : ''}`
const SCROLL = `roundlist-scroll-${props.channel}`
const filter = ref('all')
const starFilter = ref(0)
const search = ref('')
const toFix = computed(() => new Map(rounds.value.map(r => [r._id, count(checkRound(r, { channel: props.channel, known: known.value }), 'fix')])))
const waiting = computed(() => suggestions.value.reduce((n, s) => n.set(s.roundId, (n.get(s.roundId) || 0) + 1), new Map()))
/** How far each round has come in the app and in the book. */
const editions = computed(() => new Map(rounds.value.map(r => {
  const other = otherEdition(all.value, props.channel, r)
  const [mine, theirs] = [r.status || 'draft', other ? other.status || 'draft' : null]
  return [r._id, props.channel === 'app' ? { app: mine, book: theirs } : { app: theirs, book: mine }]
})))
const done = computed(() => {
  const list = [...editions.value.values()]
  return { app: list.filter(e => e.app === 'done').length, book: list.filter(e => e.book === 'done').length, both: list.filter(e => e.app === 'done' && e.book === 'done').length }
})
/** The first question in the round that holds the words searched for. */
function findMatch(round) {
  const wanted = search.value.toLowerCase().trim().split(/\s+/)
  return (round.questions || []).find(q => {
    const text = `${plain(q.question)} ${plain(q.answer)} ${plain(q.extraInfo)}`.toLowerCase()
    return wanted.every(w => text.includes(w))
  })
}
const matches = computed(() => (search.value.trim() ? new Map(rounds.value.map(r => [r._id, findMatch(r)])) : null))
const lastEditedId = ref(null)
const dismissed = ref(false)

const reorderMode = ref(false)
const reorderList = ref([])
const reorderSaving = ref(false)
const reorderStatus = ref('')

const lastEditedRound = computed(() => {
  if (!lastEditedId.value || dismissed.value) return null
  return rounds.value.find(r => r._id === lastEditedId.value) || null
})

const filteredRounds = computed(() => {
  if (reorderMode.value) return reorderList.value
  let list = rounds.value
  if (matches.value) list = list.filter(r => matches.value.get(r._id))
  if (filter.value === 'fix') list = list.filter(r => toFix.value.get(r._id))
  else if (filter.value === 'half') list = list.filter(r => (editions.value.get(r._id).app === 'done') !== (editions.value.get(r._id).book === 'done'))
  else if (filter.value !== 'all') {
    list = list.filter(r => (r.status || 'draft') === filter.value)
  }
  if (starFilter.value > 0) {
    list = list.filter(r => getRating(r._id) === starFilter.value)
  }
  return list
})

function dismissLastEdited() {
  dismissed.value = true
  localStorage.removeItem(LAST)
}

async function handleNewRound() {
  const id = await createRound()
  router.push(editPath(props.channel, id))
}

function enterReorderMode() {
  reorderList.value = rounds.value.map((r, i) => ({ ...r, _pos: i + 1 }))
  reorderMode.value = true
  reorderStatus.value = ''
}

function exitReorderMode() {
  reorderMode.value = false
  reorderList.value = []
  reorderStatus.value = ''
}

function moveRound(index, direction) {
  const target = index + direction
  if (target < 0 || target >= reorderList.value.length) return
  const list = [...reorderList.value]
  const [moved] = list.splice(index, 1)
  list.splice(target, 0, moved)
  reorderList.value = list
}

function jumpRound(index, targetPos) {
  const pos = parseInt(targetPos, 10)
  if (isNaN(pos) || pos < 1 || pos > reorderList.value.length) return
  const targetIndex = pos - 1
  if (targetIndex === index) return
  const list = [...reorderList.value]
  const [moved] = list.splice(index, 1)
  list.splice(targetIndex, 0, moved)
  reorderList.value = list
}

async function saveReorder() {
  reorderSaving.value = true
  reorderStatus.value = 'Lagrer...'
  try {
    const orderedRounds = reorderList.value.map((r, i) => ({
      _id: r._id,
      roundNumber: i + 1,
    }))
    const changed = await reorderRounds(orderedRounds)
    reorderStatus.value = changed > 0 ? `${changed} runder oppdatert` : 'Ingen endringer'
    await fetchRounds()
    setTimeout(() => { exitReorderMode() }, 1000)
  } catch (e) {
    reorderStatus.value = `Feil: ${e.message}`
  } finally {
    reorderSaving.value = false
  }
}

const getRoundLabel = round => roundName(props.channel, round)

function getRoundPreview(round) {
  if (round.cardPitch) return round.cardPitch
  return plain(round.firstQuestion)
}

// Save scroll position continuously (debounced)
let scrollTimer
function handleScroll() {
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    sessionStorage.setItem(SCROLL, String(window.scrollY))
  }, 150)
}

onMounted(async () => {
  lastEditedId.value = localStorage.getItem(LAST)
  await Promise.all([fetchRounds(), fetchLibrary().catch(e => console.warn('Kunne ikke sammenligne rundene:', e))])

  // Restore scroll after DOM has rendered the cards
  const saved = sessionStorage.getItem(SCROLL)
  if (saved) {
    const target = parseInt(saved, 10)
    await nextTick()
    requestAnimationFrame(() => {
      window.scrollTo(0, target)
    })
  }

  window.addEventListener('scroll', handleScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
  // Final save on unmount
  sessionStorage.setItem(SCROLL, String(window.scrollY))
})
</script>
<template>
  <div class="round-list">
    <ChannelTabs :current="channel" />
    <div class="list-header">
      <h1>Runder</h1>
      <div class="header-actions">
        <button v-if="!reorderMode" class="reorder-btn" @click="enterReorderMode">Sorter</button>
        <button v-if="!reorderMode" class="new-round-btn" @click="handleNewRound">Ny runde</button>
      </div>
    </div>

    <div v-if="reorderMode" class="reorder-bar">
      <span class="reorder-label">Endre rekkefølgen</span>
      <span v-if="reorderStatus" class="reorder-status">{{ reorderStatus }}</span>
      <div class="reorder-actions">
        <button class="reorder-cancel" @click="exitReorderMode" :disabled="reorderSaving">Avbryt</button>
        <button class="reorder-save" @click="saveReorder" :disabled="reorderSaving">Lagre rekkefølge</button>
      </div>
    </div>

    <div v-if="lastEditedRound && !reorderMode" class="continue-banner">
      <router-link :to="editPath(channel, lastEditedRound._id)" class="continue-link">
        <span class="continue-label">Fortsett</span>
        <span class="continue-title">{{ getRoundLabel(lastEditedRound) }}</span>
        <span v-if="lastEditedRound.cardPitch" class="continue-pitch">{{ lastEditedRound.cardPitch }}</span>
      </router-link>
      <button class="continue-dismiss" @click="dismissLastEdited">&times;</button>
    </div>

    <input v-if="!reorderMode" v-model="search" type="search" class="search" placeholder="Søk i spørsmål og svar" aria-label="Søk i spørsmål og svar" />
    <div v-if="!reorderMode" class="filters">
      <button v-for="f in [{key:'all',label:'Alle'},{key:'draft',label:'Utkast'},{key:'inProgress',label:'Under arbeid'},{key:'review',label:'Til sjekk'},{key:'done',label:'Ferdige'},{key:'half',label:'Bare én ferdig'},{key:'fix',label:'Må rettes'}]" :key="f.key" :class="['filter-btn',{active:filter===f.key}]" @click="filter=f.key">{{ f.label }}</button>
      <span class="star-filters"><button v-for="n in 3" :key="'star'+n" :class="['filter-btn','star-filter',{active:starFilter===n}]" :aria-label="`${n} av 3 stjerner`" @click="starFilter = starFilter === n ? 0 : n">{{ '\u2605'.repeat(n) }}</button></span>
    </div>
    <p v-if="!loading && !error && !reorderMode" class="progress">Ferdig: <b>{{ done.app }}</b> i appen, <b>{{ done.book }}</b> i boka, <b>{{ done.both }}</b> begge steder</p>
    <p v-if="loading" class="status-text">Laster runder...</p>
    <p v-else-if="error" class="status-text error">{{ error }}</p>
    <template v-else>
      <div v-if="reorderMode" class="reorder-list">
        <div v-for="(round, i) in reorderList" :key="round._id" class="reorder-item">
          <span class="reorder-pos">{{ i + 1 }}</span>
          <div class="reorder-info">
            <span class="reorder-name">{{ getRoundLabel(round) }}</span>
            <span v-if="getRoundPreview(round)" class="reorder-preview">{{ getRoundPreview(round) }}</span>
          </div>
          <input
            type="number"
            inputmode="numeric"
            class="reorder-input"
            :value="i + 1"
            min="1"
            :max="reorderList.length"
            @change="jumpRound(i, $event.target.value)"
            @keydown.enter="$event.target.blur()"
            @focus="$event.target.select()"
          />
          <div class="reorder-buttons">
            <button class="reorder-arrow" :disabled="i === 0" @click="moveRound(i, -1)">&uarr;</button>
            <button class="reorder-arrow" :disabled="i === reorderList.length - 1" @click="moveRound(i, 1)">&darr;</button>
          </div>
        </div>
      </div>
      <div v-else class="rounds-grid">
        <p v-if="!filteredRounds.length" class="status-text">Ingen runder her.</p>
        <RoundCard v-for="round in filteredRounds" :key="round._id" :round="round" :channel="channel" :to-fix="toFix.get(round._id)" :suggestions="waiting.get(round._id)" :match="matches?.get(round._id)" :editions="editions.get(round._id)" />
      </div>
    </template>
  </div>
</template>
<style scoped>
.list-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-lg); }
.list-header h1 { font-size: 1.5rem; }
.header-actions { display: flex; gap: var(--space-sm); }
.new-round-btn, .reorder-btn { min-height: 44px; white-space: nowrap; }
.new-round-btn { font-family: var(--font-ui); font-size: 0.9rem; font-weight: 600; padding: 0 var(--space-lg); background: var(--color-primary); color: var(--color-bg); border-radius: var(--radius-md); }
.reorder-btn { font-family: var(--font-ui); font-size: 0.85rem; font-weight: 600; padding: var(--space-sm) var(--space-md); color: var(--color-text-muted); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.reorder-btn:hover { color: var(--color-text); border-color: var(--color-text-muted); }

.reorder-bar {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-sm) var(--space-md);
  margin-bottom: var(--space-lg); padding: var(--space-md) var(--space-lg);
  background: var(--color-bg-surface); border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}
.reorder-label { font-family: var(--font-ui); font-size: 0.85rem; font-weight: 600; }
.reorder-status { font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-muted); }
.reorder-actions { display: flex; gap: var(--space-sm); margin-left: auto; }
.reorder-cancel { font-family: var(--font-ui); font-size: 0.85rem; padding: var(--space-xs) var(--space-md); color: var(--color-text-muted); border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
.reorder-cancel:hover { color: var(--color-text); }
.reorder-save { font-family: var(--font-ui); font-size: 0.85rem; font-weight: 600; padding: var(--space-xs) var(--space-md); background: var(--color-primary); color: var(--color-bg); border-radius: var(--radius-sm); }
.reorder-save:disabled { opacity: 0.5; }

.continue-banner { display: flex; align-items: center; gap: var(--space-sm); margin-bottom: var(--space-lg); padding: var(--space-md) var(--space-lg); background: var(--color-bg-surface); border: 2px solid var(--color-transition-in); border-radius: var(--radius-md); }
.continue-link { flex: 1; display: flex; align-items: center; gap: var(--space-md); text-decoration: none; color: inherit; min-width: 0; }
.continue-label { font-family: var(--font-ui); font-size: 0.7rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--color-transition-in); white-space: nowrap; }
.continue-title { font-family: var(--font-ui); font-weight: 700; font-size: 0.95rem; white-space: nowrap; }
.continue-pitch { color: var(--color-text-secondary); font-size: 0.9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.continue-dismiss { font-size: 1.2rem; color: var(--color-text-muted); padding: var(--space-xs) var(--space-sm); opacity: 0.5; }
.continue-dismiss:hover { opacity: 1; }

.search { width: 100%; min-height: 44px; padding: 0 var(--space-md); margin-bottom: var(--space-md); font-family: var(--font-ui); font-size: 1rem; background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.search:focus { border-color: var(--color-text-muted); }
.filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); margin-bottom: var(--space-lg); }
.filter-btn { font-family: var(--font-ui); font-size: 0.85rem; min-height: 36px; padding: 0 0.7rem; border-radius: var(--radius-sm); color: var(--color-text-secondary); }
.filter-btn.active { background: var(--color-bg-elevated); color: var(--color-text); font-weight: 600; }
.star-filters { display: inline-flex; white-space: nowrap; }
.star-filter { color: var(--color-status-in-progress); letter-spacing: 1px; }
.progress { margin-bottom: var(--space-md); font-family: var(--font-ui); font-size: 0.9rem; color: var(--color-text-secondary); }
.progress b { color: var(--color-text); }
.rounds-grid { display: flex; flex-direction: column; gap: var(--space-md); }
.status-text { color: var(--color-text-muted); font-size: 0.95rem; }
.error { color: var(--color-chain-break); }

/* Reorder list */
.reorder-list { display: flex; flex-direction: column; gap: 2px; }
.reorder-item {
  display: flex; align-items: center; gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
}
.reorder-pos {
  font-family: var(--font-ui); font-weight: 700; font-size: 0.85rem;
  color: var(--color-text-muted); min-width: 2rem; text-align: center;
}
.reorder-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.reorder-name { font-family: var(--font-ui); font-weight: 600; font-size: 0.9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.reorder-preview { font-size: 0.8rem; color: var(--color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.reorder-input {
  font-family: var(--font-ui); font-size: 0.85rem; width: 3.5rem; text-align: center;
  padding: var(--space-xs); border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); background: var(--color-bg);
  color: var(--color-text);
}
.reorder-input:focus { border-color: var(--color-primary); outline: none; }
.reorder-buttons { display: flex; flex-direction: column; gap: 2px; }
.reorder-arrow {
  font-size: 0.8rem; padding: 2px 6px; line-height: 1;
  color: var(--color-text-muted); border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm); background: var(--color-bg);
}
.reorder-arrow:hover:not(:disabled) { color: var(--color-text); border-color: var(--color-border); }
.reorder-arrow:disabled { opacity: 0.25; }
</style>
