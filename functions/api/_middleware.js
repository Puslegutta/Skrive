import { isReady, json } from '../../server/session.js'

export async function onRequest({ request, env, next }) {
  if (!isReady(env)) return json(503, { message: 'Skrive mangler nøkkel eller passord på serveren.' })
  const origin = request.headers.get('Origin')
  if (request.method !== 'GET' && origin !== new URL(request.url).origin) return json(403, { message: 'Ikke tillatt herfra.' })
  return next()
}
