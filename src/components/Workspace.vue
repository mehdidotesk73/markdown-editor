<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { renderMarkdown } from '../lib/markdown'
import { hydrateDiagrams } from '../lib/diagram'
import { hydrateCode } from '../lib/highlight'
import { useTheme } from '../lib/useTheme'
import type { Tab } from '../lib/useTabs'
import UiButton from './ui/UiButton.vue'
import FocusControls from './FocusControls.vue'
import { indentEdit } from '../lib/indent'
import { getView, saveView, clampSelection } from '../lib/tabView'
import { edgeOf, editorLineAt, previewTopOf, scrollFor, segmentAtLine, wordFractionAt, wordMiddleAt } from '../lib/scrollSync'
import { editorMetrics, editorWordBoxes, previewAnchors, previewWordBoxes } from '../lib/scrollSyncDom'
import { FolderOpen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Plug, TableOfContents } from '@lucide/vue'
import { previewZoom, ZOOM, DEFAULT_ZOOM } from '../lib/previewZoom'
import { findMatches, matchFrom, stepMatch, replacementAt, replaceAll, type FindOptions } from '../lib/find'
import FindBar from './FindBar.vue'
import ContentsPanel from './ContentsPanel.vue'
import { vJumpScroll } from '../lib/jumpScroll'
import { headingsOf, tocTree, tocRows } from '../lib/toc'
import UiSlider from './ui/UiSlider.vue'
import { useFocusShadow } from '../lib/focus/useFocusShadow'

// The split view for one tab: markdown source on the left, rendered preview
// on the right. Either side collapses to a thin rail — collapse the editor to
// read, collapse the preview to write. One side is always open.

const props = defineProps<{ tab: Tab }>()
defineEmits<{ (e: 'reconnect'): void; (e: 'relink'): void }>()


// ---- layout (a per-viewer convenience, so localStorage is fine) ------------

const LAYOUT_KEY = 'md-editor:layout'
interface Layout {
  /** The contents panel, left of the editor (collapsed to a rail by default). */
  contents?: boolean
  /** Its width in px, when open (dragged on the divider beside it). */
  contentsWidth?: number
  editor: boolean
  preview: boolean
  split: number // editor's share of the width, 0.2 – 0.8
}
function loadLayout(): Layout {
  try {
    const l = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '') as Layout
    if (typeof l.split === 'number' && (l.editor || l.preview)) return l
  } catch {
    /* first visit, or storage blocked */
  }
  return { contents: false, editor: true, preview: true, split: 0.5 }
}
const layout = ref<Layout>(loadLayout())
watch(
  layout,
  (l) => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(l))
    } catch {
      /* ignore */
    }
  },
  { deep: true },
)

function toggleEditor() {
  layout.value.editor = !layout.value.editor
  if (!layout.value.editor) layout.value.preview = true
}
function toggleContents() {
  layout.value.contents = !layout.value.contents
}
function togglePreview() {
  layout.value.preview = !layout.value.preview
  if (!layout.value.preview) layout.value.editor = true
}

defineExpose({ toggleEditor, togglePreview, layout, openFind })

const both = computed(() => layout.value.editor && layout.value.preview)
const gridColumns = computed(() => {
  const l = layout.value
  // The contents panel (or its rail) and a gap come first.
  const contents = `${l.contents ? `${l.contentsWidth ?? CONTENTS_DEFAULT}px` : 'var(--rail)'} 0.5rem `
  if (both.value) return contents + `minmax(0, ${l.split}fr) auto minmax(0, ${1 - l.split}fr)`
  return contents + (l.editor ? 'minmax(0, 1fr) auto var(--rail)' : 'var(--rail) auto minmax(0, 1fr)')
})

// ---- draggable divider -----------------------------------------------------

const root = ref<HTMLElement>()
const dragging = ref(false)
function startDrag(e: PointerEvent) {
  if (!both.value) return
  dragging.value = true
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
}
function onDrag(e: PointerEvent) {
  if (!dragging.value || !root.value) return
  // Across the editor and preview only — the contents column sits to their left.
  const ed = root.value.querySelector('.editor-pane')?.getBoundingClientRect()
  const pv = root.value.querySelector('.preview-pane')?.getBoundingClientRect()
  if (!ed || !pv) return
  const ratio = (e.clientX - ed.left) / (pv.right - ed.left)
  layout.value.split = Math.min(0.8, Math.max(0.2, ratio))
}
function endDrag() {
  dragging.value = false
}

