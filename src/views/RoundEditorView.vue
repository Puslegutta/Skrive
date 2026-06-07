<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, inject } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useRounds } from '../composables/useRounds.js'
import { findNextRoundNumber } from '../composables/useAutoNumber.js'
import { getRating, setRating } from '../composables/useLocalRatings.js'
import QuestionBlock from '../components/QuestionBlock.vue'
import TransitionChainLink from '../components/TransitionChainLink.vue'
import StatusBadge from '../components/StatusBadge.vue'
import ConfirmModal from '../components/ConfirmModal.vue'

const route = useRoute()
const router = useRouter()
const { rounds, loading, error, fetchRounds, saveRound, deleteRound } = useRounds()

const round = ref(null)
const savedSnapshot = ref(null)
const initialized = ref(false)
const saving = ref(false)
const saveStatus = ref('')
const ideaPanelOpen = inject('ideaPanelOpen')
const toggleIdeaPanel = inject('toggleIdeaPanel')
const statusDropdownOpen = ref(false)
const confirmAction = ref(null)
const confirmMessage = ref('')
const loadedFromDraft = ref(false)
let pendingNavigation = null

function showConfirm(message, action) {
  confirmMessage.value = message
  confirmAction.value = action
}

function handleConfirm() {
  const action = confirmAction.value
  confirmAction.value = null
  confirmMessage.value = ''
  if (action) action()
}

function handleCancelConfirm() {
  confirmAction.value = null
  confirmMessage.value = ''
  pendingNavigation = null
}
const hasChanges = computed(() => {
  if (!initialized.value || !round.value || !savedSnapshot.value) return false
  return JSON.stringify(round.value) !== savedSnapshot.value
})

function takeSnapshot() {
  savedSnapshot.value = JSON.stringify(round.value)
}

function revert() {
  if (!savedSnapshot.value) return
  round.value = JSON.parse(savedSnapshot.value)
  localStorage.removeItem(`skrive-draft-${route.params.id}`)
}

function discardDraft() {
  const found = rounds.value.find(r => r._id === route.params.id)
  if (!found) return
  round.value = JSON.parse(JSON.stringify(found))
  localStorage.removeItem(`skrive-draft-${route.params.id}`)
  loadedFromDraft.value = false
  setTimeout(() => {
    takeSnapshot()
  }, 300)
}

watch(round, () => {
  if (!initialized.value || !round.value) return
  if (hasChanges.value) {
    localStorage.setItem(`skrive-draft-${route.params.id}`, JSON.stringify(round.value))
  } else {
    localStorage.removeItem(`skrive-draft-${route.params.id}`)
  }
}, { deep: true })

function extractAnnotationFromPT(blocks, type) {
  if (!Array.isArray(blocks)) return null
  for (const block of blocks) {
    if (!block.markDefs || !block.children) continue
    const keys = block.markDefs.filter(md => md._type === type).map(md => md._key)
    if (keys.length === 0) continue
    const text = block.children
      .filter(child => child.marks?.some(m => keys.includes(m)))
      .map(child => child.text)
      .join('')
    if (text) return text
  }
  return null
}

function getTransitionOut(question) {
  if (!question) return null
  return extractAnnotationFromPT(question.question, 'transitionOut')
    || extractAnnotationFromPT(question.answer, 'transitionOut')
    || extractAnnotationFromPT(question.extraInfo, 'transitionOut')
    || question.transitionOut || null
}

function getTransitionIn(question) {
  if (!question) return null
  return extractAnnotationFromPT(question.question, 'transitionIn')
    || extractAnnotationFromPT(question.answer, 'transitionIn')
    || extractAnnotationFromPT(question.extraInfo, 'transitionIn')
    || question.transitionIn || null
}

const title = computed(() => {
  if (!round.value) return ''
  return round.value.roundNumber ? `Runde ${round.value.roundNumber}` : 'Utkast'
})

function updateQuestion(index, updated) {
  round.value.questions[index] = updated
}

function deleteQuestion(index) {
  showConfirm('Slette dette sporsmalet?', () => {
    round.value.questions.splice(index, 1)
  })
}

function moveQuestion(index, direction) {
  const target = index + direction
  if (target < 0 || target >= round.value.questions.length) return
  const questions = [...round.value.questions]
  const [moved] = questions.splice(index, 1)
  questions.splice(target, 0, moved)
  round.value.questions = questions
}

