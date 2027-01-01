<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, inject } from 'vue'
import { useRouter } from 'vue-router'
import { RoundChanged, useRounds } from '../composables/useRounds.js'
import { useLibrary } from '../composables/useLibrary.js'
import { doing, useClaude } from '../composables/useClaude.js'
import { findNextRoundNumber } from '../composables/useAutoNumber.js'
import { getRating, setRating } from '../composables/useLocalRatings.js'
import { draftKey } from '../composables/drafts.js'
import { keepChat } from '../composables/chats.js'
import { CHANNELS, editPath, roundName } from '../config/channels.js'
import { checkRound, count } from '../rules/index.js'
import { contentOf } from '../rules/content.js'
import { reviewPrompt, roundText } from '../rules/roundText.js'
import { applySuggestion, changes, textsOf } from '../rules/suggest.js'
import { findUsed, makeLookup, usedAnswers } from '../rules/used.js'
import { carryOver, otherEdition } from '../rules/pairs.js'
import { plain } from '../rules/text.js'
import { STATUSES } from '../config/statuses.js'
import { askerCounts } from '../config/askers.js'
import QuestionBlock from '../components/QuestionBlock.vue'
import NoteList from '../components/NoteList.vue'
import HelpPanel from '../components/HelpPanel.vue'
import HistoryList from '../components/HistoryList.vue'
import SuggestionCard from '../components/SuggestionCard.vue'
import LinkPicker from '../components/LinkPicker.vue'
import EditionStatus from '../components/EditionStatus.vue'
import AppPreview from '../components/AppPreview.vue'
import BookPreview from '../components/BookPreview.vue'
import ChatPanel from '../components/ChatPanel.vue'
import UsedPanel from '../components/UsedPanel.vue'
import ConfirmModal from '../components/ConfirmModal.vue'

const props = defineProps({
  channel: { type: String, default: 'app' },
  id: { type: String, required: true },
})
const DRAFT = draftKey(props.id)
const HELPED = `skrive-help-${props.id}`
const home = CHANNELS[props.channel]

const router = useRouter()
const { rounds, loading, error, fetchRounds, createRound, saveRound, deleteRound } = useRounds(props.channel)
const { all, known, suggestions, fetchLibrary, decide, remember, fetchHistory } = useLibrary()

const round = ref(null)
const stored = ref(null) // the round as it is in Sanity
const redraw = ref(0) // the text fields only notice new words, so a changed mark needs a fresh field
const saving = ref(false)
const saveStatus = ref('')
const clash = ref(false)
const fromDraft = ref(false)
const ideaPanelOpen = inject('ideaPanelOpen')
const toggleIdeaPanel = inject('toggleIdeaPanel')
const confirmMessage = ref('')
const localRating = ref(getRating(props.id))
const copied = ref('')
const openKey = ref(null) // the question being written
const openLink = ref(null) // the question whose link in is being chosen
const looking = ref(false) // a phone shows either the writing or the preview
const shown = ref(props.channel) // which preview: app or book
const side = ref('see') // what stands beside the writing: the preview, what is used before, or the chat
const chatting = computed(() => side.value === 'chat')
const at = ref(0) // the question the preview stands on
const chatOpened = ref(false)
watch(chatting, on => { if (on) chatOpened.value = true })
const fits = ref(null) // corrections that suit the other edition too
let confirmAction = null
const decided = ref([]) // [{ suggestion, before }] used here, written down once the round is saved
const history = ref([]) // help that is saved
const lately = ref([]) // what was chosen lately, so Claude can learn from it

const copy = value => JSON.parse(JSON.stringify(value))
const title = computed(() => (round.value ? roundName(props.channel, round.value) : ''))
const askers = computed(() => askerCounts(round.value?.questions))
const hasChanges = computed(() => !!round.value && contentOf(round.value) !== contentOf(stored.value))
/** The same round in the other place, if it is made. */
const other = computed(() => otherEdition(all.value, props.channel, stored.value))
const otherChannel = props.channel === 'app' ? 'book' : 'app'
const editions = computed(() => ['app', 'book'].map(channel => {
  const mine = channel === props.channel
  const it = mine ? round.value : other.value
  return { channel, mine, label: CHANNELS[channel].label, status: it ? it.status || 'draft' : null, to: !mine && it ? editPath(channel, it._id) : null }
}))
/** The book preview of an app round shows the book edition when there is one. */
const bookRound = computed(() => (props.channel === 'app' && other.value ? other.value : round.value))
const outdated = computed(() => fromDraft.value && round.value?._rev !== stored.value?._rev)

