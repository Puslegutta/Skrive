import { ref, readonly } from 'vue'

const isAuthenticated = ref(false)
let checked = null

export function useAuth() {
  /** Gives null when it worked, otherwise what to tell the user. */
  async function login(passcode) {
    try {
      const answer = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode }) })
      isAuthenticated.value = answer.ok
      return answer.ok ? null : ((await answer.json().catch(() => null))?.message || 'Noe gikk galt. Prøv igjen.')
    } catch {
      return 'Får ikke kontakt. Sjekk nettet og prøv igjen.'
    }
  }

  async function logout() {
    isAuthenticated.value = false
    await fetch('/api/session', { method: 'DELETE' }).catch(() => {})
  }

  /** Asks the server once per visit whether the login still holds. */
  function checkSession() {
    checked ||= fetch('/api/session').then(answer => { isAuthenticated.value = answer.ok }, () => {})
    return checked
  }

  return { isAuthenticated: readonly(isAuthenticated), login, logout, checkSession }
}