// ---- editor ----------------------------------------------------------------

const textarea = ref<HTMLTextAreaElement>()
const preview = ref<HTMLElement>()

const html = computed(() => renderMarkdown(props.tab.content))

// Mermaid diagrams: the preview HTML carries placeholders; draw them after
// each render, and again when the look changes (they take the look's colours).
// Code blocks with a language get coloured once their grammar has loaded.
const { theme: look } = useTheme()
watch(
  [html, () => look.value.id, preview],
  () => {
    if (!preview.value) return
    void hydrateDiagrams(preview.value)
    void hydrateCode(preview.value)
  },
  { flush: 'post', immediate: true },
)
const words = computed(() => (props.tab.content.match(/\S+/g) ?? []).length)

// The focus shadow: trails the cursor and underlines its span in the preview.
const { supported: shadowSupported, frame: focusFrame } = useFocusShadow({
  tabId: computed(() => props.tab.id),
  text: computed(() => props.tab.content),
  html,
  textarea,
  preview,
})

// Tab inserts two spaces instead of leaving the editor. execCommand keeps the
// browser's undo history intact; setRangeText is the fallback.
// Tab / Shift+Tab: indent or outdent the selected lines (or insert an indent
// at the cursor). Goes through execCommand so it lands on the undo stack.
function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return
  e.preventDefault()
  const ta = e.target as HTMLTextAreaElement
  const edit = indentEdit(ta.value, ta.selectionStart, ta.selectionEnd, e.shiftKey)
  if (edit.from === edit.to && !edit.insert) return
  ta.setSelectionRange(edit.from, edit.to)
  const ok = edit.insert
    ? document.execCommand('insertText', false, edit.insert)
    : document.execCommand('delete')
  if (!ok) ta.setRangeText(edit.insert, edit.from, edit.to, 'end')
  ta.setSelectionRange(edit.selStart, edit.selEnd)
  props.tab.content = ta.value
}

function onInput(e: Event) {
  props.tab.content = (e.target as HTMLTextAreaElement).value
  rememberSelection()
}

// ---- where each file was left (lib/tabView.ts) -------------------------------

// While a tab's position is being put back, scroll events are ours: don't
// record them, and don't let the editor's scroll drag the preview along.
let restoring = false

function rememberSelection() {
  const ta = textarea.value
  if (ta && !restoring) saveView(props.tab.id, { selStart: ta.selectionStart, selEnd: ta.selectionEnd })
}

function onPreviewScroll() {
  if (!preview.value || restoring) return
  saveView(props.tab.id, { previewTop: preview.value.scrollTop })
}

/** Put the cursor and both panes back where this tab was left (top, the first time). */
async function restoreView() {
  restoring = true
  await nextTick()
  const v = getView(props.tab.id)
  const ta = textarea.value
  if (ta) {
    const [s, e] = v ? clampSelection(v, ta.value.length) : [0, 0]
    ta.setSelectionRange(s, e) // doesn't move focus
    ta.scrollTop = v?.editorTop ?? 0
  }
  if (preview.value) preview.value.scrollTop = v?.previewTop ?? 0
  // Let the scroll events from the lines above pass before recording again.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (preview.value && v) preview.value.scrollTop = v.previewTop
      restoring = false
    }),
  )
}

// ---- keeping the preview level with the editor (lib/scrollSync.ts) ----------
//
// The editor leads; the preview follows it but can be scrolled freely on its
// own (the user's choice) — the next scroll or edit in the editor brings it
// back. Both map onto source lines: the editor by measuring where each line
// starts (wrapped lines are taller), the preview by the data-line each rendered
// block carries. Within a block they match by word: the word at the editor's
// middle is, say, 70% of the way through its block's words; the preview is
// centred on the word 70% through the same block.

// A zoom change moves every block: put the preview back level with the editor.
watch(previewZoom, () => void nextTick(() => requestAnimationFrame(syncPreview)))