const checked = computed(() => checkRound(round.value || {}, { channel: props.channel, known: known.value }))
const toFix = computed(() => count(checked.value, 'fix'))
const toLook = computed(() => count(checked.value, 'look'))
const suggested = computed(() => new Map(suggestions.value.filter(s => s.roundId === props.id).map(s => [s.questionKey, s])))

let lastJump = -1
/** Goes to the next question with something to fix, or something to look at when nothing needs fixing. */
function nextNote() {
  const has = notes => notes.some(n => !toFix.value || n.level === 'fix')
  const places = checked.value.questions.map((notes, i) => (has(notes) ? i : -1)).filter(i => i >= 0)
  if (!places.length) return
  lastJump = places.find(i => i > lastJump) ?? places[0]
  openQuestion(round.value.questions[lastJump]._key)
}
async function goTo(key) {
  await nextTick()
  document.getElementById(`q-${key}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
const linkAt = computed(() => (openLink.value ? placeOf(openLink.value) : 0))
const placeOf = key => round.value.questions.findIndex(q => q._key === key)
function openQuestion(key) {
  openKey.value = key
  openLink.value = null
  at.value = Math.max(0, placeOf(key))
  goTo(key)
}
function toggleQuestion(key) {
  if (openKey.value === key) openKey.value = null
  else openQuestion(key)
}
/** Choosing a link shows it in the preview at once. */
function toggleLink(i) {
  const key = round.value.questions[i]._key
  openLink.value = openLink.value === key ? null : key
  openKey.value = null
  if (openLink.value) at.value = props.channel === 'book' ? i : i - 1
}
/** From the preview to the place where the link is chosen. */
async function editLink(i) {
  if (shown.value === 'book' && bookRound.value !== round.value) return router.push({ path: editPath('book', other.value._id), hash: `#q-${other.value.questions[i]?._key}` })
  looking.value = false
  openKey.value = null
  openLink.value = round.value.questions[i]._key
  goTo(openLink.value)
}
/** The writing follows the preview: the question on the phone is the one that is marked, or open when one already is. */
function follow(i) {
  at.value = i
  const key = round.value.questions[i]?._key
  if (looking.value || !key) return
  openLink.value = null
  if (openKey.value) openKey.value = key
  goTo(key)
}
/** From the preview to writing on a question. */
function write(i) {
  if (shown.value === 'book' && bookRound.value !== round.value) return editLink(i)
  looking.value = false
  openQuestion(round.value.questions[i]._key)
}
async function look(on) {
  looking.value = on
  await nextTick()
  if (on) window.scrollTo(0, 0)
  else if (openKey.value || openLink.value) goTo(openKey.value || openLink.value)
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
  decided.value = []
  redraw.value++
}

watch(round, () => {
  if (!round.value) return
  if (hasChanges.value) localStorage.setItem(DRAFT, JSON.stringify(round.value))
  else localStorage.removeItem(DRAFT)
}, { deep: true })

function updateQuestion(index, updated, fresh = false) {
  round.value.questions[index] = updated
  if (fresh) redraw.value++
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
  const _key = Math.random().toString(36).slice(2, 10)
  round.value.questions = [...(round.value.questions || []), { _key, question: [], answer: [], options: [] }]
  openQuestion(_key)
}

function useSuggestion(index, suggestion) {
  const question = round.value.questions[index]
  decided.value.push({ suggestion, before: textsOf(question), key: question._key, id: `${Date.now()}` })
  round.value.questions[index] = applySuggestion(question, suggestion)
  redraw.value++
}
/** From the chat: into the question it is about, or as a new one at the end. */
function useFromChat({ key, suggestion, done }) {
  if (!key) {
    key = Math.random().toString(36).slice(2, 10)
    round.value.questions = [...(round.value.questions || []), { _key: key, question: [], answer: [], options: [] }]
    done(key)
  }
  if (placeOf(key) >= 0) useSuggestion(placeOf(key), suggestion)
}
function showFromChat(key) {
  looking.value = false
  openQuestion(key)
}
function openChat() {
  side.value = 'chat'
  if (matchMedia('(max-width: 1099px)').matches) look(true)
}
const isUsed = suggestion => decided.value.some(d => d.suggestion._id === suggestion._id)
watch(decided, list => {
  if (list.length) localStorage.setItem(HELPED, JSON.stringify(list))
  else localStorage.removeItem(HELPED)
}, { deep: true })

/** The notes a question would get with a change, that it does not have now. */
const troubleAt = index => next => {
  const questions = [...(round.value.questions || [])]
  questions[index] = next
  const had = new Set((checked.value.questions[index] || []).map(n => n.text))
  return checkRound({ ...round.value, questions }, { channel: props.channel, known: known.value }).questions[index].filter(n => !had.has(n.text))
}

/** Everything that is asked, in all the rounds. */
const lookup = computed(() => makeLookup(all.value))
function seeUsed() {
  side.value = 'used'
  fetchLibrary().catch(e => console.warn('Kunne ikke hente rundene på nytt:', e))
}
/** What is used before, for the tasks that make something new: all the answers, and the questions that lie closest. */
function usedFor(index, { talk, ask: task }) {
  if (!talk && task !== 'apart' && task !== 'link') return {}
  const mine = round.value.questions?.[index]
  const near = (text, needAll) => (text ? findUsed(lookup.value, text, { needAll }).filter(e => e.id !== props.id) : [])
  const hits = [...near(plain(mine?.answer), true).slice(0, 5), ...near(talk?.at(-1)?.text, false).slice(0, 15)]
  return { used: usedAnswers(lookup.value, props.id), hits: [...new Map(hits.map(e => [e.where, e])).values()].map(({ where, question, answer: text }) => ({ where, question, answer: text })) }
}

/** What Claude gets to know: this round in both places, some finished questions, what is used before, and what was chosen lately. */
const requestFor = index => asked => {
  const plainly = value => JSON.parse(JSON.stringify(value))
  const finished = all.value.filter(r => r.channel === props.channel && r.round.status === 'done' && r.round._id !== props.id)
  const tone = finished.flatMap(r => (r.round.questions || []).map(q => textsOf(q).question)).filter(Boolean)
  const used = lately.value.filter(s => s.state === 'used' && s.final?.question && s.final.question !== s.before?.question)
  return plainly({
    channel: props.channel,
    number: index == null ? undefined : index + 1,
    questions: (round.value.questions || []).map((q, i) => ({ ...textsOf(q), notes: (checked.value.questions[i] || []).map(n => n.text) })),
    ...asked,
    ...usedFor(index, asked),
    other: other.value?.questions?.map(q => ({ question: plain(q.question), answer: plain(q.answer) })),
    tone: tone.filter((_, i) => i % Math.max(1, Math.floor(tone.length / 15)) === 0).slice(0, 15),
    taste: {
      used: used.slice(0, 8).map(s => ({ before: s.before.question, suggested: s.question, became: s.final.question })),
      kept: lately.value.filter(s => s.state === 'kept' && s.question && s.before).slice(0, 6).map(s => ({ before: s.before.question, suggested: s.question })),
    },
  })
}

const { available: hasClaude, asking: reading, error: readError, soFar, check: findClaude, ask: askClaude, cancel: stopClaude } = useClaude()
findClaude()
const found = ref({}) // what Claude suggested when it read the whole round, by question
const said = ref('')
async function readRound() {
  said.value = ''
  const keys = round.value.questions.map(q => q._key)
  const answer = await askClaude(requestFor(null)({ earlier: [] }))
  if (!answer) return
  found.value = Object.fromEntries(answer.suggestions.filter(s => keys[s.number - 1]).map(s => [keys[s.number - 1], { ...s, by: 'claude', asked: 'Gjennomgang' }]))
  const n = Object.keys(found.value).length
  said.value = answer.message || (n ? '' : 'Ingenting å foreslå. Runden er god som den er.')
  if (n) nextFound()
}
const foundKeys = computed(() => round.value.questions.map(q => q._key).filter(key => found.value[key]))
function nextFound() {
  const now = placeOf(openKey.value)
  openQuestion(foundKeys.value.find(key => placeOf(key) > now) || foundKeys.value[0])
}
function dropFound(key) {
  const { [key]: gone, ...rest } = found.value
  found.value = rest
}

const log = computed(() => [
  ...decided.value.map(d => ({ ...d.suggestion, _id: d.id, before: d.before, final: textsOf(round.value.questions.find(q => q._key === d.key)), questionKey: d.key, unsaved: d })).reverse(),
  ...history.value.map(h => ({ ...h, saved: true })),
])
/** Puts the texts back as they were before the help. */
function restore(entry) {
  const index = placeOf(entry.questionKey)
  if (index < 0) return
  const back = Object.fromEntries(changes(entry.final || entry, entry.before).map(c => [c.field, entry.before[c.field]]))
  round.value.questions[index] = applySuggestion(round.value.questions[index], back)
  if (entry.unsaved) decided.value = decided.value.filter(d => d.id !== entry._id)
  redraw.value++
  openQuestion(entry.questionKey)
}
/** Writes down what the help changed. The round is saved already, so a failure here must not look like a failed save. */
async function rememberHelp(used, sent) {
  for (const { suggestion, before, key } of used) {
    const question = sent.questions.find(q => q._key === key)
    const final = textsOf(question)
    try {
      if (suggestion._id) await decide(suggestion, 'used', final)
      else if (question && changes(before, final).length) {
        const { by, asked, reason, question: text, answer: newAnswer, options, extraInfo } = suggestion
        await remember(JSON.parse(JSON.stringify({ by, asked, reason, question: text, answer: newAnswer, options, extraInfo, before, final, roundId: props.id, questionKey: key })))
      }
    } catch (e) {
      console.warn('Loggen ble ikke skrevet:', e)
    }
  }
  if (used.length) await readHistory()
}
async function readHistory() {
  try {
    const { here, lately: recent } = await fetchHistory(props.id)
    history.value = here || []
    lately.value = recent || []
  } catch (e) {
    console.warn('Kunne ikke hente loggen:', e)
  }
}
async function keepMine(suggestion) {
  try {
    await decide(suggestion, 'kept')
  } catch (e) {
    saveStatus.value = `Ble ikke lagret: ${e.message}`
  }
}

function setStatus(status) {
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
  asker: q.asker || undefined,
  transitionIn: q.transitionIn || undefined,
  transitionOut: q.transitionOut || undefined,
  extraInfo: q.extraInfo || undefined,
  source: q.source || undefined,
  checkedAt: q.checkedAt || undefined,
  origin: q.origin || undefined,
  gap: q.gap ?? undefined,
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
    const before = stored.value
    round.value._rev = rev
    stored.value = { ...sent, _rev: rev }
    clash.value = false
    fromDraft.value = false
    if (!hasChanges.value) localStorage.removeItem(DRAFT)
    localStorage.setItem(`skrive-last-edited${props.channel === 'book' ? '-book' : ''}`, props.id)
    const used = [...decided.value]
    await rememberHelp(used, sent)
    decided.value = decided.value.filter(d => !used.some(u => u.id === d.id))
    const carried = other.value && carryOver(before, sent, other.value, props.channel)
    fits.value = carried?.changed.length ? { before, sent, count: carried.changed.length } : null
    saveStatus.value = 'Lagret'
    setTimeout(() => { if (saveStatus.value === 'Lagret') saveStatus.value = '' }, 2000)
  } catch (e) {
    clash.value = e instanceof RoundChanged
    saveStatus.value = clash.value ? 'Ikke lagret' : `Ikke lagret: ${e.message}`
  } finally {
    saving.value = false
  }
}

