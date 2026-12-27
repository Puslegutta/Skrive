<script setup>
import { computed } from 'vue'
import StatusBadge from './StatusBadge.vue'
import { getRating } from '../composables/useLocalRatings.js'

import { editPath, roundName } from '../config/channels.js'
import { hasDraft } from '../composables/drafts.js'
import { plain } from '../rules/text.js'

const props = defineProps({
  round: { type: Object, required: true },
  channel: { type: String, default: 'app' },
  toFix: { type: Number, default: 0 },
  suggestions: { type: Number, default: 0 },
  match: { type: Object, default: null },
})

const rating = computed(() => getRating(props.round._id))

function getPreview(round) {
  if (round.cardPitch) return round.cardPitch
  return plain(round.firstQuestion) || 'Ingen spørsmål ennå'
}
</script>
<template>
  <router-link :to="{ path: editPath(channel, round._id), hash: match ? `#q-${match._key}` : '' }" class="round-card">
    <div class="round-header">
      <span class="round-number">{{ roundName(channel, round) }}</span>
      <div class="round-tags">
        <span v-if="rating" class="rating-stars">{{ '\u2605'.repeat(rating) }}</span>
        <StatusBadge :status="round.status || 'draft'" />
      </div>
    </div>
    <p v-if="match" class="round-match">{{ plain(match.question) }} <span>{{ plain(match.answer) }}</span></p>
    <p v-else class="round-preview">{{ getPreview(round) }}</p>
    <div class="round-meta">
      <span>{{ round.questionCount || 0 }} av 10 spørsmål</span>
      <span v-if="hasDraft(round._id)" class="unsaved">Ikke lagret</span>
      <span v-if="toFix" class="to-fix">{{ toFix }} må rettes</span>
      <span v-if="suggestions">{{ suggestions }} forslag</span>
    </div>
  </router-link>
</template>
<style scoped>
.round-card { display: block; padding: var(--space-lg); background: var(--color-bg-surface); border: 1px solid var(--color-border-subtle); border-radius: var(--radius-md); text-decoration: none; color: inherit; transition: border-color 0.15s; }
.round-card:hover { border-color: var(--color-border); }
.round-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-sm); }
.round-tags { display: flex; align-items: center; gap: var(--space-sm); }
.rating-stars { font-size: 0.8rem; color: var(--color-status-in-progress); letter-spacing: 1px; }
.round-number { font-family: var(--font-ui); font-weight: 700; font-size: 0.9rem; }
.round-preview { color: var(--color-text-secondary); font-size: 0.95rem; line-height: 1.5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.round-match { font-size: 0.95rem; line-height: 1.5; }
.round-match span { color: var(--color-text-secondary); font-style: italic; }
.round-meta { display: flex; flex-wrap: wrap; gap: 0 var(--space-md); margin-top: var(--space-sm); font-family: var(--font-ui); font-size: 0.85rem; color: var(--color-text-secondary); }
.unsaved { color: var(--color-text); font-weight: 600; }
.to-fix { color: var(--color-chain-break); }
</style>
