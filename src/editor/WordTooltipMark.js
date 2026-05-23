import { Mark } from '@tiptap/core'

export const WordTooltipMark = Mark.create({
  name: 'wordTooltip',

  addAttributes() {
    return {
      sanityKey: { default: null },
      text: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'span.word-tooltip' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', {
      class: 'word-tooltip',
      title: HTMLAttributes.text || '',
      ...HTMLAttributes,
    }, 0]
  },
})