function syncPreview() {
  const ta = textarea.value
  const pv = preview.value
  if (!ta || !pv || !both.value || restoring) return
  const ed = editorMetrics(ta)
  const anchors = previewAnchors(pv, ed.tops.length)
  const y = ta.scrollTop + ta.clientHeight / 2
  const line = editorLineAt(ed.tops, y, ed.height)
  const i = segmentAtLine(anchors, line)
  let target = previewTopOf(anchors, line) // no words to go by: spread the lines over the block
  const block = anchors[i]
  if (block.el) {
    const end = anchors[i + 1]?.line ?? ed.tops.length
    const p = wordFractionAt(editorWordBoxes(ta, ed, block.line, end), y)
    const at = p === null ? null : wordMiddleAt(previewWordBoxes(pv, block.el as HTMLElement), p)
    if (at !== null) target = at
  }
  pv.scrollTop = scrollFor(target, pv.clientHeight, pv.scrollHeight, edgeOf(ta.scrollTop, ta.clientHeight, ta.scrollHeight))
}

function syncScroll() {
  const ta = textarea.value
  if (findLayer.value && ta) findLayer.value.scrollTop = ta.scrollTop
  if (!ta || restoring) return
  saveView(props.tab.id, { editorTop: ta.scrollTop })
  syncPreview()
}

// The preview's height changes as you type (and when a diagram is drawn): keep it level.
watch(html, () => requestAnimationFrame(syncPreview), { flush: 'post' })

// Switching tabs (or opening the workspace) → back to where that file was left.
watch(() => props.tab.id, () => void restoreView(), { immediate: true })
// A pane that was collapsed comes back as a new element: put it back in place too.
watch([textarea, preview], ([ta, pv], [oldTa, oldPv]) => {
  if ((ta && !oldTa) || (pv && !oldPv)) void restoreView()
})

// ---- contents panel (lib/toc.ts) ---------------------------------------------
//
// Every heading, nested under the nearest higher-level one. Clicking a heading
// scrolls the editor so its line is the top line (where the first line sits at
// the very top), with the cursor at its start; the preview follows as usual.

const CONTENTS_DEFAULT = 224 // px, 14rem
const contentsPane = ref<HTMLElement>()
const contentsDragging = ref(false)

/** The narrowest the panel may get: room for its header — the title and the collapse button. */
function contentsMin(): number {
  const head = contentsPane.value?.querySelector<HTMLElement>('.pane-head')
  if (!head) return 120
  const cs = getComputedStyle(head)
  const title = head.querySelector<HTMLElement>('.pane-title')
  const btn = head.querySelector<HTMLElement>('.ui-btn')
  const gaps = (parseFloat(cs.columnGap) || 0) * Math.max(0, head.children.length - 1)
  return Math.ceil(
    parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + (title?.scrollWidth ?? 0) + gaps + (btn?.offsetWidth ?? 0) + 4, // + the pane's border, rounding
  )
}
const contentsMax = () => Math.max(contentsMin(), Math.round(window.innerWidth * 0.4))
const clampContents = (w: number) => Math.min(contentsMax(), Math.max(contentsMin(), Math.round(w)))

function startContentsDrag(e: PointerEvent) {
  contentsDragging.value = true
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
}
function onContentsDrag(e: PointerEvent) {
  const pane = contentsPane.value
  if (!contentsDragging.value || !pane) return
  layout.value.contentsWidth = clampContents(e.clientX - pane.getBoundingClientRect().left)
}
// A width saved on a wider window (or before the minimum existed) is brought back in range on open.
watch(contentsPane, (el) => {
  if (el) layout.value.contentsWidth = clampContents(layout.value.contentsWidth ?? CONTENTS_DEFAULT)
})

const tocList = computed(() => (layout.value.contents ? tocRows(tocTree(headingsOf(props.tab.content))) : []))

async function goToLine(line: number) {
  if (!layout.value.editor) toggleEditor()
  await nextTick()
  const ta = textarea.value
  if (!ta) return
  const start = ta.value.split('\n').slice(0, line).reduce((n, l) => n + l.length + 1, 0)
  ta.focus({ preventScroll: true })
  ta.setSelectionRange(start, start) // before scrolling: moving the cursor can scroll on its own
  const top = editorMetrics(ta).tops[line] ?? 0
  ta.scrollTop = top - parseFloat(getComputedStyle(ta).paddingTop)
  rememberSelection()
}

// ---- find and replace (lib/find.ts) ------------------------------------------
//
// Ctrl/⌘+F opens the bar, Ctrl/⌘+H opens it with replace (App.vue routes the
// keys here). A textarea can't colour parts of its text, so the matches are
// drawn on a layer behind it — same font, padding, width and scroll — and show
// through the transparent textarea. Each match also gets a tick beside the
// scrollbar. Replacing goes through execCommand, so Ctrl+Z undoes it.

