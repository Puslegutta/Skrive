import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'

// Prevent browser's own scroll restoration from interfering
if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual'
}

const routes = [
  { path: '/login', name: 'login', component: () => import('../views/LoginView.vue') },
  { path: '/', name: 'rounds', component: () => import('../views/RoundListView.vue'), props: { channel: 'app' } },
  { path: '/bok', name: 'book', component: () => import('../views/RoundListView.vue'), props: { channel: 'book' } },
  { path: '/forslag', name: 'suggestions', component: () => import('../views/SuggestionsView.vue') },
  { path: '/round/:id', name: 'round-editor', component: () => import('../views/RoundEditorView.vue'), props: r => ({ channel: 'app', id: r.params.id }) },
  { path: '/bok/:id', name: 'book-editor', component: () => import('../views/RoundEditorView.vue'), props: r => ({ channel: 'book', id: `bok.${r.params.id}` }) },
  { path: '/image-tasks', name: 'image-tasks', component: () => import('../views/ImageTasksView.vue') },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

const { isAuthenticated, checkSession } = useAuth()

router.beforeEach(async to => {
  await checkSession()
  const authed = isAuthenticated.value
  if (!authed && to.name !== 'login') return { name: 'login' }
  if (authed && to.name === 'login') return { name: 'rounds' }
})

export default router
