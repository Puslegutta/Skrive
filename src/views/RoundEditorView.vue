<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, inject } from 'vue'
import { useRouter } from 'vue-router'
import { RoundChanged, useRounds } from '../composables/useRounds.js'
import { useLibrary } from '../composables/useLibrary.js'
import { findNextRoundNumber } from '../composables/useAutoNumber.js'
import { getRating, setRating } from '../composables/useLocalRatings.js'
import { draftKey } from '../composables/drafts.js'
import { CHANNELS, editPath, roundName } from '../config/channels.js'
import { checkRound, count } from '../rules/index.js'
import { fingerprint } from '../rules/fingerprint.js'
import { reviewPrompt, roundText } from '../rules/roundText.js'
import { applySuggestion } from '../rules/suggest.js'
import { linkWord } from '../rules/text.js'
import QuestionBlock from '../components/QuestionBlock.vue'
import NoteList from '../components/NoteList.vue'
import SuggestionCard from '../components/SuggestionCard.vue'
import TransitionChainLink from '../components/TransitionChainLink.vue'
import StatusBadge from '../components/StatusBadge.vue'
import ConfirmModal from '../components/ConfirmModal.vue'

const props = defineProps({
  channel: { type: String, default: 'app' },
  id: { type: String, required: true },
})
const STATUSES = ['draft', 'inProgress', 'review', 'done']
const DRAFT = draftKey(props.id)
const home = CHANNELS[props.channel]

const router = useRouter()
const { rounds, loading, error, fetchRounds, createRound, saveRound, deleteRound } = useRounds(props.channel)
const { known, suggestions, fetchLibrary, decide } = useLibrary()

const round = ref(null)
const stored = ref(null) // the round as it is in Sanity
const redraw = ref(0) // the text fields only notice new words, so a changed mark needs a fresh field
const saving = ref(false)
const saveStatus = ref('')
const clash = ref(false)
const fromDraft = ref(false)
const ideaPanelOpen = inject('ideaPanelOpen')
const toggleIdeaPanel = inject('toggleIdeaPanel')
const statusDropdownOpen = ref(false)
const confirmMessage = ref('')
const localRating = ref(getRating(props.id))
const copied = ref('')
let confirmAction = null
let decided = [] // suggestions used here, marked as used once the round is saved

const copy = value => JSON.parse(JSON.stringify(value))
const title = computed(() => (round.value ? roundName(props.channel, round.value) : ''))
const hasChanges = computed(() => !!round.value && fingerprint(round.value) !== fingerprint(stored.value))
const outdated = computed(() => fromDraft.value && round.value?._rev !== stored.value?._rev)

const checked = computed(() => checkRound(round.value || {}, { channel: props.channel, known: known.value }))
const toFix = computed(() => count(checked.value, 'fix'))
const toLook = computed(() => count(checked.value, 'look'))
const suggested = computed(() => new Map(suggestions.value.filter(s => s.roundId === props.id).map(s => [s.questionKey, s])))