function addQuestion() {
  if (!round.value) return
  if ((round.value.questions || []).length >= 10) return
  if (!round.value.questions) round.value.questions = []
  round.value.questions.push({
    _key: Math.random().toString(36).slice(2, 10),
    question: [],
    answer: [],
    options: [],
    extraInfo: '',
    transitionIn: '',
    transitionOut: '',
    imageNote: '',
  })
}

function setStatus(status) {
  if (!round.value) return
  round.value.status = status
  if (status === 'done' && !round.value.roundNumber) {
    round.value.roundNumber = findNextRoundNumber(rounds.value)
  }
}

function ptToText(blocks) {
  if (!Array.isArray(blocks)) return blocks || ''
  return blocks.map(b => b.children?.map(c => c.text).join('') || '').join(' ')
}

function extractWordTooltips(blocks) {
  if (!Array.isArray(blocks)) return []
  const tooltips = []
  for (const block of blocks) {
    if (!block.markDefs || !block.children) continue
    const tooltipDefs = block.markDefs.filter(md => md._type === 'wordTooltip' && md.text)
    for (const def of tooltipDefs) {
      const word = block.children.filter(c => c.marks?.includes(def._key)).map(c => c.text).join('')
      if (word) tooltips.push({ word, text: def.text })
    }
  }
  return tooltips
}

const localRating = ref(0)

function toggleRating(n) {
  const newVal = localRating.value === n ? 0 : n
  localRating.value = newVal
  setRating(route.params.id, newVal)
}

const copiedBtn = ref('')

function buildRoundText() {
  if (!round.value) return ''
  const lines = []
  lines.push(title.value)
  if (round.value.cardPitch) lines.push(`Kortpitch: ${round.value.cardPitch}`)
  if (round.value.note) lines.push(`Notat: ${round.value.note}`)
  lines.push('')

  for (let i = 0; i < (round.value.questions || []).length; i++) {
    const q = round.value.questions[i]
    const qText = ptToText(q.question)
    const aText = ptToText(q.answer)
    lines.push(`${i + 1}. ${qText}`)
    lines.push(`   Svar: ${aText}`)
    if (q.options?.length) {
      lines.push(`   Alternativer: ${q.options.filter(o => o).join(', ')}`)
    }
    const extra = ptToText(q.extraInfo)
    if (extra) lines.push(`   Tilleggstekst: ${extra}`)
    if (q.extraImage) {
      lines.push(`   Bilde: ja`)
    } else if (q.shouldHaveImage) {
      lines.push(`   Trenger bilde: ja`)
    }
    if (q.imageNote) lines.push(`   Bildenotat: ${q.imageNote}`)
    const tooltips = [
      ...extractWordTooltips(q.question),
      ...extractWordTooltips(q.answer),
      ...extractWordTooltips(q.extraInfo),
    ]
    if (tooltips.length) {
      lines.push(`   Ordforklaringer: ${tooltips.map(t => `«${t.word}» = ${t.text}`).join('; ')}`)
    }
    const tin = getTransitionIn(q)
    const tout = getTransitionOut(q)
    if (tin || tout) lines.push(`   Overgangsord: ${[tin && `inn: ${tin}`, tout && `ut: ${tout}`].filter(Boolean).join(', ')}`)
    lines.push('')
  }
  return lines.join('\n')
}

