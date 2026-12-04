<script setup lang="ts">
// The contents list, left of the editor (Workspace.vue draws the pane around
// it): every heading, each nested under the nearest higher-level heading above
// it (lib/toc.ts). Clicking one makes its line the editor's top line.
import type { TocRow } from '../lib/toc'
import { vJumpScroll } from '../lib/jumpScroll'

defineProps<{ rows: TocRow[] }>()
const emit = defineEmits<{ (e: 'go', line: number): void }>()
</script>

<template>
    <nav v-jump-scroll class="contents-scroll thin-scroll" aria-label="Document contents">
      <ul v-if="rows.length" class="toc">
        <li v-for="r in rows" :key="r.line" :style="{ '--depth': r.depth }" :class="[`h${r.level}`, { top: r.depth === 0 }]">
          <button type="button" class="toc-link" :title="`${r.text} (line ${r.line + 1})`" @click="emit('go', r.line)">
            {{ r.text }}
          </button>
        </li>
      </ul>
      <p v-else class="empty">No headings yet. Start a line with <code>#</code> to add one.</p>
    </nav>
</template>

<style scoped>
.contents-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0.4rem 0.3rem 2rem;
}
.toc {
  list-style: none;
  margin: 0;
  padding: 0;
}
.toc li {
  /* Each nesting level steps in, with a faint guide line down the left of its group. */
  padding-left: calc(var(--depth) * 0.85rem);
  background: linear-gradient(var(--paper-border), var(--paper-border)) no-repeat calc(var(--depth) * 0.85rem - 0.45rem) 0 / 1px 100%;
}
.toc li.top {
  background: none;
}
/* A plain text row, not a chrome button: the list reads like the document's outline. */
.toc-link {
  display: block;
  width: 100%;
  padding: 0.22rem 0.45rem;
  border: 0;
  border-radius: calc(var(--btn-radius) - 0.05rem);
  background: none;
  color: var(--paper-text);
  font: inherit;
  font-size: 0.8rem;
  line-height: 1.35;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.toc-link:hover {
  background: var(--btn-bg-hover);
}
.toc-link:focus-visible {
  outline: 2px solid var(--accent-blue);
  outline-offset: -2px;
}
.toc li.h1 > .toc-link {
  font-weight: 650;
}
.toc li:not(.h1):not(.h2) > .toc-link {
  color: var(--paper-muted);
}
.empty {
  margin: 0.6rem 0.5rem;
  font-size: 0.78rem;
  color: var(--paper-muted);
}
.empty code {
  font-family: var(--mono);
}
</style>