const findOpen = ref(false)
const showReplace = ref(false)
const findQuery = ref('')
const replacement = ref('')
const findOpts = ref<FindOptions>({ caseSensitive: false, wholeWord: false, regex: false })
const findBar = ref<InstanceType<typeof FindBar>>()
const findLayer = ref<HTMLElement>()
const current = ref(-1)
const findNote = ref('')
/** Where to look from when the matches change: the cursor, or the match last shown. */
let anchor = 0

const found = computed(() =>
  findOpen.value ? findMatches(props.tab.content, findQuery.value, findOpts.value) : { matches: [] },
)
const matches = computed(() => found.value.matches)

watch(matches, (m) => (current.value = matchFrom(m, anchor)))

function openFind(withReplace: boolean) {
  if (!layout.value.editor) toggleEditor()
  const ta = textarea.value
  const picked = ta ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : ''
  if (picked && !picked.includes('\n')) findQuery.value = picked // search for the selection
  anchor = ta?.selectionStart ?? 0
  showReplace.value = withReplace
  findOpen.value = true
  void findBar.value?.focus(withReplace && findQuery.value ? 'replace' : 'find')
  // The bar may only now exist: focus once it does.
  void nextTick(() => findBar.value?.focus(withReplace && findQuery.value ? 'replace' : 'find'))
}

function closeFind() {
  findOpen.value = false
  const ta = textarea.value
  const m = matches.value[current.value]
  ta?.focus({ preventScroll: true })
  if (ta && m) ta.setSelectionRange(m.start, m.end) // leave the last match selected, like VS Code
}

/** Select match i in the editor (without taking focus from the bar) and scroll it into view. */
function show(i: number) {
  current.value = i
  const m = matches.value[i]
  const ta = textarea.value
  if (!m || !ta) return
  anchor = m.start
  ta.setSelectionRange(m.start, m.end)
  void nextTick(() => {
    const mark = findLayer.value?.querySelector<HTMLElement>('mark.cur')
    if (!mark) return
    const top = mark.offsetTop
    if (top < ta.scrollTop + 40 || top > ta.scrollTop + ta.clientHeight - 60) ta.scrollTop = Math.max(0, top - ta.clientHeight / 3)
  })
}
const findNext = () => show(stepMatch(matches.value.length, current.value, 1))
const findPrev = () => show(stepMatch(matches.value.length, current.value, -1))

/** Put `text` in place of [from, to) as one undoable edit. */
function edit(from: number, to: number, text: string) {
  const ta = textarea.value
  if (!ta) return
  const top = ta.scrollTop
  ta.focus({ preventScroll: true })
  ta.setSelectionRange(from, to)
  const ok = text ? document.execCommand('insertText', false, text) : document.execCommand('delete')
  if (!ok) ta.setRangeText(text, from, to, 'end')
  props.tab.content = ta.value
  ta.scrollTop = top
}

/** Replace the current match, then go on to the next one. */
function replaceNext() {
  const m = matches.value[current.value]
  const ta = textarea.value
  if (!m || !ta) return
  const text = replacementAt(ta.value, m, findQuery.value, replacement.value, findOpts.value)
  anchor = m.start + text.length // the next match is looked for after what was just put in
  edit(m.start, m.end, text)
  void findBar.value?.focus('replace')
  void nextTick(() => current.value >= 0 && show(current.value))
}