/** Makes the same corrections in the other edition, on top of what is there now. */
async function carry() {
  const { before, sent } = fits.value
  saving.value = true
  try {
    await fetchLibrary()
    const { questions, changed } = carryOver(before, sent, other.value, props.channel)
    if (changed.length) await saveOther(other.value._id, { questions }, other.value._rev)
    await fetchLibrary()
    fits.value = null
    saveStatus.value = `Rettet i ${otherChannel === 'book' ? 'boka' : 'appen'} også`
    setTimeout(() => { if (saveStatus.value.startsWith('Rettet i')) saveStatus.value = '' }, 3000)
  } catch (e) {
    saveStatus.value = `Ikke rettet: ${e.message}`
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
      keepChat(props.id, [])
      router.push(home.path)
    } catch (e) {
      saveStatus.value = `Ble ikke slettet: ${e.message}`
    }
  })
}

function makeOther() {
  if (props.channel === 'app') ask(`Lage et utkast til boka av ${title.value.toLowerCase()}?`, makeBookRound)
}

/** Starts a round for the book from this one. The checks then say which questions need a new angle. */
async function makeBookRound() {
  const id = await createRoundInBook({
    note: `Laget av ${title.value.toLowerCase()} i appen`,
    appRound: props.id,
    ...(round.value.roundNumber && { roundNumber: round.value.roundNumber }),
    questions: questionsToSave().map(({ options, asker, shouldHaveImage, imageNote, ...q }) => ({ _type: 'roundQuestion', ...q, origin: `${props.id}:${q._key}` })),
  })
  router.push(editPath('book', id))
}
const { createRound: createRoundInBook, saveRound: saveOther } = useRounds(otherChannel)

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
onMounted(async () => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('scroll', handleScroll, { passive: true })
  await Promise.all([fetchRounds(), fetchLibrary().catch(e => console.warn('Kunne ikke sammenligne rundene:', e))])
  stored.value = rounds.value.find(r => r._id === props.id) || null
  if (!stored.value) return
  const draft = localStorage.getItem(DRAFT)
  fromDraft.value = !!draft
  round.value = draft ? JSON.parse(draft) : copy(stored.value)
  if (draft) decided.value = JSON.parse(localStorage.getItem(HELPED) || '[]')
  else localStorage.removeItem(HELPED)
  readHistory()
  await nextTick()
  if (location.hash.startsWith('#q-')) setTimeout(() => openQuestion(location.hash.slice(3)), 100)
  else window.scrollTo(0, 0)
})
onBeforeUnmount(() => {
  stopClaude()
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('scroll', handleScroll)
})
</script>

