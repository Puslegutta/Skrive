import { hasSession, json, newCookie, noCookie, passcodeFits } from '../../server/session.js'

const WAIT = 800 // slows down guessing

export async function onRequestGet({ request, env }) {
  return (await hasSession(request, env)) ? json(200, { ok: true }) : json(401, { message: 'Logg inn på nytt.' })
}

export async function onRequestPost({ request, env }) {
  const { passcode } = await request.json().catch(() => ({}))
  if (typeof passcode === 'string' && (await passcodeFits(passcode, env))) return json(200, { ok: true }, { 'Set-Cookie': await newCookie(env) })
  await new Promise(done => setTimeout(done, WAIT))
  return json(401, { message: 'Feil passord' })
}

export const onRequestDelete = () => json(200, { ok: true }, { 'Set-Cookie': noCookie })