const AI_REVIEW_PROMPT = `Du er en faktasjekker og quizredaktør. Gå gjennom denne quizrunden fra Iddiotquiz.

Konseptet: En runde har 3–10 spørsmål i kjede. Hvert spørsmål har et «overgangsord-ut» som kobler til neste spørsmål. Overgangsordet kan stå i spørsmålsteksten, svaret eller tilleggsteksten — alle plasseringer er gyldige. Overgangen kan være:
- Bokstavelig: samme ord går igjen (f.eks. «Everest» i svaret → «Everest» i neste spørsmål)
- Tematisk: en tematisk kobling (f.eks. fjell → fjellkjede)
- Lydbasert/rim: ordene ligner i lyd eller rim (f.eks. Frances → Franz, Wirkola → Ricola)
- Ordspill: kreativ kobling via dobbeltbetydning, oversettelse eller assosiasjon (f.eks. okse → Toro)

Spillerne ser ikke svaret før de har svart, så overgangen er en skjult kobling. Overgangsord-ut kan stå i spørsmålsteksten, svaret eller tilleggsteksten — alle tre er gyldige plasseringer. Tilleggstekst vises sammen med svaret etter at spilleren har svart.

VIKTIG: Etter at spilleren svarer, vises svaret med overgangsord-ut markert. Deretter vises neste spørsmål med overgangsord-inn markert. Spilleren ser altså overgangsord-inn i spørsmålet FØR de svarer. Hvis overgangsord-inn er en del av svaret eller sterkt hinter til svaret, ødelegger det spørsmålet. Eksempel på problem: Overgangsord «Nash» markert i spørsmålet «Hvilken amerikansk by er hovedstaden for countrymusikk?» → spilleren ser «Nash» og gjetter umiddelbart «Nashville». Overgangen røper svaret. Slike tilfeller MÅ flagges.

EKSTRA REGEL: Overgangsord-inn skal ikke bare unngå å røpe det eksakte svaret — det må heller ikke gjøre ett av svaralternativene åpenbart ved enkel assosiasjon eller substring-gjenkjenning. Eksempel på problem: Overgangsord «Mora» markert i spørsmålet «Hvem var gift med Tarjei Vesaas?» → spilleren ser «Mora» og gjenkjenner «Moren» i alternativet «Halldis Moren Vesaas» umiddelbart. Dette er like ødeleggende som om svaret sto direkte i spørsmålet. Slike tilfeller MÅ flagges på samme måte.

Sjekk følgende:
1. FAKTA: Er alle spørsmål og svar faktisk korrekte? Merk eventuelle feil eller tvilstilfeller.
2. OVERGANGER: Fungerer koblingen mellom hvert spørsmål? Er overgangsordene tydelige nok? Beskriv hvilken type overgang det er (bokstavelig, lydbasert, tematisk, ordspill osv.) og om den er lett eller vanskelig å oppdage for spilleren. For hvert spørsmål med overgangsord-inn: vurder om det markerte ordet gjør svaret for åpenbart. Flagg det tydelig hvis det gjør det.
3. VANSKELIGHETSGRAD: Runden bør ha varierende vanskelighetsgrad og varierte temaer, slik at den er allment tilgjengelig og alle kan få til noe. Flagg det hvis vanskelighetsgraden er for jevn (f.eks. alle spørsmål er vanskelige) eller temaene er for ensformige.
4. ALTERNATIVER: Er de gale svaralternativene troverdige men tydelig feil? Er de for lette å eliminere?
5. FORMULERING: Er spørsmålene klare og entydige? Kan noe misforstås?
6. TILLEGGSTEKST: Vurder eksisterende tilleggstekster — er de interessante, korrekte og relevante? Foreslå forbedringer hvis nødvendig. Ikke alle spørsmål trenger tilleggstekst — 2–4 per runde er typisk og ønskelig. Foreslå kun tilleggstekst der det virkelig tilfører noe, ikke rutinemessig for hvert spørsmål.
7. BILDER: Bilder vises BARE etter at spilleren har svart, sammen med svaret og tilleggsteksten. Bilder kan derfor IKKE røpe svaret eller spoile noe — de er rent illustrative. Ikke flagg «bilde-spoiler» som problem. Vurder om noen spørsmål ville hatt nytte av et bilde. I så fall, beskriv kort hva slags bilde som kunne passet. Spørsmål som allerede har bilde eller er merket «Trenger bilde» er vist. Også her gjelder at 2–4 bilder per runde er typisk — ikke foreslå bilde for hvert spørsmål.
8. ORDFORKLARINGER: Noen ord har en ordforklaring (tooltip) som vises når spilleren trykker på ordet. Vurder om forklaringene er nyttige og korrekte. Foreslå ordforklaringer for vanskelige eller uvanlige ord som mangler det.
9. FORSLAG: For hvert problem du identifiserer, gi et konkret, klart forslag til hvordan det kan fikses — enten ny tekst, nytt alternativ eller omformulering. Forslagene skal kunne kopieres direkte inn i quizen uten videre bearbeiding.

Gi konkret tilbakemelding per spørsmål der du finner noe. Avslutt med en oppsummeringstabell i markdown med kolonnene: Spørsmål | Problem | Alvorlighet | Foreslått endring. «Foreslått endring»-kolonnen skal inneholde konkret ny tekst som kan kopieres rett inn. Inkluder også rader for manglende tilleggstekst og bilde der dette er anbefalt, med alvorlighet «Forslag».

Her er runden:

`

