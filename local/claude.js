// Lets Skrive ask the Claude Code that is installed on this machine. Only in the local servers, never on the web.
// It uses the owner's own login, gets no tools, and answers with suggestions. The page decides what happens with them.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { CHAT, SCHEMA, chatPrompt, systemPrompt, taskPrompt } from './prompt.js'

const BOOKS = new URL('../../PusleguttaCMS/docs/innhold/', import.meta.url)
const MODEL = process.env.SKRIVE_MODEL || 'opus'
const LONGEST = 5 * 60_000
const BIGGEST = 200_000
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

/** Another web page must not be able to use this server through the browser. */
export function isOwnPage({ headers, method }) {
  if (!LOCAL.test(headers.host || '')) return false
  if (headers.origin) return headers.origin === `http://${headers.host}`
  return method === 'GET' || method === 'HEAD'
}

export function guard(req, res, next) {
  if (isOwnPage(req)) return next()
  res.writeHead(403, { 'Content-Type': 'application/json' })
  res.end('{"message":"Ikke tillatt herfra."}')
}

const read = name => readFileSync(new URL(name, BOOKS), 'utf8')

/** What can be shown of an answer that is still being written: the message so far, and how many suggestions are begun. */
export function progress(json) {
  const [, text = ''] = /"message"\s*:\s*"((?:[^"\\]|\\.)*)/s.exec(json) || []
  return {
    message: JSON.parse(`"${text.replace(/\\u[0-9a-f]{0,3}$/i, '')}"`),
    suggestions: (json.match(/"number"\s*:/g) || []).length,
  }
}

function run({ prompt, system, schema, effort, signal, tell }) {
  // With a key in the environment every request would be billed. Without it, the subscription is used
  const { ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, CLAUDECODE, ...env } = process.env
  const args = ['-p', '--model', MODEL, '--output-format', 'stream-json', '--include-partial-messages', '--verbose', '--json-schema', JSON.stringify(schema), '--system-prompt', system, '--tools', '', '--strict-mcp-config', '--safe-mode', '--no-session-persistence']
  if (effort) args.push('--effort', effort)
  return new Promise((resolve, reject) => {
    // An empty folder, so no project settings are picked up
    const child = spawn('claude', args, { cwd: mkdtempSync(join(tmpdir(), 'skrive-')), env, signal, timeout: LONGEST })
    let err = ''
    let written = ''
    let answer = null
    createInterface({ input: child.stdout }).on('line', text => {
      let line
      try {
        line = JSON.parse(text)
      } catch {
        return
      }
      if (line.type === 'result') answer = line
      if (line.event?.type === 'content_block_start') written = ''
      if (line.event?.delta?.type !== 'input_json_delta') return
      written += line.event.delta.partial_json
      tell(progress(written))
    })
    child.stderr.on('data', d => { err += d })
    child.on('error', e => reject(new Error(e.code === 'ENOENT' ? 'Finner ikke Claude Code på denne maskinen.' : 'Claude ble stoppet.')))
    child.on('close', () => {
      if (!answer) return reject(new Error(err.trim().split('\n')[0] || 'Claude svarte ikke.'))
      if (answer.is_error || !answer.structured_output) return reject(new Error(typeof answer.result === 'string' && answer.result ? answer.result.slice(0, 200) : 'Claude ga ikke noe svar som kan brukes.'))
      resolve(answer.structured_output)
    })
    child.stdin.on('error', () => {})
    child.stdin.end(prompt)
  })
}

export default function claude() {
  let busy = false
  return {
    name: 'skrive-claude',
    configureServer(server) {
      server.middlewares.use(guard)
      server.middlewares.use('/claude', async (req, res) => {
        const send = (status, body) => {
          if (res.writableEnded || res.destroyed) return
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(body))
        }
        let system
        try {
          system = systemPrompt(read('MEDSKRIVER.md'), read('REGLER.md'))
        } catch {
          return send(503, { message: 'Finner ikke reglene. PusleguttaCMS må ligge ved siden av Skrive.' })
        }
        if (req.method === 'GET') return send(200, { ok: true })
        if (req.method !== 'POST') return send(405, { message: 'Ikke tillatt.' })
        if (busy) return send(429, { message: 'Claude holder på med noe. Vent til det er ferdig.' })
        busy = true
        const stop = new AbortController()
        res.on('close', () => stop.abort())
        try {
          let text = ''
          for await (const part of req) {
            text += part
            if (text.length > BIGGEST) return send(413, { message: 'For mye tekst.' })
          }
          const request = JSON.parse(text)
          const chat = Array.isArray(request.talk)
          const prompt = chat ? chatPrompt(request) : taskPrompt(request)
          // One line for each thing that happens, so the page can show the answer while it is written
          const tell = line => { if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(line)}\n`) }
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
          try {
            // Many questions that must fit together deserve the long look. One question and a chat should answer quickly
            const long = request.review || request.scope?.length > 1
            const done = await run({ prompt, system, schema: chat ? CHAT : SCHEMA, effort: long ? '' : 'medium', signal: stop.signal, tell: so => tell({ so }) })
            tell({ done })
          } catch (e) {
            tell({ error: e.message })
          }
          res.end()
        } catch (e) {
          send(400, { message: e.message })
        } finally {
          busy = false
        }
      })
    },
  }
}
