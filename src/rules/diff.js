// What changed between two texts, word by word, like in a git log.
const pieces = text => text.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) || []

/** [{ kind: 'same' | 'gone' | 'new', text }]. The parts that are not new make the old text, those that are not gone the new. */
export function diffWords(from, to) {
  const [a, b] = [pieces(from), pieces(to)]
  // How much the rest of the two texts have in common, from every place
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
  const steps = []
  let [i, j] = [0, 0]
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) steps.push(['same', a[i++], j++])
    else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) steps.push(['gone', a[i++]])
    else steps.push(['new', b[j++]])
  }
  return tidy(steps.map(([kind, text]) => ({ kind, text })))
}

/** A lone word or a space between two changes belongs to the change, so a rewritten sentence does not look like confetti. */
function tidy(steps) {
  const groups = []
  for (const { kind, text } of steps) {
    const same = kind === 'same'
    if (groups.at(-1)?.same !== same) groups.push({ same, gone: '', fresh: '' })
    if (kind !== 'new') groups.at(-1).gone += text
    if (kind !== 'gone') groups.at(-1).fresh += text
  }
  const joined = []
  groups.forEach((g, i) => {
    const lone = g.same && i > 0 && i < groups.length - 1 && (g.gone.match(/[\p{L}\p{N}]+/gu) || []).length < 2
    const last = joined.at(-1)
    if (last && !last.same && (lone || !g.same)) {
      last.gone += g.gone
      last.fresh += g.fresh
    } else joined.push({ ...g })
  })
  return joined.flatMap(g => (g.same ? [{ kind: 'same', text: g.gone }] : [{ kind: 'gone', text: g.gone }, { kind: 'new', text: g.fresh }].filter(p => p.text)))
}