<template>
  <div v-if="loading && !round" class="editor-status">Laster …</div>
  <div v-else-if="error && !round" class="editor-status editor-error">{{ error }}</div>
  <div v-else-if="!round" class="editor-status">Fant ikke runden.</div>
  <div v-else :class="['workbench', { looking }]">
    <div class="round-editor">
      <div class="editor-top" :class="{ 'header-hidden': headerHidden }">
        <a :href="home.path" class="back-link" @click.prevent="handleBack">&larr; {{ channel === 'book' ? 'Boka' : 'Appen' }}</a>
        <button :class="['idea-toggle', { active: ideaPanelOpen }]" @click="toggleIdeaPanel()">Idebank</button>
      </div>

      <h1 class="editor-title">{{ title }}</h1>

      <nav class="editions" aria-label="Runden i app og bok">
        <component :is="e.to ? 'router-link' : e.mine ? 'span' : 'button'" v-for="e in editions" :key="e.channel" :to="e.to || undefined" :class="['edition-tab', { mine: e.mine }]" :aria-current="e.mine ? 'page' : undefined" @click="!e.mine && !e.to && makeOther()">
          <EditionStatus :label="e.label" :status="e.status" :missing="e.channel === 'book' ? 'Lag bokutgave' : 'Bare i boka'" />
        </component>
      </nav>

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
        <label class="status-pick">Status i {{ channel === 'book' ? 'boka' : 'appen' }}
          <span class="select"><select :value="round.status || 'draft'" @change="setStatus($event.target.value)">
            <option v-for="s in STATUSES" :key="s.key" :value="s.key">{{ s.label }}</option>
          </select></span>
        </label>
        <div class="stars">
          <button v-for="n in 3" :key="n" class="rating-btn" :aria-label="`${n} av 3 stjerner`" :aria-pressed="n <= localRating" @click="toggleRating(n)">{{ n <= localRating ? '\u2605' : '\u2606' }}</button>
        </div>
      </div>

      <p v-if="channel === 'app' && askers.some(a => a.key)" class="askers">Hvem spør: <span v-for="a in askers" :key="a.key">{{ a.label }} {{ a.count }}</span></p>

      <details class="meta-fields">
        <summary>Pitch og notat <span v-if="round.cardPitch || round.note">{{ round.cardPitch || round.note }}</span></summary>
        <label for="pitch">Kortpitch</label>
        <input id="pitch" v-model="round.cardPitch" placeholder="Kort beskrivelse av runden" class="meta-input" />
        <label for="note">Notat</label>
        <textarea id="note" v-model="round.note" placeholder="Bare for deg" rows="2" class="meta-input" />
      </details>

      <div class="overview">
        <button v-if="toFix || toLook" class="overview-btn" @click="nextNote">
          <span><b v-if="toFix">{{ toFix }} må rettes</b><template v-if="toFix && toLook">, </template><template v-if="toLook">{{ toLook }} å se på</template></span>
          <span class="overview-next">Gå til neste</span>
        </button>
        <p v-else class="overview-ok">Ingenting å rette.</p>
        <NoteList :notes="checked.round" />
        <template v-if="hasClaude && round.questions?.length">
          <button v-if="foundKeys.length" class="overview-btn" @click="nextFound">
            <span><b>{{ foundKeys.length }} forslag</b> fra Claude</span>
            <span class="overview-next">Gå til neste</span>
          </button>
          <button v-else class="overview-btn" @click="reading ? stopClaude() : readRound()">
            <span role="status">{{ reading ? `${doing(soFar)} …` : 'La Claude gå gjennom runden' }}</span>
            <span class="overview-next">{{ reading ? 'Stopp' : 'Start' }}</span>
          </button>
          <p v-if="readError || said" class="overview-ok" role="status">{{ readError || said }}</p>
        </template>
      </div>

      <div class="questions-flow">
        <template v-for="(q, i) in round.questions" :key="q._key">
          <LinkPicker v-if="i > 0" :from="round.questions[i - 1]" :to="q" :number="i" :channel="channel" :open="openLink === q._key" @toggle="toggleLink(i)" @update:from="updateQuestion(i - 1, $event, true)" @update:to="updateQuestion(i, $event, true)" />
          <div :id="`q-${q._key}`" :class="['question-anchor', { now: shown === 'app' && at === i }]">
            <QuestionBlock :key="redraw" :question="q" :index="i" :channel="channel" :open="openKey === q._key" :is-first="i === 0" :is-last="i === round.questions.length - 1" :to-fix="(checked.questions[i] || []).filter(n => n.level === 'fix').length" :to-look="(checked.questions[i] || []).filter(n => n.level === 'look').length" :has-suggestion="!!suggested.get(q._key) && !isUsed(suggested.get(q._key)) || !!found[q._key]" @toggle="toggleQuestion(q._key)" @update="updateQuestion(i, $event)" @delete="deleteQuestion(i)" @move-up="moveQuestion(i, -1)" @move-down="moveQuestion(i, 1)">
              <template #first>
              <NoteList :notes="checked.questions[i] || []" />
              <SuggestionCard v-if="suggested.get(q._key) && !isUsed(suggested.get(q._key))" :key="suggested.get(q._key)._id" :suggestion="suggested.get(q._key)" :question="q" :check="troubleAt(i)" @use="useSuggestion(i, $event)" @keep="keepMine(suggested.get(q._key))" />
              <SuggestionCard v-if="found[q._key]" :key="`found-${q._key}`" :suggestion="found[q._key]" :question="q" :check="troubleAt(i)" keep="Nei takk" @use="useSuggestion(i, $event); dropFound(q._key)" @keep="dropFound(q._key)" />
              <HelpPanel :question="q" :channel="channel" :request="requestFor(i)" :check="troubleAt(i)" @use="useSuggestion(i, $event)" @chat="openChat" />
              </template>
            </QuestionBlock>
          </div>
        </template>
      </div>

      <button v-if="(round.questions || []).length < 10" class="add-question-btn" @click="addQuestion">Legg til spørsmål</button>

      <HistoryList :entries="log" :number-of="key => placeOf(key) + 1" @restore="restore" />

      <div class="round-tools">
        <button @click="copyText(reviewPrompt(round, channel), 'ai')">{{ copied === 'ai' ? 'Kopiert' : 'Kopier til AI-sjekk' }}</button>
        <button @click="copyText(roundText(round, channel), 'text')">{{ copied === 'text' ? 'Kopiert' : 'Kopier som tekst' }}</button>
        <button class="danger" @click="handleDelete">Slett runden</button>
      </div>
    </div>

    <aside :class="['preview', { chatting, 'used-side': side === 'used' }]" :aria-label="{ see: 'Forhåndsvisning', used: 'Brukt før', chat: 'Claude' }[side]">
      <div class="preview-tabs" role="group" aria-label="Vis">
        <button v-if="channel === 'app'" :aria-pressed="side === 'see' && shown === 'app'" @click="shown = 'app'; side = 'see'">I appen</button>
        <button :aria-pressed="side === 'see' && shown === 'book'" @click="shown = 'book'; side = 'see'">I boka</button>
        <button :aria-pressed="side === 'used'" @click="seeUsed">Brukt før</button>
        <button v-if="hasClaude" :aria-pressed="chatting" @click="side = 'chat'">Claude</button>
      </div>
      <!-- Kept alive, so an answer on its way is not lost when the preview is looked at -->
      <ChatPanel v-if="hasClaude && chatOpened" v-show="chatting" :id="id" :channel="channel" :questions="round.questions || []" :open-key="openKey" :request="requestFor" :check="troubleAt" @use="useFromChat" @show="showFromChat" />
      <UsedPanel v-if="side === 'used'" :lookup="lookup" :question="round.questions?.find(q => q._key === openKey)" :round-id="id" />
      <AppPreview v-if="side === 'see' && shown === 'app'" :at="at" :round="round" @update:at="follow" @edit="editLink" @write="write" />
      <template v-else-if="side === 'see'">
        <p v-if="channel === 'app' && !other" class="preview-note">Slik ville runden sett ut i boka. Bokutgaven er ikke laget ennå.</p>
        <BookPreview :round="bookRound" :at="linkAt" @edit="editLink" @write="write" />
      </template>
    </aside>

    <div class="save-bar">
      <div v-if="fits" class="fits">
        <p>{{ fits.count === 1 ? 'Rettelsen' : `${fits.count} rettelser` }} passer i {{ otherChannel === 'book' ? 'boka' : 'appen' }} også.</p>
        <button :disabled="saving" @click="fits = null">Bare her</button>
        <button class="yes" :disabled="saving" @click="carry">Rett i {{ otherChannel === 'book' ? 'boka' : 'appen' }} også</button>
      </div>
      <div :class="['save-row', { changed: hasChanges }]">
        <button v-if="looking" class="look-btn" @click="look(false)">Skriv</button>
        <template v-else>
          <button class="look-btn" @click="side = 'see'; look(true)">Forhåndsvis</button>
          <button v-if="hasClaude" class="look-btn chat-btn" @click="openChat">Claude</button>
        </template>
        <span class="save-status" role="status">{{ saveStatus }}<span v-if="!saveStatus && hasChanges" class="unsaved">Ikke lagret</span></span>
        <button v-if="hasChanges" class="revert-btn" @click="ask('Forkaste alle endringer siden sist du lagret?', revert)">Angre alt</button>
        <button class="save-btn" :disabled="saving || !hasChanges" @click="handleSave()">Lagre</button>
      </div>
    </div>

    <ConfirmModal v-if="confirmMessage" :message="confirmMessage" @confirm="answer(true)" @cancel="answer(false)" />
  </div>
