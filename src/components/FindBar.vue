<script setup lang="ts">
// The editor's find / replace bar (lib/find.ts does the matching; Workspace.vue
// draws the highlights and does the replacing). A Replace toggle expands it
// into a second row with Replace (next) and Replace all.
import { ref, computed, nextTick, watch } from 'vue'
import { ArrowDown, ArrowUp, CaseSensitive, ChevronDown, ChevronRight, Regex, Replace, ReplaceAll, WholeWord, X } from '@lucide/vue'
import UiButton from './ui/UiButton.vue'
import type { FindOptions } from '../lib/find'

const props = defineProps<{ count: number; current: number; error?: string; note?: string }>()
const query = defineModel<string>('query', { required: true })
const replacement = defineModel<string>('replacement', { required: true })
const opts = defineModel<FindOptions>('opts', { required: true })
const showReplace = defineModel<boolean>('showReplace', { required: true })
const emit = defineEmits<{
  (e: 'next'): void
  (e: 'prev'): void
  (e: 'replace'): void
  (e: 'replace-all'): void
  (e: 'close'): void
}>()

const findInput = ref<HTMLInputElement>()
const replaceInput = ref<HTMLInputElement>()

/** Put the cursor in the find box (or the replace box), text selected for typing over. */
async function focus(which: 'find' | 'replace' = 'find') {
  await nextTick()
  const el = which === 'replace' ? replaceInput.value : findInput.value
  el?.focus()
  el?.select()
}
defineExpose({ focus })

watch(showReplace, (on) => on && void focus('replace'))

const status = computed(() => {
  if (props.note) return props.note
  if (props.error) return 'Bad pattern'
  if (!query.value) return ''
  if (!props.count) return 'No results'
  return `${props.current + 1} of ${props.count.toLocaleString()}`
})

function toggle(key: keyof FindOptions) {
  opts.value = { ...opts.value, [key]: !opts.value[key] }
}

function onFindKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (e.shiftKey) emit('prev')
    else emit('next')
  }
}
function onReplaceKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (e.ctrlKey || e.metaKey) emit('replace-all')
    else emit('replace')
  }
}
function onBarKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
}
</script>

<template>
  <div class="find-bar" role="search" @keydown="onBarKey">
    <div class="row">
      <UiButton
        size="compact"
        :icon-left="showReplace ? ChevronDown : ChevronRight"
        :aria-label="showReplace ? 'Hide replace' : 'Show replace'"
        :aria-expanded="showReplace"
        :title="showReplace ? 'Hide replace' : 'Replace (Ctrl+H)'"
        @click="showReplace = !showReplace"
      />
      <div class="field" :class="{ bad: !!error }">
        <input
          ref="findInput"
          v-model="query"
          type="text"
          placeholder="Find"
          aria-label="Find"
          spellcheck="false"
          :title="error ?? 'Enter: next · Shift+Enter: previous'"
          @keydown="onFindKey"
        />
        <UiButton size="tag" :icon-left="CaseSensitive" :active="opts.caseSensitive" aria-label="Match case" title="Match case" @click="toggle('caseSensitive')" />
        <UiButton size="tag" :icon-left="WholeWord" :active="opts.wholeWord" aria-label="Whole word" title="Match whole word" @click="toggle('wholeWord')" />
        <UiButton size="tag" :icon-left="Regex" :active="opts.regex" aria-label="Regular expression" title="Use regular expression" @click="toggle('regex')" />
      </div>
      <span class="status" :class="{ none: !!query && !count }" aria-live="polite">{{ status }}</span>
      <UiButton size="compact" :icon-left="ArrowUp" aria-label="Previous match" title="Previous match (Shift+Enter)" :disabled="!count" @click="emit('prev')" />
      <UiButton size="compact" :icon-left="ArrowDown" aria-label="Next match" title="Next match (Enter)" :disabled="!count" @click="emit('next')" />
      <UiButton size="compact" :icon-left="X" aria-label="Close find" title="Close (Esc)" @click="emit('close')" />
    </div>
    <div v-if="showReplace" class="row">
      <span class="indent" aria-hidden="true" />
      <div class="field">
        <input
          ref="replaceInput"
          v-model="replacement"
          type="text"
          placeholder="Replace"
          aria-label="Replace with"
          spellcheck="false"
          :title="opts.regex ? 'Enter: replace · Ctrl+Enter: replace all · $1, $2… insert groups' : 'Enter: replace · Ctrl+Enter: replace all'"
          @keydown="onReplaceKey"
        />
      </div>
      <UiButton size="compact" :icon-left="Replace" title="Replace this match and go to the next (Enter)" :disabled="!count" @click="emit('replace')">Replace</UiButton>
      <UiButton size="compact" :icon-left="ReplaceAll" title="Replace every match (Ctrl+Enter)" :disabled="!count" @click="emit('replace-all')">All</UiButton>
    </div>
  </div>
</template>

<style scoped>
.find-bar {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.35rem 0.4rem;
  border-bottom: 1px solid var(--paper-border);
  background: var(--paper-head);
}
.row {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  min-width: 0;
}
.indent {
  flex: 0 0 auto;
  width: 1.75rem; /* lines the replace box up under the find box */
}
.field {
  flex: 1 1 8rem;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.1rem;
  height: 1.75rem;
  padding: 0 0.15rem 0 0.5rem;
  border: 1px solid var(--btn-border);
  border-radius: var(--btn-radius);
  background: var(--paper-bg);
}
.field:focus-within {
  border-color: var(--accent-blue);
}
.field.bad {
  border-color: var(--danger);
}
.field input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--paper-text);
  font: inherit;
  font-size: 0.82rem;
}
.field input::placeholder {
  color: var(--paper-muted);
}
.status {
  flex: 0 0 auto;
  min-width: 4.5rem;
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
  color: var(--paper-muted);
  text-align: right;
  white-space: nowrap;
}
.status.none {
  color: var(--danger);
}
@media (max-width: 760px) {
  .status {
    min-width: 0;
  }
}
</style>