function replaceEvery() {
  const ta = textarea.value
  if (!ta) return
  const r = replaceAll(ta.value, findQuery.value, replacement.value, findOpts.value)
  if (!r.count) return
  edit(0, ta.value.length, r.text) // one step on the undo stack
  ta.setSelectionRange(0, 0)
  findNote.value = `Replaced ${r.count.toLocaleString()}`
  setTimeout(() => (findNote.value = ''), 2500)
  void findBar.value?.focus('replace')
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The layer behind the editor: the same text, invisible, with each match marked. */
const layerHtml = computed(() => {
  if (!findOpen.value || !matches.value.length) return ''
  const text = props.tab.content
  let out = ''
  let at = 0
  matches.value.forEach((m, i) => {
    out += escapeHtml(text.slice(at, m.start)) + `<mark${i === current.value ? ' class="cur"' : ''}>${escapeHtml(text.slice(m.start, m.end))}</mark>`
    at = m.end
  })
  return out + escapeHtml(text.slice(at)) + '\n'
})

// The layer wraps exactly like the editor only at the same width (the textarea's, without its scrollbar).
const layerWidth = ref(0)
let layerRo: ResizeObserver | undefined
watch(textarea, (ta) => {
  layerRo?.disconnect()
  if (!ta) return
  layerRo = new ResizeObserver(() => (layerWidth.value = ta.clientWidth))
  layerRo.observe(ta)
  layerWidth.value = ta.clientWidth
})

/** Ticks beside the scrollbar: where each match sits in the whole text, as a fraction of its height. */
const ticks = ref<{ at: number; cur: boolean }[]>([])
watch(
  [layerHtml, layerWidth],
  () => {
    const layer = findLayer.value
    const ta = textarea.value
    if (!layer || !ta || !layerHtml.value) return void (ticks.value = [])
    layer.scrollTop = ta.scrollTop
    const height = ta.scrollHeight || 1
    const seen = new Map<number, { at: number; cur: boolean }>()
    layer.querySelectorAll<HTMLElement>('mark').forEach((mk) => {
      const at = Math.min(1, (mk.offsetTop + mk.offsetHeight / 2) / height)
      const key = Math.round(at * 400) // one tick per few pixels is plenty
      const cur = mk.classList.contains('cur')
      if (!seen.has(key) || cur) seen.set(key, { at, cur })
    })
    ticks.value = [...seen.values()]
  },
  { flush: 'post' },
)

onBeforeUnmount(() => layerRo?.disconnect())
onBeforeUnmount(endDrag)
</script>

<template>
  <section class="workspace">
    <div v-if="tab.access === 'needs-access'" class="banner" role="status">
      <span class="banner-mark" aria-hidden="true">⚠</span>
      <span>
        <strong>{{ tab.name }}</strong> was open last time. Allow access again to save it and
        pick up changes made outside the editor.
      </span>
      <UiButton size="compact" tone="attention" :icon-left="Plug" @click="$emit('reconnect')">Reconnect</UiButton>
      <UiButton
        size="compact"
        :icon-left="FolderOpen"
        title="If Reconnect doesn't work: pick the file again (your unsaved edits are kept)"
        @click="$emit('relink')"
      >
        Choose file…
      </UiButton>
    </div>

    <div
      ref="root"
      class="panes"
      :class="{ dragging: dragging || contentsDragging, 'editor-closed': !layout.editor, 'preview-closed': !layout.preview }"
      :style="{ '--cols': gridColumns }"
    >
      <!-- Contents -->
      <div v-if="layout.contents" ref="contentsPane" class="pane contents-pane">
        <header class="pane-head">
          <span class="pane-title">Contents</span>
          <span class="pane-meta" />
          <UiButton size="compact" :icon-left="PanelLeftClose" aria-label="Collapse contents" title="Collapse contents" @click="toggleContents" />
        </header>
        <ContentsPanel :rows="tocList" @go="goToLine" />
      </div>
      <button v-else class="rail" title="Show contents" aria-label="Show contents" @click="toggleContents">
        <TableOfContents class="rail-icon" aria-hidden="true" />
        <span class="rail-label">Contents</span>
      </button>
      <div
        v-if="layout.contents"
        class="divider"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize contents"
        title="Drag to resize · double-click to reset"
        @pointerdown="startContentsDrag"
        @pointermove="onContentsDrag"
        @pointerup="contentsDragging = false"
        @pointercancel="contentsDragging = false"
        @dblclick="layout.contentsWidth = CONTENTS_DEFAULT"
      />
      <span v-else aria-hidden="true" />

      <!-- Editor -->
      <div v-if="layout.editor" class="pane editor-pane">
        <header class="pane-head">
          <span class="pane-title">Markdown</span>
          <span class="pane-meta">{{ words }} {{ words === 1 ? 'word' : 'words' }}</span>
          <UiButton
            size="compact"
            :icon-left="PanelLeftClose"
            aria-label="Collapse editor (read focus)"
            title="Collapse editor — read focus"
            @click="toggleEditor"
          />
        </header>
        <FindBar
          v-if="findOpen"
          ref="findBar"
          v-model:query="findQuery"
          v-model:replacement="replacement"
          v-model:opts="findOpts"
          v-model:show-replace="showReplace"
          :count="matches.length"
          :current="current"
          :error="found.error"
          :note="findNote"
          @next="findNext"
          @prev="findPrev"
          @replace="replaceNext"
          @replace-all="replaceEvery"
          @close="closeFind"
        />
        <div class="source-wrap">
        <!-- Find highlights, drawn behind the (transparent) editor. -->
        <div
          v-if="findOpen && layerHtml"
          ref="findLayer"
          class="source find-layer"
          aria-hidden="true"
          :style="{ width: `${layerWidth}px` }"
          v-html="layerHtml"
        />
        <textarea
          ref="textarea"
          v-jump-scroll
          class="source thin-scroll"
          :value="tab.content"
          spellcheck="true"
          placeholder="# Start writing…"
          aria-label="Markdown source"
          @input="onInput"
          @select="rememberSelection"
          @keyup="rememberSelection"
          @mouseup="rememberSelection"
          @keydown="onKeydown"
          @scroll="syncScroll"
        />
        <div v-if="findOpen && ticks.length" class="find-ticks" aria-hidden="true">
          <span v-for="(t, i) in ticks" :key="i" :class="{ cur: t.cur }" :style="{ top: `${(t.at * 100).toFixed(2)}%` }" />
        </div>
        </div>
      </div>
      <button v-else class="rail" title="Show editor" aria-label="Show editor" @click="toggleEditor">
        <PanelLeftOpen class="rail-icon" aria-hidden="true" />
        <span class="rail-label">Markdown</span>
      </button>

      <div
        class="divider"
        :class="{ inert: !both }"
        role="separator"
        aria-orientation="vertical"
        @pointerdown="startDrag"
        @pointermove="onDrag"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @dblclick="layout.split = 0.5"
      />

      <!-- Preview -->
      <div v-if="layout.preview" class="pane preview-pane">
        <!-- Collapse button on the inner edge, mirroring the editor's. -->
        <header class="pane-head preview-head">
          <UiButton
            size="compact"
            :icon-left="PanelRightClose"
            aria-label="Collapse preview (edit focus)"
            title="Collapse preview — edit focus"
            @click="togglePreview"
          />
          <span class="pane-title">Preview</span>
          <span class="pane-meta" />
          <UiSlider
            v-model="previewZoom"
            class="zoom"
            :min="ZOOM.min"
            :max="ZOOM.max"
            :step="ZOOM.step"
            :reset="DEFAULT_ZOOM"
            :display="`${previewZoom}%`"
            label="Preview text size"
            title="Preview text size (double-click the value to reset)"
          />
          <FocusControls :supported="shadowSupported" :count="focusFrame?.count ?? 0" />
        </header>
        <div
          ref="preview"
          v-jump-scroll
          class="preview-scroll thin-scroll"
          tabindex="-1"
          @scroll="onPreviewScroll"
        >
          <!-- eslint-disable-next-line vue/no-v-html — sanitized by DOMPurify in lib/markdown.ts -->
          <article class="md-body" :style="{ fontSize: `${previewZoom / 100}rem`, '--zoom': previewZoom / 100 }" v-html="html" />
          <p v-if="!tab.content.trim()" class="empty-preview">Nothing to preview yet.</p>
        </div>
      </div>
      <button v-else class="rail" title="Show preview" aria-label="Show preview" @click="togglePreview">
        <PanelRightOpen class="rail-icon" aria-hidden="true" />
        <span class="rail-label">Preview</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.workspace {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1;
}

.banner {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0.5rem 0.5rem 0;
  padding: 0.45rem 0.6rem;
  border: 1px solid color-mix(in srgb, var(--warn) 50%, var(--border));
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--warn) 9%, var(--bg-elev));
  font-size: 0.85rem;
}
.banner > span:nth-child(2) {
  flex: 1;
}
.banner-mark {
  color: var(--warn);
}