</template>

<style scoped>
.editor-status { padding: var(--space-2xl); color: var(--color-text-muted); font-size: 1.1rem; }
.editor-error { color: var(--color-chain-break); }

/* Writing to the left, what it becomes to the right. A narrow screen shows one at a time */
.workbench { display: grid; grid-template-columns: minmax(0, 40rem) minmax(24rem, 44rem); justify-content: center; gap: var(--space-2xl); padding-bottom: 6rem; }
.round-editor { min-width: 0; }
.preview { position: sticky; top: calc(var(--app-header-height, 48px) + var(--space-lg)); align-self: start; display: flex; flex-direction: column; align-items: center; gap: var(--space-md); }
.preview-tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; flex: none; width: 100%; max-width: 420px; }
.preview-tabs button { min-height: 44px; font-size: 0.95rem; color: var(--color-text-secondary); border-bottom: 2px solid var(--color-border); }
.preview-tabs [aria-pressed='true'] { color: var(--color-text); font-weight: 600; border-color: var(--color-text); }
.preview.chatting { height: calc(100dvh - var(--app-header-height, 48px) - var(--space-lg) - 6rem); align-items: stretch; }
.chatting .preview-tabs { align-self: center; }
.preview.used-side { max-height: calc(100dvh - var(--app-header-height, 48px) - var(--space-lg) - 5rem); overflow-y: auto; }
.preview-note { font-family: var(--font-ui); font-size: 0.9rem; line-height: 1.45; text-align: center; color: var(--color-text-secondary); }

