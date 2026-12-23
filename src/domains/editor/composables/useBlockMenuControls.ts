import { computed, ref, type Ref } from 'vue'
import type { BlockMenuActionItem, BlockMenuTarget, TurnIntoType } from '../lib/tiptap/blockMenu/types'
import { canCopyAnchor, canTurnInto, matchesBlockFormat } from '../lib/tiptap/blockMenu/guards'
import { canMoveDown, canMoveUp } from '../lib/tiptap/blockMenu/actions'
import type { Editor } from '@tiptap/vue-3'

/**
 * useBlockMenuControls
 *
 * Purpose:
 * - Encapsulate block-menu target/action derivation.
 *
 * Responsibilities:
 * - Resolve action availability from the current gutter/menu target.
 * - Build enabled/disabled action rows for move/duplicate/delete/copy.
 * - Build "turn into" action rows from allowed block types.
 *
 * Boundary:
 * - This composable only derives menu state; command execution remains in the caller.
 */
export function useBlockMenuControls(options: {
  getEditor: () => Editor | null
  turnIntoTypes: TurnIntoType[]
  turnIntoLabels: Record<TurnIntoType, string>
  target: Ref<BlockMenuTarget | null>
  selectionTargets: Ref<BlockMenuTarget[]>
}) {
  const blockMenuIndex = ref(0)
  const actionTarget = computed(() => options.target.value)

  const actions = computed<BlockMenuActionItem[]>(() => {
    const editor = options.getEditor()
    const target = actionTarget.value
    const moveUp = Boolean(editor && target && canMoveUp(editor, target))
    const moveDown = Boolean(editor && target && canMoveDown(editor, target))

    return [
      { id: 'insert_above', actionId: 'insert_above', label: 'Insert above', disabled: !target },
      { id: 'insert_below', actionId: 'insert_below', label: 'Insert below', disabled: !target },
      { id: 'move_up', actionId: 'move_up', label: 'Move up', disabled: !moveUp },
      { id: 'move_down', actionId: 'move_down', label: 'Move down', disabled: !moveDown },
      { id: 'duplicate', actionId: 'duplicate', label: 'Duplicate', disabled: !target },
      { id: 'copy_anchor', actionId: 'copy_anchor', label: 'Copy anchor', disabled: !canCopyAnchor(target) },
      { id: 'delete', actionId: 'delete', label: 'Delete', disabled: !target?.canDelete }
    ]
  })

  const convertActions = computed<BlockMenuActionItem[]>(() => {
    const target = actionTarget.value
    const selection = options.selectionTargets.value
    const targets = selection.length > 1 ? selection : target ? [target] : []
    return options.turnIntoTypes.map((turnIntoType) => ({
      id: `turn_into:${turnIntoType}`,
      actionId: 'turn_into' as const,
      turnIntoType,
      label: options.turnIntoLabels[turnIntoType],
      active: targets.length > 0 && targets.every((entry) => matchesBlockFormat(entry, turnIntoType)),
      disabled: !target || targets.some((entry) => !canTurnInto(entry, turnIntoType))
    }))
  })

  return {
    blockMenuIndex,
    actionTarget,
    actions,
    convertActions
  }
}
