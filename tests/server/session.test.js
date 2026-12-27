// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasSession, newCookie } from '../../server/session.js'
import { onRequest as guard } from '../../functions/api/_middleware.js'
import { onRequestPost as login } from '../../functions/api/session.js'
import { onRequest as sanity } from '../../functions/api/sanity/[[path]].js'

const env = { SANITY_TOKEN: 'token-for-tests', PASSCODE: 'a-long-test-passcode' }
const HOME = 'https://skrive.test'
const ask = (path, init = {}) => new Request(HOME + path, init)
const cookie = async (e = env, now) => ({ Cookie: (await newCookie(e, now)).split(';')[0] })

afterEach(() => vi.unstubAllGlobals())

describe('session', () => {
  it('holds for a month, and not after', async () => {
    const headers = await cookie()
    expect(await hasSession(ask('/', { headers }), env)).toBe(true)
    expect(await hasSession(ask('/', { headers }), env, Date.now() + 31 * 864e5)).toBe(false)
  })
  it('refuses a missing, changed or outdated cookie', async () => {
    const { Cookie } = await cookie()
    expect(await hasSession(ask('/'), env)).toBe(false)
    expect(await hasSession(ask('/', { headers: { Cookie: Cookie.replace(/=\d/, '=9') } }), env)).toBe(false)
    expect(await hasSession(ask('/', { headers: { Cookie: 'skrive=9999999999999.' } }), env)).toBe(false)
    expect(await hasSession(ask('/', { headers: { Cookie } }), { ...env, PASSCODE: 'another-passcode' })).toBe(false)
  })
  it('gives a cookie for the right passcode only', async () => {
    const post = passcode => login({ request: ask('/api/session', { method: 'POST', body: JSON.stringify({ passcode }) }), env })
    const [right, wrong, none] = await Promise.all([post(env.PASSCODE), post('wrong'), post(undefined)])
    expect(right.headers.get('Set-Cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict/)
    expect([right.status, wrong.status, none.status]).toEqual([200, 401, 401])
    expect(wrong.headers.get('Set-Cookie')).toBeNull()
  })
})

describe('guard', () => {
  const next = () => new Response('ok')
  it('is closed until both secrets are set', async () => {
    expect((await guard({ request: ask('/api/session'), env: {}, next })).status).toBe(503)
    expect((await guard({ request: ask('/api/session'), env: { ...env, PASSCODE: 'short' }, next })).status).toBe(503)
    expect((await guard({ request: ask('/api/session'), env, next })).status).toBe(200)
  })
  it('refuses changes from other sites', async () => {
    const from = Origin => guard({ request: ask('/api/session', { method: 'POST', headers: Origin ? { Origin } : {} }), env, next })
    expect((await from('https://evil.test')).status).toBe(403)
    expect((await from()).status).toBe(403)
    expect((await from(HOME)).status).toBe(200)
  })
})

describe('sanity', () => {
  const call = async (path, init = {}, headers) => {
    const upstream = vi.fn(async () => new Response('{"result":[]}', { headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', upstream)
    const answer = await sanity({ request: ask(`/api/sanity/${path}`, { ...init, headers: headers ?? (await cookie()) }), env, params: { path: path.split('?')[0].split('/') } })
    return { answer, upstream }
  }
  it('needs a login', async () => {
    const { answer, upstream } = await call('v2026-05-14/data/query/production?query=*', {}, {})
    expect(answer.status).toBe(401)
    expect(upstream).not.toHaveBeenCalled()
  })
  it('passes on reading and saving, with the token added here', async () => {
    const read = await call('v2026-05-14/data/query/production?query=*')
    expect(read.upstream.mock.calls[0][0]).toBe('https://zlkgs6oe.api.sanity.io/v2026-05-14/data/query/production?query=*')
    expect(read.upstream.mock.calls[0][1].headers.Authorization).toBe('Bearer token-for-tests')
    const save = await call('v2026-05-14/data/mutate/production', { method: 'POST', body: '{"mutations":[]}' })
    expect(save.upstream.mock.calls[0][1].body).toBe('{"mutations":[]}')
    expect(JSON.stringify([...save.answer.headers])).not.toContain('token')
  })
  it('passes on nothing else', async () => {
    for (const [path, method] of [['v2026-05-14/data/query/other', 'GET'], ['v2026-05-14/data/mutate/production', 'GET'], ['v2026-05-14/data/export/production', 'GET'], ['v2026-05-14/projects', 'GET'], ['v2026-05-14/data/constructor/production', 'GET'], ['x@evil.test/data/query/production', 'GET']]) {
      const { answer, upstream } = await call(path, { method })
      expect(answer.status, path).toBe(404)
      expect(upstream).not.toHaveBeenCalled()
    }
  })
})
