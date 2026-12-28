import { DATASET, PROJECT_ID } from '../../../src/config/project.js'
import { hasSession, json } from '../../../server/session.js'

// Reading and saving documents in our own dataset, and nothing else
const ALLOWED = {
  query: ['GET', 'POST'],
  mutate: ['POST'],
}

export async function onRequest({ request, env, params }) {
  if (!(await hasSession(request, env))) return json(401, { message: 'Logg inn på nytt.' })
  const [version, data, action, dataset, ...more] = params.path || []
  const fits = /^v\d{4}-\d{2}-\d{2}$/.test(version) && data === 'data' && dataset === DATASET && !more.length
  if (!fits || !Object.hasOwn(ALLOWED, action) || !ALLOWED[action].includes(request.method)) return json(404, { message: 'Finnes ikke.' })
  const answer = await fetch(`https://${PROJECT_ID}.api.sanity.io/${version}/data/${action}/${dataset}${new URL(request.url).search}`, {
    method: request.method,
    headers: { Authorization: `Bearer ${env.SANITY_TOKEN}`, 'Content-Type': 'application/json' },
    ...(request.method === 'POST' && { body: await request.text() }),
  })
  return new Response(answer.body, {
    status: answer.status,
    headers: { 'Content-Type': answer.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' },
  })
}
