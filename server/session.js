// Who may use the server functions. The cookie holds only an expiry date and a signature.
const DAYS = 30
export const SHORTEST_PASSCODE = 12
const NAME = 'skrive'
const text = new TextEncoder()

const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('')

async function sign(value, env) {
  // Changing the passcode or the token logs everyone out
  const key = await crypto.subtle.importKey('raw', text.encode(`${env.PASSCODE}\n${env.SANITY_TOKEN}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, text.encode(value)))
}

/** Takes the same time wherever the two differ. */
async function same(a, b, env) {
  const [x, y] = await Promise.all([sign(a, env), sign(b, env)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return diff === 0
}

export const isReady = env => !!env.SANITY_TOKEN && (env.PASSCODE || '').length >= SHORTEST_PASSCODE

export const passcodeFits = (passcode, env) => same(`passcode ${passcode}`, `passcode ${env.PASSCODE}`, env)

export async function newCookie(env, now = Date.now()) {
  const until = String(now + DAYS * 864e5)
  return `${NAME}=${until}.${await sign(until, env)}; Path=/api; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`
}

export const noCookie = `${NAME}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Strict`

export async function hasSession(request, env, now = Date.now()) {
  const value = (request.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(`${NAME}=`))?.slice(NAME.length + 1) || ''
  const [until, signature = ''] = value.split('.')
  return Number(until) > now && same(signature, await sign(until, env), env)
}

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