.panes {
  --rail: 2.2rem;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: var(--cols);
  grid-template-rows: minmax(0, 1fr);
  padding: 0.5rem;
  gap: 0;
}
.panes.dragging {
  cursor: col-resize;
  user-select: none;
}

.pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--paper-bg);
  color: var(--paper-text);
  border: 1px solid var(--paper-border);
  border-radius: var(--radius);
  overflow: hidden;
}

.pane-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.5rem;
  padding: 0 0.35rem 0 0.8rem;
  border-bottom: 1px solid var(--paper-border);
  background: var(--paper-head);
}
/* Collapse buttons sit on the paper, so they take its colours. */
/* Collapse buttons: the shared glass button, with label colours from the paper. */
.pane-head :deep(.ui-btn) {
  --c: var(--paper-muted);
}
.pane-head :deep(.ui-btn:hover) {
  --c: var(--paper-text);
}
.preview-head {
  padding: 0 0.35rem;
}
/* The focus dropdown is positioned against the preview pane. */
.preview-pane {
  position: relative;
}
.pane-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--paper-muted);
}
.pane-meta {
  flex: 1;
  min-width: 0;
  font-size: 0.72rem;
  color: var(--paper-muted);
}

/* The editor sits over its find-highlight layer, so its own fill is transparent. */
.source-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  background: var(--paper-bg);
}
.source-wrap > textarea.source {
  background: transparent;
  position: relative;
  z-index: 1;
}
.source-wrap > .find-layer {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  overflow: hidden;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  color: transparent;
  pointer-events: none;
  z-index: 0;
}
.find-layer :deep(mark) {
  color: transparent;
  background: var(--find-hit);
  border-radius: 2px;
}
.find-layer :deep(mark.cur) {
  background: var(--find-current);
  box-shadow: 0 0 0 1px var(--find-current-edge);
}
/* One tick per match beside the scrollbar; the current one stronger. */
.find-ticks {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 10px; /* the scrollbar's gutter (.thin-scroll) */
  pointer-events: none;
  z-index: 2;
}
.find-ticks span {
  position: absolute;
  right: 1px;
  width: 8px;
  height: 2px;
  margin-top: -1px;
  border-radius: 1px;
  background: var(--find-tick);
}
.find-ticks span.cur {
  height: 3px;
  background: var(--find-current-edge);
}
.source {
  flex: 1;
  width: 100%;
  resize: none;
  padding: 1rem 1.1rem 40vh;
  border: 0;
  border-radius: 0;
  background: var(--paper-bg);
  color: var(--paper-text);
  caret-color: var(--accent-blue);
  font-family: var(--mono);
  font-size: 0.9rem;
  line-height: 1.6;
  tab-size: 2;
}
.source:focus {
  outline: none;
}
.source::placeholder {
  color: var(--paper-muted);
}
.pane ::selection {
  background: var(--paper-selection);
}

