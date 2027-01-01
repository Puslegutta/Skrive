import { ref } from 'vue'

const available = ref(false)
let checked = null

/** Claude Code on this machine. Only there when Skrive runs locally, see local/claude.js. */
export function useClaude() {
  const asking = ref(false)
  const error = ref('')
  const soFar = ref({ message: '', suggestions: 0 }) // what is written of the answer
  let stop = null

  function check() {
    if (!import.meta.env.DEV) return
    checked ||= fetch('/claude').then(async answer => { available.value = answer.ok && (await answer.json()).ok === true }).catch(() => {})
  }

  /** Gives { suggestions, message }, or null when it was stopped or failed. */
  async function ask(request) {
    asking.value = true
    error.value = ''
    soFar.value = { message: '', suggestions: 0 }
    stop = new AbortController()
    try {
      const answer = await fetch('/claude', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: stop.signal })
      if (!answer.ok) throw new Error((await answer.json()).message)
      for await (const line of lines(answer.body)) {
        if (line.error) throw new Error(line.error)
        if (line.done) return line.done
        soFar.value = line.so
      }
      throw new Error('Forbindelsen ble brutt. Kjører Skrive fortsatt i terminalen?')
    } catch (e) {
      if (e.name !== 'AbortError') error.value = e instanceof TypeError ? 'Får ikke kontakt. Kjører Skrive fortsatt i terminalen?' : e.message
      return null
    } finally {
      asking.value = false
    }
  }

  return { available, asking, error, soFar, check, ask, cancel: () => stop?.abort() }
}

/** The answer comes as one JSON object on each line. */
async function* lines(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    const whole = (rest + value).split('\n')
    rest = whole.pop()
    for (const line of whole) if (line) yield JSON.parse(line)
  }
}

/** One short line about what is happening. */
export const doing = ({ message, suggestions }) => (suggestions ? `Skriver forslag ${suggestions}` : message ? 'Skriver' : 'Leser og tenker')
