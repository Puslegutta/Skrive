<script setup>
import { ref, provide } from 'vue'
import { useAuth } from './composables/useAuth.js'
import { useRoute } from 'vue-router'
import AppShell from './components/AppShell.vue'
import LoginView from './views/LoginView.vue'
import IdeaBankPanel from './components/IdeaBankPanel.vue'

const { isAuthenticated, checkSession } = useAuth()
const route = useRoute()

checkSession()

const ideaPanelOpen = ref(false)

function toggleIdeaPanel() {
  ideaPanelOpen.value = !ideaPanelOpen.value
}

function closeIdeaPanel() {
  ideaPanelOpen.value = false
}

provide('ideaPanelOpen', ideaPanelOpen)
provide('toggleIdeaPanel', toggleIdeaPanel)
</script>

<template>
  <LoginView v-if="route.name === 'login'" />
  <AppShell v-else :idea-panel-open="ideaPanelOpen">
    <router-view :key="route.path" />
  </AppShell>

  <Transition name="slide">
    <aside v-if="ideaPanelOpen && route.name !== 'login'" class="idea-sidebar">
      <IdeaBankPanel @close="closeIdeaPanel" />
    </aside>
  </Transition>
  <div v-if="ideaPanelOpen && route.name !== 'login'" class="idea-overlay" @click="closeIdeaPanel" />
</template>

<style>
.idea-sidebar {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 340px;
  z-index: 60;
  box-shadow: -2px 0 8px rgba(0, 0, 0, 0.08);
}
.idea-overlay { display: none; }

@media (max-width: 1099px) {
  .idea-sidebar { width: 85vw; max-width: 380px; }
  .idea-overlay {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.3);
    z-index: 55;
  }
}

@media (min-width: 1100px) {
  .idea-sidebar {
    top: var(--app-header-height, 48px);
    box-shadow: none;
    border-left: 1px solid var(--color-border);
  }
}

.slide-enter-active, .slide-leave-active { transition: transform 0.3s ease; }
.slide-enter-from, .slide-leave-to { transform: translateX(100%); }
</style>
