// The content of a round without the keys the editor makes up, so opening a round does not count as a change.
const KEEP = { transitionIn: 'in', transitionOut: 'out', wordTooltip: 'word', helpText: 'word' }

function field(blocks) {
  if (typeof blocks === 'string') return blocks
  const [block] = blocks || []
  const defs = new Map((block?.markDefs || []).map(d => [d._key, d]))
  const parts = []
  for (const span of block?.children || []) {
    if (!span.text) continue
    const marks = (span.marks || []).map(m => {
      const def = defs.get(m)
      return def ? `${KEEP[def._type] || def._type}:${def.text || ''}` : m
    }).sort().join('|')
    const last = parts.at(-1)
    if (last?.[1] === marks) last[0] += span.text
    else parts.push([span.text, marks])
  }
  return parts.length ? parts : ''
}

export function contentOf(round) {
  if (!round) return ''
  const questions = (round.questions || []).map(q => [
    q._key, field(q.question), field(q.answer), field(q.extraInfo), (q.options || []).filter(Boolean),
    q.transitionIn || '', q.transitionOut || '', q.source || '', !!q.shouldHaveImage, q.imageNote || '', q.gap ?? '', q.asker || '',
  ])
  return JSON.stringify([round.status || 'draft', round.roundNumber || null, round.cardPitch || '', round.note || '', questions])
}
