import { ref } from 'vue'

const available = ref(false)
let checked = null

/** Claude Code on this machine. Only there when Skrive runs locally, see local/claude.js. */
export function useClaude() {
  const asking = ref(false)
  const error = ref('')
  let stop = null

  function check() {
    if (!import.meta.env.DEV) return
    checked ||= fetch('/claude').then(async answer => { available.value = answer.ok && (await answer.json()).ok === true }).catch(() => {})
  }

  /** Gives { suggestions, message }, or null when it was stopped or failed. */
  async function ask(request) {
    asking.value = true
    error.value = ''
    stop = new AbortController()
    try {
      const answer = await fetch('/claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: stop.signal })
      const body = await answer.json()
      if (!answer.ok) throw new Error(body.message)
      return body
    } catch (e) {
      if (e.name !== 'AbortError') error.value = e.message
      return null
    } finally {
      asking.value = false
    }
  }

  return { available, asking, error, check, ask, cancel: () => stop?.abort() }
}