async function copyToClipboard(text, btnId) {
  try {
    await navigator.clipboard.writeText(text)
    copiedBtn.value = btnId
  } catch {
    copiedBtn.value = ''
  }
  setTimeout(() => { copiedBtn.value = '' }, 2000)
}

async function copyRoundAsText() {
  await copyToClipboard(buildRoundText(), 'copy')
}

async function copyForAIReview() {
  await copyToClipboard(AI_REVIEW_PROMPT + buildRoundText(), 'ai')
}

async function handleSave() {
  if (!round.value || saving.value) return
  saving.value = true
  saveStatus.value = 'Lagrer...'
  try {
    await saveRound(route.params.id, {
      status: round.value.status,
      roundNumber: round.value.roundNumber,
      cardPitch: round.value.cardPitch || undefined,
      note: round.value.note || undefined,
      questions: round.value.questions.map(q => ({
        _key: q._key,
        question: q.question,
        answer: q.answer,
        options: (q.options || []).filter(o => o),
        transitionIn: q.transitionIn || undefined,
        transitionOut: q.transitionOut || undefined,
        extraInfo: q.extraInfo || undefined,
        shouldHaveImage: q.shouldHaveImage || false,
        imageNote: q.imageNote || undefined,
      })),
    })
    takeSnapshot()
    localStorage.removeItem(`skrive-draft-${route.params.id}`)
    localStorage.setItem('skrive-last-edited', route.params.id)
    saveStatus.value = 'Lagret'
    setTimeout(() => { saveStatus.value = '' }, 2000)
  } catch (e) {
    saveStatus.value = `Feil: ${e.message}`
  } finally {
    saving.value = false
  }
}

function handleDelete() {
  showConfirm('Slette denne runden?', async () => {
    await deleteRound(route.params.id)
    router.push('/')
  })
}

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}

function handleBack() {
  goBack()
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
  if (statusDropdownOpen.value && !e.target.closest('.status-dropdown-mobile')) {
    statusDropdownOpen.value = false
  }
}

onMounted(async () => {
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('beforeunload', handleBeforeUnload)
  await fetchRounds()
  const found = rounds.value.find(r => r._id === route.params.id)
  if (found) {
    const draft = localStorage.getItem(`skrive-draft-${route.params.id}`)
    if (draft) {
      round.value = JSON.parse(draft)
      loadedFromDraft.value = true
    } else {
      round.value = JSON.parse(JSON.stringify(found))
    }
    localRating.value = getRating(route.params.id)
    // Let TipTap editors initialize and round-trip before taking snapshot
    setTimeout(() => {
      takeSnapshot()
      initialized.value = true
    }, 300)
  }
})

// Warn on browser refresh/close with unsaved changes
function handleBeforeUnload(e) {
  if (hasChanges.value) {
    e.preventDefault()
  }
}

// Warn on in-app navigation (nav links, browser back)
let leaveConfirmed = false

onBeforeRouteLeave((to) => {
  if (leaveConfirmed || !hasChanges.value) return true
  pendingNavigation = to.fullPath
  showConfirm('Du har ulagrede endringer. Vil du forlate siden?', () => {
    localStorage.removeItem(`skrive-draft-${route.params.id}`)
    leaveConfirmed = true
    router.push(pendingNavigation)
  })
  return false
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  window.removeEventListener('scroll', handleScroll)
  document.removeEventListener('click', handleClickOutside)
})
</script>