.editor-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-md); }
.back-link { display: inline-flex; align-items: center; min-height: 44px; font-family: var(--font-ui); font-size: 0.9rem; color: var(--color-text-secondary); }
.back-link:hover { color: var(--color-text); }
.idea-toggle { min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; color: var(--color-text-secondary); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.idea-toggle.active { color: var(--color-text); border-color: var(--color-text); }

.editor-title { font-size: 1.8rem; line-height: 1.2; margin-bottom: var(--space-md); }

.editions { display: grid; grid-template-columns: 1fr 1fr; margin-bottom: var(--space-lg); border: 1px solid var(--color-border); border-radius: var(--radius-md); overflow: hidden; }
.edition-tab { display: flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 var(--space-sm); background: none; }
.edition-tab + .edition-tab { border-left: 1px solid var(--color-border); }
.edition-tab.mine { background: var(--color-bg-elevated); box-shadow: inset 0 -2px var(--color-text); }
.edition-tab:not(.mine):hover { background: var(--color-bg-surface); }

.askers { display: flex; flex-wrap: wrap; gap: 0 var(--space-md); margin-bottom: var(--space-sm); font-family: var(--font-ui); font-size: 0.9rem; color: var(--color-text-secondary); }
.status-row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); margin-bottom: var(--space-sm); }
.status-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-sm); font-family: var(--font-ui); font-size: 0.9rem; color: var(--color-text-secondary); }
.select { position: relative; }
.select::after { content: ''; position: absolute; right: 14px; top: 50%; width: 7px; height: 7px; border: solid var(--color-text-secondary); border-width: 0 2px 2px 0; transform: translateY(-70%) rotate(45deg); pointer-events: none; }
.status-pick select { appearance: none; min-height: 44px; padding: 0 2.25rem 0 var(--space-md); font: 600 1rem var(--font-ui); color: var(--color-text); background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.stars { display: flex; }
.rating-btn { min-width: 36px; min-height: 44px; font-size: 1.25rem; color: var(--color-status-in-progress); }

.meta-fields { margin-bottom: var(--space-md); font-family: var(--font-ui); }
.meta-fields summary { display: list-item; min-height: 44px; padding: 11px 0; font-size: 0.9rem; color: var(--color-text-secondary); cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta-fields summary span { margin-left: var(--space-sm); color: var(--color-text); }
.meta-fields label { display: block; margin: var(--space-sm) 0 6px; font-size: 0.85rem; font-weight: 600; color: var(--color-text-secondary); }
.meta-input { display: block; width: 100%; min-height: 44px; padding: 9px 12px; font-size: 1rem; line-height: 1.5; background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-sm); resize: vertical; }
.meta-input:focus { border-color: var(--color-text-secondary); }

.questions-flow { margin: var(--space-lg) 0; }
.add-question-btn { width: 100%; min-height: 48px; margin-bottom: var(--space-xl); font-size: 0.95rem; font-weight: 600; color: var(--color-text-secondary); border: 1px dashed var(--color-text-muted); border-radius: var(--radius-md); }
.add-question-btn:hover { color: var(--color-text); }
.question-anchor.now :deep(.question-block) { border-color: var(--color-text-muted); }
.question-anchor { scroll-margin-top: calc(var(--app-header-height, 48px) + 1rem); }

.banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-sm) var(--space-md); padding: var(--space-md); margin-bottom: var(--space-lg); background: var(--color-bg-elevated); border: 1px solid var(--color-status-in-progress); border-radius: var(--radius-md); font-family: var(--font-ui); font-size: 0.9rem; }
.banner-actions { display: flex; gap: var(--space-sm); }
.banner button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.9rem; font-weight: 600; border: 1px solid var(--color-border); border-radius: var(--radius-md); }

