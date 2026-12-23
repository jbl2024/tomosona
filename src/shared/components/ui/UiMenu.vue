<script setup lang="ts">
import { onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{
  keyboard?: boolean
  className?: string
}>(), {
  className: ''
})

const rootEl = ref<HTMLElement | null>(null)

const emit = defineEmits<{ dismiss: [] }>()

function enabledItems() {
  return Array.from(rootEl.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
}

function focusFirst() {
  enabledItems()[0]?.focus({ preventScroll: true })
}

onMounted(() => {
  if (props.keyboard && !rootEl.value?.closest('details:not([open])')) focusFirst()
})

function navigate(event: KeyboardEvent) {
  if (!props.keyboard || event.defaultPrevented) return
  const key = event.key
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape', 'Tab'].includes(key)) return
  event.preventDefault()
  event.stopPropagation()
  if (key === 'Escape' || key === 'Tab') {
    emit('dismiss')
    return
  }
  const items = enabledItems()
  if (!items.length) return
  const index = items.findIndex((item) => item === document.activeElement)
  const next = key === 'Home' ? 0 : key === 'End' ? items.length - 1
    : (index + (key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
  items[next]?.focus()
}

defineExpose({
  rootEl,
  focusFirst,
  getRootEl: () => rootEl.value
})
</script>

<template>
  <div ref="rootEl" :class="['ui-menu', className]" role="menu" :data-menu-keyboard="keyboard || undefined" @keydown="navigate">
    <slot />
  </div>
</template>

<style scoped>
.ui-menu {
  border: 1px solid var(--menu-border);
  border-radius: var(--radius-lg);
  background: var(--menu-bg);
  box-shadow: var(--menu-shadow);
  padding: 0.375rem;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}
</style>
