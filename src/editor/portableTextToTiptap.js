const KNOWN_ANNOTATION_TYPES = new Set(['transitionIn', 'transitionOut', 'wordTooltip', 'helpText'])
const KNOWN_DECORATOR_TYPES = new Set(['strong'])

const DECORATOR_TO_TIPTAP = {
  strong: 'bold',
}

/**
 * Convert a Sanity Portable Text block (single block) into a TipTap-compatible
 * JSON document. Returns { doc, preservedMarkDefs } where preservedMarkDefs
 * contains any markDefs not handled by our known mark types.
 */
export function portableTextToTiptap(block) {
  if (!block || !block.children || block.children.length === 0) {
    return {
      doc: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: '' }],
          },
        ],
      },
      preservedMarkDefs: [],
    }
  }

  const markDefs = block.markDefs || []
  const markDefsByKey = new Map(markDefs.map((md) => [md._key, md]))

  const preservedMarkDefs = markDefs.filter(
    (md) => !KNOWN_ANNOTATION_TYPES.has(md._type)
  )

  // TipTap does not accept empty text nodes
  const content = block.children.filter((child) => child.text).map((child) => {
    const node = { type: 'text', text: child.text || '' }
    const marks = []

    for (const markRef of child.marks || []) {
      if (KNOWN_DECORATOR_TYPES.has(markRef)) {
        marks.push({ type: DECORATOR_TO_TIPTAP[markRef] })
      } else {
        const markDef = markDefsByKey.get(markRef)
        if (markDef && KNOWN_ANNOTATION_TYPES.has(markDef._type)) {
          const attrs = { sanityKey: markDef._key }
          // Map legacy helpText to wordTooltip
          const markType = markDef._type === 'helpText' ? 'wordTooltip' : markDef._type
          if (markType === 'wordTooltip') {
            attrs.text = markDef.text || ''
          }
          marks.push({ type: markType, attrs })
        }
        // Unknown annotation marks are silently skipped from inline marks
        // but their markDefs are preserved in preservedMarkDefs
      }
    }

    if (marks.length > 0) {
      node.marks = marks
    }

    return node
  })

  return {
    doc: {
      type: 'doc',
      content: [{ type: 'paragraph', content }],
    },
    preservedMarkDefs,
  }
}
