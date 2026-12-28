<script setup>
import { ref, onMounted } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useRouter } from 'vue-router'

const { login } = useAuth()
const router = useRouter()
const passcode = ref('')
const error = ref('')
const busy = ref(false)
const inputEl = ref(null)

async function handleLogin() {
  const value = passcode.value || inputEl.value?.value || ''
  if (busy.value || !value) return
  busy.value = true
  error.value = ''
  error.value = await login(value) || ''
  busy.value = false
  if (error.value) passcode.value = ''
  else router.push('/')
}

onMounted(() => {
  // Auto-submit after browser/Face ID autofill
  setTimeout(() => {
    if (inputEl.value?.value) handleLogin()
  }, 500)
})
</script>

<template>
  <div class="login">
    <div class="login-card">
      <h1>Puslegutta</h1>
      <p>Skriveapp</p>
      <form @submit.prevent="handleLogin">
        <input ref="inputEl" v-model="passcode" type="password" autocomplete="current-password" placeholder="Passord" autofocus @change="handleLogin" />
        <button type="submit" :disabled="busy">{{ busy ? 'Logger inn …' : 'Logg inn' }}</button>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
    </div>
  </div>
</template>

<style scoped>
.login { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: var(--color-bg); }
.login-card { text-align: center; padding: var(--space-2xl); }
.login-card h1 { font-family: var(--font-body); font-size: 2rem; margin-bottom: var(--space-xs); }
.login-card p { color: var(--color-text-secondary); margin-bottom: var(--space-xl); }
.login-card form { display: flex; flex-direction: column; gap: var(--space-md); max-width: 16rem; margin: 0 auto; }
.login-card input { text-align: center; padding: var(--space-sm) var(--space-md); border-bottom: 1px solid var(--color-border); font-size: 1rem; }
.login-card button[type="submit"] { padding: var(--space-sm) var(--space-md); background: var(--color-primary); color: var(--color-bg); border-radius: var(--radius-md); font-weight: 600; }
.error { color: var(--color-chain-break); font-size: 0.85rem; }
</style>
