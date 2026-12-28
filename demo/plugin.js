// `npm run demo`: Skrive with a copy of the public rounds, kept in memory. Nothing is saved, and no login is needed.
import { DATASET, PROJECT_ID } from '../src/config/project.js'

const API = `https://${PROJECT_ID}.api.sanity.io/v2026-05-14/data/query/${DATASET}`

async function startingPoint() {
  const answer = await fetch(`${API}?query=${encodeURIComponent('*[_type == "iddiotRound"]')}`)
  const docs = (await answer.json()).result
  const second = docs.find(d => d.roundNumber === 2)
  // One book edition from the start, so both places have something to show
  if (second) docs.push({ ...second, _id: 'bok.demo', _type: 'iddiotBookRound', status: 'draft', appRound: second._id, questions: second.questions.map(({ options, ...q }) => ({ ...q, origin: `${second._id}:${q._key}` })) })
  return docs
}

function query(docs, groq, params) {
  const all = type => docs.filter(d => d._type === type).sort((a, b) => (a.roundNumber || 0) - (b.roundNumber || 0))
  if (groq.includes('"rounds":')) return { rounds: [...all('iddiotRound'), ...all('iddiotBookRound')], open: all('iddiotSuggestion').filter(s => s.state === 'open') }
  if (groq.includes('"lately":')) {
    const decided = docs.filter(d => d._type === 'iddiotSuggestion' && d.state !== 'open').sort((a, b) => b.decidedAt.localeCompare(a.decidedAt))
    return { here: decided.filter(d => d.state === 'used' && d.roundId === params.id), lately: decided }
  }
  if (params.id) return docs.find(d => d._id === params.id) || null
  const type = /_type == "(\w+)"/.exec(groq)?.[1]
  return all(type).map(d => ({ ...d, questionCount: d.questions?.length, firstQuestion: d.questions?.[0]?.question }))
}

let last = 0
function mutate(docs, { create, delete: gone, patch }) {
  const _rev = `demo${++last}`
  if (create) {
    const id = create._id || ''
    const doc = { ...create, _id: !id || id.endsWith('.') ? `${id}demo${last}` : id, _rev }
    docs.push(doc)
    return { id: doc._id, document: doc }
  }
  const at = docs.findIndex(d => d._id === (gone || patch).id)
  if (at < 0) return null
  if (gone) return { id: docs.splice(at, 1)[0]._id }
  if (patch.ifRevisionID && patch.ifRevisionID !== docs[at]._rev) return null
  const doc = { ...docs[at], ...patch.set, _rev }
  for (const field of patch.unset || []) delete doc[field]
  docs[at] = doc
  return { id: doc._id, document: doc }
}

export default function demo() {
  return {
    name: 'demo',
    async configureServer(server) {
      const docs = await startingPoint()
      server.middlewares.use('/api', async (req, res) => {
        const send = (status, body) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(body))
        }
        const url = new URL(req.url, 'http://localhost')
        let text = ''
        for await (const part of req) text += part
        if (url.pathname === '/session') return send(200, { ok: true })
        const body = text ? JSON.parse(text) : {}
        if (url.pathname.includes('/data/mutate/')) {
          const results = body.mutations.map(m => mutate(docs, m))
          return results.includes(null) ? send(409, { message: 'Endret et annet sted' }) : send(200, { transactionId: 'demo', results })
        }
        const params = body.params || Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith('$')).map(([k, v]) => [k.slice(1), JSON.parse(v)]))
        send(200, { result: query(docs, body.query || url.searchParams.get('query') || '', params) })
      })
    },
  }
}