.overview { display: flex; flex-direction: column; gap: var(--space-sm); font-family: var(--font-ui); font-size: 0.9rem; }
.overview-btn { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); min-height: 48px; width: 100%; padding: 0 var(--space-md); text-align: left; font-size: 0.95rem; background: var(--color-bg-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.overview-next { color: var(--color-text-secondary); text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
.overview-ok { color: var(--color-text-secondary); }

.round-tools { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: var(--space-sm); padding-top: var(--space-lg); border-top: 1px solid var(--color-border-subtle); }
.round-tools button { min-height: 44px; font-size: 0.9rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); color: var(--color-text-secondary); }
.round-tools .danger { color: var(--color-chain-break); }

.save-bar { position: fixed; bottom: 0; left: 0; right: 0; z-index: 20; padding: var(--space-sm) max(var(--space-md), calc(50vw - 43.5rem)) calc(var(--space-sm) + env(safe-area-inset-bottom)); background: var(--color-bg-elevated); border-top: 1px solid var(--color-border); font-family: var(--font-ui); }
.save-row, .fits { display: flex; align-items: center; justify-content: flex-end; gap: var(--space-sm); }
.save-row { max-width: 40rem; }
.fits { flex-wrap: wrap; max-width: 40rem; margin-bottom: var(--space-sm); padding-bottom: var(--space-sm); border-bottom: 1px solid var(--color-border-subtle); }
.fits p { flex: 1 1 12rem; font-size: 0.95rem; }
.save-status { flex: 1; min-width: 0; font-size: 0.85rem; line-height: 1.3; color: var(--color-text-secondary); }
.save-bar button { min-height: 44px; padding: 0 var(--space-md); font-size: 0.95rem; border-radius: var(--radius-md); white-space: nowrap; border: 1px solid var(--color-border); }
.save-bar .save-btn, .save-bar .yes { font-weight: 600; background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.save-bar .save-btn { padding: 0 var(--space-xl); }
.save-bar .save-btn:hover { background: var(--color-primary-hover); }
.save-bar button:disabled { opacity: 0.45; cursor: default; }
.look-btn { display: none; font-weight: 600; }

@media (max-width: 1099px) {
  .workbench { grid-template-columns: minmax(0, 40rem); }
  .preview { display: none; position: static; }
  .looking .round-editor { display: none; }
  .looking .preview { display: flex; }
  .preview.used-side { max-height: none; overflow: visible; }
  /* The chat fills the screen between the header and the save bar */
  .looking .preview.chatting { position: fixed; inset: var(--app-header-height, 40px) 0 calc(60px + env(safe-area-inset-bottom)); z-index: 16; align-self: stretch; height: auto; gap: 0; background: var(--color-bg-surface); }
  .preview.chatting .preview-tabs { max-width: 40rem; padding: 0 var(--space-md); }
  .preview.chatting :deep(.chat) { flex: 1; height: auto; border-width: 1px 0 0; border-radius: 0; }
  .save-bar { padding-inline: max(var(--space-md), calc(50vw - 20rem)); }
  .look-btn { display: block; min-width: 4.5rem; }
  .editor-top { position: sticky; top: calc(var(--app-header-height, 2.5rem) - 1px); z-index: 15; background: var(--color-bg); transition: transform 0.25s ease; }
  .editor-top.header-hidden { transform: translateY(-100%); }
}
@media (max-width: 420px) {
  .unsaved, .changed .chat-btn { display: none; }
  .fits p { flex-basis: 100%; }
  .fits button { flex: 1; }
  .save-bar button, .save-bar .save-btn { padding: 0 12px; }
}
</style>