<template>
  <div v-if="loading" class="editor-status">Laster...</div>
  <div v-else-if="error" class="editor-status editor-error">{{ error }}</div>
  <div v-else-if="!round" class="editor-status">Fant ikke runden.</div>
  <div v-else class="editor-layout">
    <div class="editor-main">
      <div class="round-editor">
        <div class="editor-top" :class="{ 'header-hidden': headerHidden }">
          <a href="#" class="back-link" @click.prevent="handleBack">&larr; Alle runder</a>
          <div class="editor-top-actions">
            <button :class="['idea-toggle', { active: ideaPanelOpen }]" @click="toggleIdeaPanel()">Idebank</button>
            <button class="delete-round-btn" @click="handleDelete">Slett runde</button>
          </div>
        </div>

        <h1 class="editor-title">{{ title }}</h1>

        <div v-if="loadedFromDraft" class="draft-banner">
          <span>Du ser en ulagret kladd fra denne enheten. Sanity kan ha nyere data.</span>
          <button class="draft-discard-btn" @click="discardDraft">Forkast kladd</button>
        </div>

        <div class="status-row">
          <div class="status-dropdown-mobile">
            <button class="status-dropdown-trigger" @click="statusDropdownOpen = !statusDropdownOpen">
              <StatusBadge :status="round.status || 'draft'" />
              <span class="dropdown-caret">&#9662;</span>
            </button>
            <div v-if="statusDropdownOpen" class="status-dropdown-menu">
              <button v-for="s in ['draft', 'inProgress', 'review', 'done']" :key="s" :class="['status-btn', { active: round.status === s }]" @click="setStatus(s); statusDropdownOpen = false">
                <StatusBadge :status="s" />
              </button>
            </div>
          </div>
          <div class="status-row-desktop">
            <button v-for="s in ['draft', 'inProgress', 'review', 'done']" :key="s" :class="['status-btn', { active: round.status === s }]" @click="setStatus(s)">
              <StatusBadge :status="s" />
            </button>
          </div>
          <span class="rating-divider"></span>
          <button v-for="n in 3" :key="'star'+n" class="rating-btn" @click="toggleRating(n)">{{ n <= localRating ? '\u2605' : '\u2606' }}</button>
        </div>

        <div class="meta-fields">
          <div class="meta-field">
            <label>Kortpitch</label>
            <input v-model="round.cardPitch" placeholder="Kort beskrivelse av runden..." class="meta-input" />
          </div>
          <div class="meta-field">
            <label>Notat</label>
            <textarea v-model="round.note" placeholder="Interne notater..." rows="2" class="meta-input meta-textarea" />
          </div>
        </div>

        <div class="questions-flow">
          <template v-for="(q, i) in round.questions" :key="q._key">
            <TransitionChainLink v-if="i > 0" :out-word="getTransitionOut(round.questions[i - 1])" :in-word="getTransitionIn(q)" />
            <QuestionBlock :question="q" :index="i" :is-first="i === 0" :is-last="i === round.questions.length - 1" @update="updateQuestion(i, $event)" @delete="deleteQuestion(i)" @move-up="moveQuestion(i, -1)" @move-down="moveQuestion(i, 1)" />
          </template>
        </div>

        <button v-if="(round.questions || []).length < 10" class="add-question-btn" @click="addQuestion">+ Legg til sporsmal</button>
      </div>
    </div>

    <div class="save-bar">
      <button class="copy-btn" @click="copyRoundAsText">Kopier {{ copiedBtn === 'copy' ? '\u2713' : '' }}</button>
      <button class="copy-btn ai-review-btn" @click="copyForAIReview">AI-sjekk {{ copiedBtn === 'ai' ? '\u2713' : '' }}</button>
      <button v-if="hasChanges" class="revert-btn" @click="revert">Angre</button>
      <span class="save-status">{{ saveStatus }}</span>
      <button class="save-btn" :disabled="saving" @click="handleSave">Lagre</button>
    </div>

    <ConfirmModal v-if="confirmAction" :message="confirmMessage" @confirm="handleConfirm" @cancel="handleCancelConfirm" />
  </div>
</template>

<style scoped>
.editor-status { padding: var(--space-2xl); color: var(--color-text-muted); font-size: 1.1rem; }
.editor-error { color: var(--color-chain-break); }

.editor-layout { position: relative; }
.editor-main { transition: margin-right 0.3s ease; }
.round-editor { max-width: 720px; margin: 0 auto; padding: var(--space-lg) var(--space-md) 6rem; }

