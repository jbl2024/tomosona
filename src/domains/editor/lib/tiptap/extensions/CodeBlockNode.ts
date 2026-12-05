import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import CodeBlockNodeView from '../../../components/editor/tiptap/CodeBlockNodeView.vue'
import { codeBlockLowlight } from '../codeBlockLowlight'

export const CodeBlockNode = CodeBlockLowlight.configure({
  lowlight: codeBlockLowlight,
  defaultLanguage: 'plaintext',
  exitOnTripleEnter: false,
  enableTabIndentation: true,
  tabSize: 2
}).extend({
  addNodeView() {
    return VueNodeViewRenderer(CodeBlockNodeView as never, {
      contentDOMElementTag: 'code'
    })
  }
})