let lastJump = -1
/** Goes to the next question with something to fix, or something to look at when nothing needs fixing. */
function nextNote() {
  const has = notes => notes.some(n => !toFix.value || n.level === 'fix')
  const at = checked.value.questions.map((notes, i) => (has(notes) ? i : -1)).filter(i => i >= 0)
  if (!at.length) return
  lastJump = at.find(i => i > lastJump) ?? at[0]
  goTo(round.value.questions[lastJump]._key)
}
function goTo(key) {
  document.getElementById(`q-${key}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

function ask(message, action) {
  confirmMessage.value = message
  confirmAction = action
}
function answer(yes) {
  confirmMessage.value = ''
  if (yes) confirmAction?.()
}

/** Back to what is in Sanity. */
function revert() {
  round.value = copy(stored.value)
  fromDraft.value = false
  clash.value = false
  decided = []
  redraw.value++
}

watch(round, () => {
  if (!round.value) return
  if (hasChanges.value) localStorage.setItem(DRAFT, JSON.stringify(round.value))
  else localStorage.removeItem(DRAFT)
}, { deep: true })

function updateQuestion(index, updated) {
  round.value.questions[index] = updated
}
function deleteQuestion(index) {
  ask('Slette dette spørsmålet?', () => round.value.questions.splice(index, 1))
}
function moveQuestion(index, direction) {
  const target = index + direction
  if (target < 0 || target >= round.value.questions.length) return
  const [moved] = round.value.questions.splice(index, 1)
  round.value.questions.splice(target, 0, moved)
}
function addQuestion() {
  round.value.questions = [...(round.value.questions || []), {
    _key: Math.random().toString(36).slice(2, 10), question: [], answer: [], options: [],
  }]
}

function useSuggestion(index, suggestion) {
  round.value.questions[index] = applySuggestion(round.value.questions[index], suggestion)
  decided.push(suggestion)
  redraw.value++
}
const isUsed = suggestion => decided.some(s => s._id === suggestion._id)
async function keepMine(suggestion) {
  try {
    await decide(suggestion, 'kept')
  } catch (e) {
    saveStatus.value = `Ble ikke lagret: ${e.message}`
  }
}

function setStatus(status) {
  statusDropdownOpen.value = false
  round.value.status = status
  if (status === 'done' && !round.value.roundNumber) round.value.roundNumber = findNextRoundNumber(rounds.value)
}
function toggleRating(n) {
  localRating.value = localRating.value === n ? 0 : n
  setRating(props.id, localRating.value)
}

async function copyText(text, name) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = name
    setTimeout(() => { copied.value = '' }, 2000)
  } catch {
    saveStatus.value = 'Fikk ikke kopiert'
  }
}

/** The questions as they are saved, without empty fields. */
const questionsToSave = () => (round.value.questions || []).map(q => ({
  _key: q._key,
  question: q.question,
  answer: q.answer,
  options: (q.options || []).filter(Boolean),
  transitionIn: q.transitionIn || undefined,
  transitionOut: q.transitionOut || undefined,
  extraInfo: q.extraInfo || undefined,
  source: q.source || undefined,
  checkedAt: q.checkedAt || undefined,
  origin: q.origin || undefined,
  shouldHaveImage: q.shouldHaveImage || false,
  imageNote: q.imageNote || undefined,
}))

async function handleSave({ overwrite = false } = {}) {
  if (!round.value || saving.value) return
  saving.value = true
  saveStatus.value = 'Lagrer …'
  // What is written while the save is on its way is not part of it
  const sent = copy(round.value)
  try {
    const rev = await saveRound(props.id, {
      status: sent.status,
      roundNumber: sent.roundNumber,
      cardPitch: sent.cardPitch || null,
      note: sent.note || null,
      questions: questionsToSave(),
    }, overwrite ? undefined : sent._rev)
    round.value._rev = rev
    stored.value = { ...sent, _rev: rev }
    clash.value = false
    fromDraft.value = false
    if (!hasChanges.value) localStorage.removeItem(DRAFT)
    localStorage.setItem(`skrive-last-edited${props.channel === 'book' ? '-book' : ''}`, props.id)
    const used = decided
    decided = []
    for (const s of used) await decide(s, 'used')
    saveStatus.value = 'Lagret'
    setTimeout(() => { if (saveStatus.value === 'Lagret') saveStatus.value = '' }, 2000)
  } catch (e) {
    clash.value = e instanceof RoundChanged
    saveStatus.value = clash.value ? 'Ikke lagret' : `Ikke lagret: ${e.message}`
  } finally {
    saving.value = false
  }
}

async function fetchOther() {
  await fetchRounds()
  stored.value = rounds.value.find(r => r._id === props.id) || null
  if (stored.value) revert()
  saveStatus.value = ''
}

function handleDelete() {
  ask(`Slette ${title.value.toLowerCase()} for godt?`, async () => {
    try {
      await deleteRound(props.id)
      localStorage.removeItem(DRAFT)
      router.push(home.path)
    } catch (e) {
      saveStatus.value = `Ble ikke slettet: ${e.message}`
    }
  })
}

/** Starts a round for the book from this one. The checks then say which questions need a new angle. */
async function makeBookRound() {
  const id = await createRoundInBook({
    note: `Laget av ${title.value.toLowerCase()} i appen`,
    questions: questionsToSave().map(({ options, shouldHaveImage, imageNote, ...q }) => ({ _type: 'roundQuestion', ...q, origin: `${props.id}:${q._key}` })),
  })
  router.push(editPath('book', id))
}
const { createRound: createRoundInBook } = props.channel === 'app' ? useRounds('book') : { createRound }

function handleBack() {
  if (window.history.state?.back) router.back()
  else router.push(home.path)
}
function handleKeydown(e) {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault()
    handleSave()
  }
}

const headerHidden = ref(false)
let lastScrollY = 0
function handleScroll() {
  const y = window.scrollY
  headerHidden.value = y > lastScrollY && y > 60
  lastScrollY = y
}
function handleClickOutside(e) {
  if (statusDropdownOpen.value && !e.target.closest('.status-dropdown-mobile')) statusDropdownOpen.value = false
}

onMounted(async () => {
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('scroll', handleScroll, { passive: true })
  await Promise.all([fetchRounds(), fetchLibrary().catch(e => console.warn('Kunne ikke sammenligne rundene:', e))])
  stored.value = rounds.value.find(r => r._id === props.id) || null
  if (!stored.value) return
  const draft = localStorage.getItem(DRAFT)
  fromDraft.value = !!draft
  round.value = draft ? JSON.parse(draft) : copy(stored.value)
  await nextTick()
  if (location.hash.startsWith('#q-')) setTimeout(() => goTo(location.hash.slice(3)), 100)
  else window.scrollTo(0, 0)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('scroll', handleScroll)
  document.removeEventListener('click', handleClickOutside)
})
</script>

<template>
  <div v-if="loading && !round" class="editor-status">Laster …</div>
  <div v-else-if="error && !round" class="editor-status editor-error">{{ error }}</div>
  <div v-else-if="!round" class="editor-status">Fant ikke runden.</div>
  <div v-else>
    <div class="round-editor">
      <div class="editor-top" :class="{ 'header-hidden': headerHidden }">
        <a :href="home.path" class="back-link" @click.prevent="handleBack">&larr; {{ channel === 'book' ? 'Boka' : 'Appen' }}</a>
        <button :class="['idea-toggle', { active: ideaPanelOpen }]" @click="toggleIdeaPanel()">Idebank</button>
      </div>

      <h1 class="editor-title">{{ title }}</h1>

      <div v-if="clash || outdated" class="banner" role="alert">
        <p>Runden er endret et annet sted siden du begynte. Velg hvilken som skal gjelde.</p>
        <div class="banner-actions">
          <button @click="fetchOther">Hent den andre</button>
          <button @click="handleSave({ overwrite: true })">Lagre min</button>
        </div>
      </div>
      <div v-else-if="fromDraft && hasChanges" class="banner">
        <p>Dette er endringer du ikke har lagret ennå.</p>
        <div class="banner-actions"><button @click="revert">Forkast dem</button></div>
      </div>

      <div class="status-row">
        <div class="status-dropdown-mobile">
          <button class="status-dropdown-trigger" :aria-expanded="statusDropdownOpen" @click="statusDropdownOpen = !statusDropdownOpen">
            <StatusBadge :status="round.status || 'draft'" />
            <span class="dropdown-caret">&#9662;</span>
          </button>
          <div v-if="statusDropdownOpen" class="status-dropdown-menu">
            <button v-for="s in STATUSES" :key="s" :class="['status-btn', { active: (round.status || 'draft') === s }]" @click="setStatus(s)">
              <StatusBadge :status="s" />
            </button>
          </div>
        </div>
        <div class="status-row-desktop">
          <button v-for="s in STATUSES" :key="s" :class="['status-btn', { active: (round.status || 'draft') === s }]" @click="setStatus(s)">
            <StatusBadge :status="s" />
          </button>
        </div>
        <span class="rating-divider"></span>
        <button v-for="n in 3" :key="n" class="rating-btn" :aria-label="`${n} av 3 stjerner`" :aria-pressed="n <= localRating" @click="toggleRating(n)">{{ n <= localRating ? '\u2605' : '\u2606' }}</button>
      </div>

      <div class="meta-fields">
        <div class="meta-field">
          <label for="pitch">Kortpitch</label>
          <input id="pitch" v-model="round.cardPitch" placeholder="Kort beskrivelse av runden" class="meta-input" />
        </div>
        <div class="meta-field">
          <label for="note">Notat</label>
          <textarea id="note" v-model="round.note" placeholder="Bare for deg" rows="2" class="meta-input meta-textarea" />
        </div>
      </div>

      <div class="overview">
        <button v-if="toFix || toLook" class="overview-btn" @click="nextNote">
          <span><b v-if="toFix">{{ toFix }} må rettes</b><template v-if="toFix && toLook">, </template><template v-if="toLook">{{ toLook }} å se på</template></span>
          <span class="overview-next">Gå til neste</span>
        </button>
        <p v-else class="overview-ok">Ingenting å rette.</p>
        <NoteList :notes="checked.round" />
      </div>

      <div class="questions-flow">
        <template v-for="(q, i) in round.questions" :key="q._key">
          <TransitionChainLink v-if="i > 0" :out-word="linkWord(round.questions[i - 1], 'transitionOut')" :in-word="linkWord(q, 'transitionIn')" />
          <div :id="`q-${q._key}`" class="question-anchor">
            <QuestionBlock :key="redraw" :question="q" :index="i" :channel="channel" :is-first="i === 0" :is-last="i === round.questions.length - 1" @update="updateQuestion(i, $event)" @delete="deleteQuestion(i)" @move-up="moveQuestion(i, -1)" @move-down="moveQuestion(i, 1)">
              <NoteList :notes="checked.questions[i] || []" />
              <SuggestionCard v-if="suggested.get(q._key) && !isUsed(suggested.get(q._key))" :key="suggested.get(q._key)._id" :suggestion="suggested.get(q._key)" :question="q" @use="useSuggestion(i, $event)" @keep="keepMine(suggested.get(q._key))" />
            </QuestionBlock>
          </div>
        </template>
      </div>

      <button v-if="(round.questions || []).length < 10" class="add-question-btn" @click="addQuestion">Legg til spørsmål</button>

      <div class="round-tools">
        <button @click="copyText(reviewPrompt(round, channel), 'ai')">{{ copied === 'ai' ? 'Kopiert' : 'Kopier til AI-sjekk' }}</button>
        <button @click="copyText(roundText(round, channel), 'text')">{{ copied === 'text' ? 'Kopiert' : 'Kopier som tekst' }}</button>
        <button v-if="channel === 'app'" @click="ask('Lage et utkast til boka av denne runden?', makeBookRound)">Lag bokrunde av denne</button>
        <button class="danger" @click="handleDelete">Slett runden</button>
      </div>
    </div>

    <div class="save-bar">
      <span class="save-status" role="status">{{ saveStatus || (hasChanges ? 'Ikke lagret' : '') }}</span>
      <button v-if="hasChanges" class="revert-btn" @click="ask('Forkaste alle endringer siden sist du lagret?', revert)">Angre alt</button>
      <button class="save-btn" :disabled="saving || !hasChanges" @click="handleSave()">Lagre</button>
    </div>

    <ConfirmModal v-if="confirmMessage" :message="confirmMessage" @confirm="answer(true)" @cancel="answer(false)" />
  </div>
</template>

<style scoped>
.editor-status { padding: var(--space-2xl); color: var(--color-text-muted); font-size: 1.1rem; }
.editor-error { color: var(--color-chain-break); }

.round-editor { max-width: 720px; margin: 0 auto; padding: var(--space-lg) var(--space-md) 6rem; }

.editor-top {
  display: flex; align-items: center; justify-content: space-between;
  position: sticky; top: calc(var(--app-header-height, 2.5rem) - 1px); z-index: 15;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-border-subtle);
  margin: calc(-1 * var(--space-lg)) calc(-1 * var(--space-md)) var(--space-lg); padding: var(--space-sm) var(--space-md);
  transition: transform 0.25s ease;
}
.editor-top.header-hidden {
  transform: translateY(-100%);
}
.back-link { font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-muted); }
.back-link:hover { color: var(--color-text); }
.idea-toggle {
  font-family: var(--font-ui);
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--color-text-muted);
  padding: var(--space-xs) var(--space-sm);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}
.idea-toggle:hover { color: var(--color-text); border-color: var(--color-text-muted); }
.idea-toggle.active { color: var(--color-primary); border-color: var(--color-primary); }

.editor-title { font-size: 1.8rem; margin-bottom: var(--space-md); }

.status-row { display: flex; gap: var(--space-sm); margin-bottom: var(--space-lg); }
.status-btn { padding: 2px; border-radius: var(--radius-sm); opacity: 0.4; transition: opacity 0.15s; }
.status-btn.active { opacity: 1; }
.status-btn:hover { opacity: 0.8; }
.rating-divider { width: 1px; height: 1.2rem; background: var(--color-border-subtle); margin: 0 var(--space-xs); }
.rating-btn { font-size: 1.1rem; color: var(--color-status-in-progress); padding: 2px; }

/* Status dropdown - mobile */
.status-dropdown-mobile { display: none; position: relative; }
.status-dropdown-trigger {
  display: flex; align-items: center; gap: var(--space-xs);
  padding: 2px; border-radius: var(--radius-sm);
}
.dropdown-caret { font-size: 0.6rem; color: var(--color-text-muted); }
.status-dropdown-menu {
  position: absolute; top: 100%; left: 0; z-index: 20;
  display: flex; flex-direction: column; gap: 2px;
  padding: var(--space-xs);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
  margin-top: var(--space-xs);
}
.status-dropdown-menu .status-btn { opacity: 0.6; padding: var(--space-xs) var(--space-sm); }
.status-dropdown-menu .status-btn.active { opacity: 1; }
.status-dropdown-menu .status-btn:hover { opacity: 1; }
.status-row-desktop { display: flex; gap: var(--space-sm); }

.meta-fields { display: flex; flex-direction: column; gap: var(--space-md); margin-bottom: var(--space-xl); padding-bottom: var(--space-xl); border-bottom: 1px solid var(--color-border-subtle); }
.meta-field { display: flex; flex-direction: column; gap: var(--space-xs); }
.meta-field label { font-family: var(--font-ui); font-size: 0.8rem; font-weight: 600; color: var(--color-text-muted); }
.meta-input { font-size: 1rem; padding: var(--space-xs) 0; border-bottom: 1px solid var(--color-border-subtle); }
.meta-input:focus { border-bottom-color: var(--color-border); }
.meta-textarea { resize: vertical; min-height: 2.5rem; }
.questions-flow { margin-bottom: var(--space-lg); }
.add-question-btn { font-family: var(--font-ui); font-size: 0.9rem; font-weight: 600; color: var(--color-text-muted); padding: var(--space-md) 0; width: 100%; text-align: center; border: 1px dashed var(--color-border); border-radius: var(--radius-md); margin-bottom: var(--space-xl); }
.add-question-btn:hover { color: var(--color-text); border-color: var(--color-text-muted); }

.question-anchor { scroll-margin-top: calc(var(--app-header-height, 48px) + 1rem); }

.banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-sm) var(--space-md); padding: var(--space-md); margin-bottom: var(--space-lg); background: var(--color-bg-elevated); border: 1px solid var(--color-status-in-progress); border-radius: var(--radius-md); font-family: var(--font-ui); font-size: 0.9rem; }
.banner-actions { display: flex; gap: var(--space-sm); }
.banner button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; font-weight: 600; border: 1px solid var(--color-border); border-radius: var(--radius-md); }

.overview { display: flex; flex-direction: column; gap: var(--space-sm); font-family: var(--font-ui); font-size: 0.9rem; }
.overview-btn { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); min-height: 44px; width: 100%; padding: 0 var(--space-md); text-align: left; font-size: 0.9rem; background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.overview-next { color: var(--color-text-secondary); text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
.overview-ok { color: var(--color-text-secondary); }

.round-tools { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--space-sm); padding-top: var(--space-lg); border-top: 1px solid var(--color-border-subtle); }
.round-tools button { min-height: 44px; font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); color: var(--color-text-secondary); }
.round-tools .danger { color: var(--color-chain-break); }

.save-bar { position: fixed; bottom: 0; left: 0; right: 0; z-index: 20; display: flex; align-items: center; justify-content: flex-end; gap: var(--space-sm); padding: var(--space-sm) max(var(--space-md), calc(50vw - 360px + var(--space-md))) calc(var(--space-sm) + env(safe-area-inset-bottom)); background: var(--color-bg-elevated); border-top: 1px solid var(--color-border); }
.save-status { flex: 1; min-width: 0; font-family: var(--font-ui); font-size: 0.85rem; line-height: 1.3; color: var(--color-text-secondary); }
.save-btn, .revert-btn { min-height: 44px; font-size: 0.95rem; border-radius: var(--radius-md); white-space: nowrap; }
.save-btn { padding: 0 var(--space-xl); font-weight: 600; background: var(--color-primary); color: var(--color-bg); }
.save-btn:hover { background: var(--color-primary-hover); }
.save-btn:disabled { opacity: 0.45; cursor: default; }
.revert-btn { padding: 0 var(--space-md); color: var(--color-text-secondary); border: 1px solid var(--color-border); }

@media (max-width: 640px) {
  .round-editor { padding: 0 0 6rem; }
  .editor-top { margin-top: calc(-1 * var(--space-md)); }
  .status-dropdown-mobile { display: block; }
  .status-row-desktop { display: none; }
}
</style>