.editor-top {
  display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-lg);
  position: sticky; top: calc(var(--app-header-height, 2.5rem) - 1px); z-index: 15;
  background: var(--color-bg);
  padding: var(--space-sm) 0;
  border-bottom: 1px solid var(--color-border-subtle);
  margin: 0 calc(-1 * var(--space-md)); padding: var(--space-sm) var(--space-md);
  transition: transform 0.25s ease;
}
.editor-top.header-hidden {
  transform: translateY(-100%);
}
.editor-top-actions { display: flex; align-items: center; gap: var(--space-md); }
.back-link { font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-muted); }
.back-link:hover { color: var(--color-text); }
.delete-round-btn { font-family: var(--font-ui); font-size: 0.8rem; color: var(--color-chain-break); opacity: 0.6; }
.delete-round-btn:hover { opacity: 1; }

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

.draft-banner {
  display: flex; align-items: center; justify-content: space-between; gap: var(--space-md);
  padding: var(--space-sm) var(--space-md);
  margin-bottom: var(--space-md);
  background: var(--color-status-in-progress-bg, #fff3cd);
  border: 1px solid var(--color-status-in-progress, #e2a03f);
  border-radius: var(--radius-sm);
  font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text);
}
.draft-discard-btn {
  font-family: var(--font-ui); font-size: 0.8rem; font-weight: 600;
  color: var(--color-chain-break); white-space: nowrap;
  padding: var(--space-xs) var(--space-sm);
  border: 1px solid var(--color-chain-break);
  border-radius: var(--radius-sm);
}
.draft-discard-btn:hover { background: var(--color-chain-break); color: var(--color-bg); }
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
.meta-field label { font-family: var(--font-ui); font-size: 0.8rem; font-weight: 600; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.05em; }
.meta-input { font-size: 1rem; padding: var(--space-xs) 0; border-bottom: 1px solid var(--color-border-subtle); }
.meta-input:focus { border-bottom-color: var(--color-border); }
.meta-textarea { resize: vertical; min-height: 2.5rem; }
.questions-flow { margin-bottom: var(--space-lg); }
.add-question-btn { font-family: var(--font-ui); font-size: 0.9rem; font-weight: 600; color: var(--color-text-muted); padding: var(--space-md) 0; width: 100%; text-align: center; border: 1px dashed var(--color-border); border-radius: var(--radius-md); margin-bottom: var(--space-xl); }
.add-question-btn:hover { color: var(--color-text); border-color: var(--color-text-muted); }

/* Save bar */
.save-bar { position: fixed; bottom: 0; left: 0; right: 0; display: flex; align-items: center; justify-content: center; gap: var(--space-md); padding: var(--space-sm) var(--space-lg); background: var(--color-bg-elevated); border-top: 1px solid var(--color-border); z-index: 20; }
.save-status { font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-muted); }
.save-btn { font-family: var(--font-ui); font-weight: 600; padding: var(--space-sm) 4rem; background: var(--color-primary); color: var(--color-bg); border-radius: var(--radius-md); }
.save-btn:hover { background: var(--color-primary-hover); }
.save-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.copy-btn { font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-muted); padding: var(--space-sm) var(--space-md); border-radius: var(--radius-md); border: 1px solid var(--color-border); min-width: 5rem; }
.copy-btn:hover { color: var(--color-text); border-color: var(--color-text-muted); }
.ai-review-btn { color: var(--color-status-review); border-color: var(--color-status-review); opacity: 0.7; }
.ai-review-btn:hover { opacity: 1; }
.revert-btn { font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-muted); padding: var(--space-sm) var(--space-lg); border-radius: var(--radius-md); border: 1px solid var(--color-border); }
.revert-btn:hover { color: var(--color-chain-break); border-color: var(--color-chain-break); }

@media (max-width: 640px) {
  .save-bar {
    padding: var(--space-sm) var(--space-md);
    gap: var(--space-sm);
  }
  .save-btn {
    padding: var(--space-sm) var(--space-lg);
    flex: 1;
  }
  .copy-btn {
    padding: var(--space-sm) var(--space-sm);
    min-width: auto;
    font-size: 0.8rem;
  }
  .ai-review-btn {
    padding: var(--space-sm) var(--space-sm);
    font-size: 0.8rem;
  }
  .revert-btn {
    padding: var(--space-sm) var(--space-sm);
    font-size: 0.8rem;
  }
  .save-status {
    font-size: 0.75rem;
  }
  .status-dropdown-mobile { display: block; }
  .status-row-desktop { display: none; }
}
</style>