.preview-scroll:focus {
  outline: none; /* focusable only so arrow keys / Page Down scroll it */
}
.preview-scroll {
  flex: 1;
  overflow: auto;
  padding: 1.2rem 1.6rem 40vh;
}
/* Lines run the full width of the pane: widen the pane for longer lines. */
.preview-scroll .md-body {
  margin: 0;
}
.zoom {
  margin-right: 0.3rem;
}
.empty-preview {
  color: var(--paper-muted);
  font-style: italic;
  text-align: center;
  margin-top: 3rem;
}

.divider {
  width: 0.5rem;
  cursor: col-resize;
  position: relative;
  touch-action: none;
}
.divider::after {
  content: '';
  position: absolute;
  inset: 25% 0.2rem;
  border-radius: 1px;
  background: transparent;
  transition: background 0.12s;
}
.divider:hover::after,
.panes.dragging .divider::after {
  background: var(--accent-blue);
}
.divider.inert {
  cursor: default;
}
.divider.inert::after {
  display: none;
}

.panes {
}
.rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 0.6rem 0;
  border: 1px solid var(--paper-border);
  border-radius: var(--radius);
  background: var(--paper-head);
  color: var(--paper-muted);
}
.rail:hover {
  color: var(--paper-text);
  border-color: var(--accent-blue);
}
.rail-icon {
  width: 1rem;
  height: 1rem;
  stroke-width: 1.75;
}
.rail-label {
  writing-mode: vertical-rl;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

/* Narrow screens: panes stay side by side, with tighter padding. */
@media (max-width: 760px) {
  .panes {
    padding: 0.35rem;
  }
  .source {
    padding: 0.75rem 0.7rem 2rem;
  }
  .preview-scroll {
    padding: 0.8rem 0.8rem 2rem;
  }
  /* Narrow panes: a shorter track. */
  .zoom {
    --slider-width: 2.25rem;
  }
}
</style>
