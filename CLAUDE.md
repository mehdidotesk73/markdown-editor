# CLAUDE.md

Guidance for any Claude session working in this repo. Read this first. The
repeatable procedures live in `.claude/skills/` — `finish-setup` for one-time
setup, `ship-feature` for every change after that.

## What this is

A Vue 3 + TypeScript + Vite single-page app (also a PWA), hosted on Netlify, that
edits **markdown files on the user's own computer**. Nothing is uploaded: the static site
runs in the browser and reads/writes local files through the File System Access API.

UI structure:

- **Top bar** — title, file actions (Open, Save, Save as…, Export PDF), theme toggle
  (Dark / Light + a look menu), Help.
- **Tab bar** — one tab per open file; amber name = unsaved, ⚠ = needs reconnecting, italic =
  not linked to a file yet; ＋ makes a new document. **Drag a tab to reorder** (mouse / pen; past 5px, so a
  click still picks it — touch keeps swiping the bar), swaps with a neighbour once the gap left behind is wider than what's still showing of the tab it covers —
  its front edge past that tab's middle (the user's rule; centre-past-centre felt late for wide tabs) —
  or Ctrl/⌘+Shift+← / → on a focused tab; the order is kept
  across reloads (`move()` in `useTabs.ts`, `lib/tabOrder.ts` tested).
- **Contents panel** (left of the editor; `ContentsPanel.vue` + `lib/toc.ts`, tested) — collapsed to a rail by
  default (`layout.contents`, remembered with the layout). Lists every heading from the same tree the preview
  renders (setext too; a `#` in code isn't one), each nested under the nearest higher-level heading above it,
  indented with a faint guide line per level. Clicking one makes its line the editor's **top line** (scrollTop =
  that line's measured top − the editor's top padding) with the cursor at its start; the preview follows.
  Its rows are plain text links (an outline, not chrome), so they're styled in place rather than `UiButton`s.
  **Resizable** on the divider beside it (`layout.contentsWidth`, px, default 224; double-click resets): never
  narrower than its header needs — title + collapse button, measured (`contentsMin`) — nor wider than 40% of
  the window. No heading count in the header (the user found it unclear).
  The grid's first two tracks are the contents column and a gap, so the editor ⇄ preview divider measures across
  the two panes only.
- **Workspace** (`Workspace.vue`) — markdown source (left) and rendered preview (right),
  with a draggable divider. Either pane collapses to a thin rail: editor collapsed = read
  focus, preview collapsed = edit focus. Always side by side (left/right), even on a phone.
  **Scroll sync is by content, not percentage** (`lib/scrollSync.ts`, tested): every preview block carries
  `data-line` (its source line); the editor's line tops are measured in an invisible copy (wrapped lines
  count). **The editor leads; the preview follows but can be scrolled freely** (the user's choice — it was
  two-way briefly); the next editor scroll or edit brings it back. **Within a block the match is by word**
  (the user's idea): the word at the editor's middle is k of N in its block → the preview centres on
  the word at k/N of the same block's rendered words (`scrollSyncDom.ts` measures word boxes: a mirror of
  the textarea with word spans; Ranges over the preview's text, skipping nested blocks and KaTeX MathML).
  Wordless blocks (diagram, formula, image) spread their lines over their height; top/bottom pin together.
  The preview's lines run the **full width of the pane** (no max-width cap — the user wants text to wrap to
  whatever room there is). A **zoom slider** in the Preview header (50–200% in 5s, value shown beside it, double-click
  the value → 100%; `lib/previewZoom.ts`, localStorage `md-editor:preview-zoom`) scales `.md-body`'s font size;
  everything in it is in em, so headings, code and math follow. Mermaid diagrams are sized in px with their own
  16px text (em inside the SVG can't follow), so `scaleWithText` (`diagram.ts`) rewrites their size as
  `min(100%, Npx × var(--zoom))`; `--zoom` is set on the preview's `.md-body` (1 elsewhere). The user chose a low-profile slider (like
  ReUI's) over − / dropdown / +. **Sliders go through `components/ui/UiSlider.vue`** (hairline track, filled
  part, small round thumb, value beside it, tokens only). **On/off settings go through `components/ui/UiSwitch.vue`**
  (a pill switch with its label beside it, like daisyUI's toggle — the user's pick over a highlighted button; a
  checkbox with `role="switch"`; on = the main-action fill).
  **Scrollbars are minimal** (like shadcn's scroll area; the user's pick): `.thin-scroll` in `vars.css` — a 10px
  gutter, 4px rounded thumb (6px under the pointer), no track or arrows, `--scroll-thumb*` tokens; native
  scrolling. On the contents list, editor and preview. Chromium uses the `::-webkit-scrollbar` parts (only while
  `scrollbar-width` / `scrollbar-color` are unset on that element); Firefox gets those standard properties. **Click-to-jump** (`lib/jumpScroll.ts`, `v-jump-scroll`, tested): a press anywhere on the bar
  puts the thumb's middle under the pointer and drags it from there; a press on the thumb drags it from the point
  grabbed. Every press on the bar is handled in code, not by the browser (a textarea's own thumb drag jumped to
  the top in Chromium; its track paging repeats from `mousedown`, so that's cancelled too). The
  find ticks sit in that 10px gutter. Playwright hides scrollbars by default — launch with
  `ignoreDefaultArgs: ['--hide-scrollbars']` to see them.
  **Find / replace** (`FindBar.vue` + `lib/find.ts`, tested): Ctrl/⌘+F opens the bar over the editor and Ctrl/⌘+H
  (or ⌘⌥F — ⌘H hides the app on a Mac) opens it with replace — both instead of the browser's own (App.vue routes
  the keys to `openFind`). Match case / whole word / regex toggles, "n of N", Enter / Shift+Enter, Esc closes
  (leaving the match selected). A Replace toggle expands a second row: Replace (this match, then the next) and
  All. Every replace goes through `execCommand`, so Ctrl+Z undoes it (Replace all is one step). A textarea can't
  colour parts of its text, so matches are drawn on a layer behind it (`.find-layer`: same class/font/padding,
  width = the textarea's `clientWidth`, scroll kept level) and show through the transparent textarea; each
  match also gets a tick beside the scrollbar (`--find-*` tokens). The layer shares the `source` class — scope
  editor-only rules to `textarea.source` (an unscoped rule once laid the two out side by side).
  Each tab remembers its cursor/selection and both panes' scroll (`lib/tabView.ts`, localStorage
  `md-editor:views`, pruned on close), so switching tabs or reloading returns to where you were.
- **Empty state** — Open a file / New file, shown when no tabs are open.
- **New document:** ＋, New file and Ctrl/⌘+Alt+N all call `newDocument()` (`useTabs.ts`) — one path.
  It opens prefilled with `docs/focus-shadow-showcase.md` (imported `?raw`), counted as unchanged
  until edited: first **Useful patterns** (to-dos, nested workflows, database tables + schema + ER
  diagram, tables as UML-style code blocks + a Mermaid classDiagram, flowchart, math, code, tables,
  callouts, a decision record — standard syntax, extras marked),
  then the Focus guide.

How files work (see `src/lib/fileAccess.ts`, `src/lib/useTabs.ts`):

- **Chromium (Chrome, Edge, Brave, Arc):** Open stores a `FileSystemFileHandle` per tab; Save
  writes straight back to that file. Handles + drafts persist in IndexedDB (`idb-keyval`), so
  tabs survive reloads. After a reload the browser usually needs one click (**Reconnect**
  banner) to grant access again. A permission request the browser never answers resolves as `'no-answer'` after
  30 s (`permissionOf` — that wait is the user reading the prompt), and **every other step on a file** (checking
  access, opening, reading, writing) goes through `step()` in `fileAccess.ts`, which rejects with a `StalledError`
  naming the step after 5 s (nothing goes online and local reads take milliseconds; 5 s covers OneDrive fetching an
  online-only file, antivirus, a waking drive — the user found 15 s too long) — on the
  user's Edge, access was granted but reading never finished (likely an online-only OneDrive file), and
  Reconnect hung with nothing logged. So Reconnect / Save / restore can't hang silently, and Open never waits on stuck tabs (it asks every tab
  whether it holds the picked file at once, with one 2 s limit — `findOpenTab`); **Choose file…** on the banner re-links
  the tab through the file picker (no permission prompt needed), keeping the draft. **Every file
  operation logs its step and outcome** to the page log (open, save, save as, reconnect, choose file,
  lost access, file gone, PDF export) — keep it that way for new ones. **Read + write, checked up front and everywhere (the user's design):** the pickers grant only
  *read*, so right after a pick Open and Choose file ask for `'readwrite'` (`askWriteAccess` — the pick is the click
  the prompt needs). Declined → the file still opens but its tab shows ⚠ at once. Every check — tab switch, window
  focus (all linked tabs, not just the active one), restore — asks for read + write, so every tab's ⚠ shows its true
  state together and the user fixes them all, then writes; not permissions one tab switch at a time. (A just-opened
  file once went ⚠ on the next tab switch because Open asked for read only while the checks asked for read + write.)
  If the browser can't write its own storage (IndexedDB "Failed to write blobs", seen on the user's Edge — full disk
  or damaged site storage), that's logged once as an error; the user chose no banner for it. Linked files are re-read on window focus, so edits made in
  other apps show up (unless the tab has unsaved edits — then the draft wins).
- **Safari / Firefox / phones:** no File System Access API. Open uses a file input; Save
  downloads a copy. Drafts still persist in IndexedDB.
- **PDF export** downloads a real-text PDF built in the page with **pdfmake** — no print
  dialog. `src/lib/pdf/markdownToPdf.ts` turns the same document tree the preview renders (`lib/md`) into a
  pdfmake document (pure, unit-tested); `src/lib/exportPdf.ts` lazy-loads pdfmake, inlines
  images, renders display math and downloads. Body font is the user's pick (Sans / Serif / Mono, menu
  beside Export PDF, `lib/pdfFont.ts`); code is always Mono. Fonts: DejaVu Sans / Serif / Sans Mono, subset to `.woff`
  in `public/fonts` (pdfmake can't read woff2), chosen because they cover arrows and math
  symbols. Display math → MathJax SVG (`lib/pdf/math.ts`, lazy, only for docs with `$$`); inline
  math → Unicode text (`lib/pdf/inlineMath.ts`), since a PDF text run can't hold an image.
  **Bookmarks:** the viewer's sidebar contents, nested as the Contents panel (same `lib/toc` tree; `bookmarksOf`). Optional
  **contents page** (linked headings + page numbers) from a **Contents page** toggle under the Export PDF dropdown (`pdfContents`, off by default).
  Code blocks are a tinted table whose tint is derived from the current look (`pdfCodeTint`, settings
  in `CODE_TINT`, chosen by the user in the Code Tint Tuner, claude.ai/artifact/6tQDbYREFcXJXwHm7JyPUw:
  the preview's `--paper-code-bg` hue, saturation ×1.3, fill lightness 91%, edge 65%, grey looks up to
  1.5% darker; e.g. Navy & Brass → `#dbe4f5` / `#7398d9`). Fainter tints vanished on the user's Windows
  screen; square corners; the user chose a tint that always applies,
  across page breaks too, over rounded panels that need sizing up front).
  The user rejected both earlier approaches — don't go back to html2pdf (sliced screenshots)
  or the print dialog (extra step, serif fallback); see `docs/experience.md`.
- **Math:** `$x$` inline (a single `$` follows Pandoc's rule, so "$5 and $10" stays text), `$$ … $$` blocks,
  a line that is only `$$ x $$`, and ```` ```math ```` — parsed by `lib/md`, typeset by KaTeX. Its `.woff2`
  fonts are precached by Workbox for offline use.
- **Code colours:** fenced code with a language is coloured in the preview by **Shiki** (`lib/highlight.ts`,
  `hydrateCode`): the core and each grammar are lazy chunks loaded only when a block names that language;
  the block stays plain until its grammar arrives. Shiki's css-variables theme → colours are `--code-token-*`
  tokens in `vars.css` (muted on `:root`, darker in Porcelain / Fog). Cached per language + code. PDF code stays plain.
- **Diagrams:** ```` ```mermaid ```` blocks are drawn with Mermaid (`lib/diagram.ts`, a lazy chunk —
  only documents with a diagram load it). The parser emits a `.mermaid-block` placeholder with the
  source as code (not in an attribute — DOMPurify strips attributes containing `-->`); the preview
  draws it in the look's `--paper-*` colours (cached per look + source, so typing doesn't redraw).
  The PDF draws the same source on white with the code tint for boxes and the body font for
  labels (that DejaVu face is loaded into the page so Mermaid measures with it), then flattens
  Mermaid's `<style>` sheet onto each element — the PDF's SVG renderer ignores sheets — read all
  first, then write (stripping a parent's class early turned boxes black). `htmlLabels: false`
  and the classic look keep it PDF-safe. **Layout is dagre with `curve: 'rounded'`** (straight lines, rounded
  corners) — not Mermaid 12's default ELK, which ignores `rankSpacing` / `nodeSpacing` and lays diagrams out unlike
  VS Code and other renderers (the user's choice). A diagram's own config overrides either (`layout: elk` for big,
  tangled graphs; `flowchart: curve: basis` for curves). In the PDF a diagram may fill a page less room for its heading
  (`DIAGRAM_HEADROOM`); headings keep with what follows (the hook ignores pdfmake's footer node by id). A source that doesn't parse stays as code (red edge).
- **Markdown rendering: one structural renderer, `src/lib/md/`** (written from scratch, DOM-free): the
  CommonMark block algorithm (`blocks.ts`: each line matched against the stack of open containers, then
  block starts, then text), then inlines (`inlines.ts`: code spans, emphasis delimiter stack, link
  brackets, autolinks, GFM strikethrough + autolink literals, math) into one tree (`ast.ts`) that both the
  preview (`html.ts` → `DOMPurify` in `src/lib/markdown.ts`) and the PDF render. **It matches the standard
  as GitHub renders it** (CommonMark + GFM) plus our additions — Mermaid, math, `- {1.1}` bullet labels,
  numbered todos keep their number, GitHub alerts — exactly as listed in `tests/conformance/RULES.md`. Every
  rendering change is checked by the conformance gate (all fixture cases + GFM spec examples); fix the
  renderer structurally, never case by case. It replaced `marked` + a custom list add-on (2-space nesting,
  always-tight lists, `a.` lettered lists — all dropped by the user in favour of the standard).

**Themes:** five looks from the user's theme canvas (claude.ai/artifact/W3sk5PGenonqPMW1qq3MsH,
"Markdown Lab Looks"), listed in `src/lib/themes.ts`, each a token block in `src/styles/vars.css`
keyed by `data-theme`, on top of base tokens on `:root`. Dark: Navy & Brass (default; navy deepened
at the user's request), Graphite, Midnight & Champagne. Light: Porcelain (default), Fog.
Sage (the first dark look), Original, Smoke & Sand and Monochrome were dropped by the user — don't
re-add. **Every look uses the same display serif** (Fraunces, `--font-display` on `:root`, bundled
via `@fontsource/fraunces`) for the app title and preview headings; body text stays sans.
The top bar's **Dark / Light** button flips between the viewer's chosen dark and chosen light look;
the chevron beside it opens the look menu (grouped by mode, a swatch each); picking a look makes it
the choice for its mode (`src/lib/useTheme.ts`, localStorage `md-editor:theme`; sets `data-theme` on
`<html>` at import, before first paint). The newer looks' surface, paper and matte-button
tokens were derived from the canvas palettes by script (`--btn-*` from head/text/light tint);
Porcelain is hand-tuned (`:root[data-theme='porcelain']`): warm porcelain page with a faint dot grid,
warm soft shadows (`--shadow-rgb`) and a **solid dark ink** main action.
Accents have one job each — focus/links, green = saved, amber = unsaved (an amber icon on a button,
an amber tab name, or a small ⚠ mark — never a tinted fill), red = errors. **No accent hue in the glass**: selection is light and
shadow. The user rejected, in turn: saturated blue, pale aqua, teal + amber glass, and the navy
base. Use tokens, never colour literals — components must stay theme-agnostic (shadows via
`rgba(var(--shadow-rgb), …)`, text via `--text`). **Never write `:global([data-theme=…]) .x` in a
scoped style** — Vue drops the `.x` and applies the rule to `<html>` itself (it once set the whole
page to 50% opacity); theme differences go in tokens instead.
**Every button** goes through `components/ui/UiButton.vue` (sizes tag/compact/regular/large,
tones by job) — no hand-styled `<button>`s in the chrome. The look is **compact and matte**: a
flat solid fill, a 1px hairline border, small rounded corners (`--btn-radius`), no gradients,
blur, glow or sheen; hover lifts the fill a shade, pressing darkens it. The main action and
toggles that are on get a solid fill (dark looks: the look's light tint with dark text; light looks: dark ink).
Colours are the `--btn-*` tokens in `vars.css`. The user swapped the earlier liquid-glass buttons
for this, then asked for less vertical padding — don't bring the glass back, and keep them tight.
The tab bar and the focus panel's dropdowns use the same matte tokens.
**Icons are Lucide** (`@lucide/vue`, chosen over Iconoir for its depth: ~2,000 icons). A button
takes any mix of `iconLeft`, label and `iconRight`; each icon prop takes a Lucide component or a
plain Unicode status mark as a string. Unsaved / needs-attention buttons use `tone="attention"`,
which turns their icon amber (no extra ● on buttons — the user preferred the icon colour; unsaved tabs likewise get an
amber name — the user rejected both a dot and an amber outline). Icons draw
in `currentColor` at 1.2em with a 1.75 stroke (`--icon-stroke`), so tones and themes apply. An
icon with no label is a square button and needs an `aria-label`. **No emoji** — they render as
pictures.

**Tab bar (`TabBar.vue`) is matte, like the buttons:** a flat bar with a hairline border; the
active tab sits on a flat raised fill (the "well", `--btn-bg-hover`). Switching tabs springs the
fill to the new tab; each name brightens to full text colour in proportion to how much of the fill
is under it (`--lit`). `labelSink` + `Spring` in `src/lib/liquidTabs.ts` (unit-tested). Respects
`prefers-reduced-motion`. It was liquid glass (a recess pressed into a glass pill) until the user
moved the whole chrome to matte — see `docs/experience.md`.

**Focus (`src/lib/focus/`, `docs/system-design.md` §1d):** the analytical driver for
cursor-following features (formerly "focus shadow"). A pure engine segments the source into words /
sentences / paragraphs / sections, all on one **word ruler**. A **focal point** — **lag** L: the unit the
cursor was in L distinct units ago along its *path* (per-scale trail in `focal.ts`; not a shift in
document order; 0 = live) — emits a bell **attention field** with **decay** σ in words. Each unit's attention is the field's **average** over it (farther
and longer both mean less; area-under-curve was rejected because longer would mean more). The
**focus** is the contiguous run holding **60% of the cumulative attention**, underlined in the
preview with the CSS Custom Highlight API, with a live counter ("3 sentences in focus"). Decay is
stored **per scale** on a log slider — the user tunes each scale by trial. Rejected along the way: a
threshold slider, a fixed 0.4 cut-off, a shared "intensity" in words, the nested ruler, a
per-document typical-length normalisation, a leash distance in words, and a document-order
"distance" shift. No per-tab state.

**Panels ("paper"):** the editor and preview panes use `--paper-*` tokens, which each theme
sets (e.g. Navy & Brass: deep navy page; Porcelain: warm off-white page). Never pure white text or
background. `.md-body` reads `--paper-*`, so the Help modal follows the theme too.

The app is wrapped in the template's header/footer shell. The top bar carries the Help button (renders `docs/concepts/*.md`) and an "Update available" affordance when a newer PWA build is live — a background update never auto-reloads while a tab has unsaved edits. The footer provides the current build id/timestamp, version-check status against the live origin, a "Reload latest" button to force-refresh a stale cache, and a collapsible debug log with copy-to-clipboard support. See `docs/system-design.md` §2 for the full wrapper template and implementation details.

The editor is **desktop-first** (local file access only works in desktop Chromium), but the layout must still work on a phone — see Debugging below for the no-console workflow.

## Getting Started

**Setup not finished?** Check the checklist under **Next** in `docs/TODO.md`. If
anything there is unticked, run the **`finish-setup`** skill — it's resumable and
does only what's outstanding.

**Ready to build?** Every change goes through **`ship-feature`**. See below.

## Development lifecycle

Every change — feature, fix, or tweak — goes through the **`ship-feature`** skill
(`.claude/skills/ship-feature/SKILL.md`): branch off `main`, build before each
commit, push, wait for the Netlify preview, run the pre-merge doc gate, open the
PR, hand the user preview + live + merge links, then watch the production deploy
after they merge.

Two rules that hold regardless:

- **Never work on `main`.** It's protected; pushes are rejected. If you find
  yourself on it, branch before doing anything.
- **The user merges, not you.** They can't merge what they can't find, so a PR
  turn always ends with the links.

**The skills in `.claude/skills/` are a copy, not a subscription.** This project
was scaffolded from a template by file copy, so fixes made to that template since
never arrive on their own. The **`update-skills`** skill pulls them in. Worth
offering when a step in setup or shipping goes wrong in a way that sounds like a
known bug — but don't run it mid-feature; it's housekeeping, not a fix for
whatever they're actually asking about.

## Build & verify

- **Type-check + build:** `npm run build` (runs `vue-tsc -b && vite build`).
  This is the gate — it catches TS errors _and_ Vue template parse errors.
  **Run it before every commit.** A broken build has reached history before
  because nothing ran it; don't let that happen.
- **CI runs the same build on every PR** (`.github/workflows/ci.yml`, check name `build`, Node 22 — pdf.js in the PDF checks needs ≥ 22.13), and the
  branch ruleset requires it to pass before merge. That's a backstop, not a substitute: run
  `npm run build` locally before pushing rather than letting CI find it — a red check on the user's
  PR is noise they have to interpret.
- **Unit tests:** `npm test` (Vitest 3, node environment), `*.test.ts` beside the code. Today they
  cover the PDF converter's layout rules and math handling, and the file paths: `useTabs.test.ts` drives
  restore / open / save / save as / reconnect / choose file against a faked file system (mocked `fileAccess`
  + `idb-keyval`) and checks the log lines; `fileAccess.test.ts` covers the permission timeout. Keep tested logic DOM-free (that's why
  the parser lives in `lib/md`, apart from DOMPurify and the KaTeX CSS). Add tests when
  a change adds logic later features will sit on (`ship-feature` step 4).
- **If tests exist, they run inside the `build` job** — one `npm test` line in
  `.github/workflows/ci.yml`, never a separate job. The ruleset requires a check named `build`; a
  second job called `test` would fail without blocking anything, since the ruleset isn't watching
  it.
- **Rendering conformance** (`tests/conformance/`, `npm run conformance`): grades renderers by
  *structure* against the user's fixture (`fixture.md`, ~330 cases) and the GFM spec examples. Output →
  an outline (`outline.ts`); expected = the micromark+GFM+math reference with our additions applied
  (`expected.ts`); the rules (Pandoc `$` rule, one-line `$$` display, lowercase `mermaid`, top-level GitHub alerts) are in `RULES.md`, results in `SCORECARD.md`, failure
  diffs in `report/` (gitignored). Baseline is the standard as GitHub renders it — don't hand-write
  expected outputs; add a rule. **Three gates run in `npm test` (so in CI):** `gate.test.ts` — the preview
  HTML and the PDF's layout plan (pdfmake definition; every plan node carries an `ml` tag read back by
  `pdfOutline.ts`) both match the expected outline for every case; `pdfRendered.test.ts` — all fixture cases
  are typeset into one real PDF, read back with pdf.js (every character present and in order, nothing
  past the margins, every link) and checked against pdfmake's placements (nested items right of their
  parent, siblings aligned, headings on the page of what follows). No screenshots.
- **No external data dependencies** — the app is self-contained. It can be driven end-to-end
  with Playwright against `npm run preview`: stub `window.showOpenFilePicker` /
  `showSaveFilePicker` to return OPFS handles (`navigator.storage.getDirectory()`), which are
  real `FileSystemFileHandle`s. Caveat: headless Chromium here crashes the page when an OPFS
  handle is read back out of IndexedDB, so the reload/reconnect path for *linked* tabs can't be
  tested in the sandbox — verify it on the user's machine.

## Deploys

- **Netlify does both jobs** (`netlify.toml`): pushes to `main` build the **production** site at
  `https://markdown-lab.netlify.app`; every other branch/PR gets its own **Deploy Preview**
  at `deploy-preview-<n>--markdown-lab.netlify.app`. One host, one build pipeline — nothing
  else to configure for hosting.
- **`.github/workflows/ci.yml` only runs the build check on PRs** — it doesn't deploy anything. Its
  sole job is the `build` status check the branch ruleset requires (see Build & verify).
- **Offline cache (Workbox):** only the app core is precached (page, CSS, icons, KaTeX `.woff2`,
  the `index-*.js` entry). Every other script — pdfmake, MathJax, Mermaid's ~60 chunks — is a lazy
  chunk, cached on first use (`lazy-chunks`, CacheFirst; hashed names never go stale). Don't widen
  `globPatterns` back to all `.js`: Mermaid alone would add ~5 MB to every first visit.
- **`package-lock.json` is committed and must stay that way** — CI runs
  `npm ci`, which fails outright without a lockfile in sync with
  `package.json`. Commit the lockfile whenever you change dependencies.

## Repo structure

```
src/
  App.vue                  shell: top bar (file actions), tab bar, workspace, empty state, footer
  main.ts, pwa.ts          bootstrap; service-worker auto-update (held while edits are unsaved)
  debug.ts                 on-screen log: auto-captures errors + logDebug() (mobile has no console)
  env.d.ts                 ambient types: vite/client, PWA virtual module, __BUILD_ID__/__BUILD_TIME__
  lib/
    fileAccess.ts          File System Access API + fallbacks (file input / download)
    useTabs.ts             tab store: open/new/save/close, IndexedDB persistence, disk refresh
    md/                    the structural renderer: blocks, inlines, ast, html (DOM-free)
    markdown.ts            preview HTML: parser + DOMPurify
    exportPdf.ts           PDF export: lazy pdfmake, images, math → download
    pdf/markdownToPdf.ts   tokens → pdfmake document (pure; *.test.ts beside it)
    pdf/math.ts            display TeX → SVG via MathJax (lazy chunk)
    pdf/inlineMath.ts      inline TeX → Unicode text
    highlight.ts           code colours: Shiki, lazy core + per-language grammar, cached
    diagram.ts             Mermaid: lazy load, preview drawing (cached), PDF SVG (flattened styles)
    pdfFont.ts             the PDF body font preference (Sans / Serif / Mono)
    previewZoom.ts         the preview's zoom steps + remembered choice (tested)
    toc.ts                 contents panel: headings from the parsed tree, nested by level, flattened with depth (pure; tested)
    jumpScroll.ts          click-to-jump / drag on the .thin-scroll bars: thumb maths (pure; tested) + v-jump-scroll
    find.ts                find / replace: matches (plain, whole word, regex), stepping, replacements (pure; tested)
    scrollSync.ts          editor ⇄ preview scroll: lines → blocks → word fraction, synced at the middles (pure; tested)
    scrollSyncDom.ts       its measuring: editor line/word boxes (mirror), preview blocks and words (Ranges)
    tabView.ts             per-tab cursor + scroll positions, restored on tab switch / reload (tested)
    indent.ts              Tab / Shift+Tab indent / outdent of selected lines (pure; tested)
    themes.ts              the looks (id, label, dark/light, colours for the menu)
    useTheme.ts            current look + chosen dark/light look → data-theme on <html>
    liquidTabs.ts          tab bar motion: how lit each tab is, the spring (pure; tested)
    tabOrder.ts            drag-to-reorder: where a dragged tab lands, which tabs slide (pure; tested)
    focus/                 focus engine: segment, wave (attention + 60% focus), focal (lag
                           trail of the cursor's path), align (pure; tested) + useFocusShadow (underline), settings
    useVersionCheck.ts     compares the running build with the live one
  components/
    Workspace.vue          editor + preview panes, collapse rails, draggable divider, scroll sync
    TabBar.vue             matte tab bar: flat bar + springing fill under the active tab
    ContentsPanel.vue      the contents list (headings, nested; click → that line at the editor's top)
    FindBar.vue            the editor's find / replace bar (Ctrl/⌘+F, Ctrl/⌘+H)
    FocusControls.vue      Focus button (top right of Preview header) + dropdown panel: on/off,
                           scale, decay, lag, counter
    HelpModal.vue          renders docs/concepts/*.md into the Help modal
    ui/UiButton.vue        the app's button (sizes, tones, Lucide icons left/right)
    ui/UiSlider.vue        the app's slider: low profile, value shown beside it
    ui/UiSwitch.vue        the app's on/off switch: pill track, sliding knob, label beside it
  styles/
    vars.css               base tokens (:root) + one [data-theme] block per look
    markdown.css           rendered-markdown styles (.md-body) for preview + Help
.claude/skills/            finish-setup, ship-feature, add-github-pages, add-statefulness,
                           add-database, update-skills, share-pattern
docs/
  TODO.md                  living backlog (Done / Next / Housekeeping)
  experience.md            what didn't work + per-merge version history
  system-design.md         developer/system docs (§2 has wrapper template)
  concepts/*.md            user docs (rendered into the Help modal)
public/
  favicon.svg, logo-192.png, logo-512.png   app icon (M↓ on slate)
  fonts/                   DejaVu Sans / Serif / Mono .woff subsets for the PDF export (+ license)
.github/workflows/ci.yml       build check on every PR (required by the branch ruleset)
netlify.toml                   Netlify build + SPA redirect
package-lock.json              committed — CI runs `npm ci` and needs it
```

## Conventions & gotchas

- **Pure logic lives in `src/lib/`** as plain functions over the already-fetched
  data — they recompute instantly with no refetch. Keep new computation there and
  keep components thin.
- **Never lose text.** Every tab's draft is persisted to IndexedDB on change; closing a dirty
  tab confirms; `beforeunload` warns while anything is unsaved; background PWA updates wait.
- **Lists are standard.** Markers `-` `*` `+` `1.` `1)` only (no letters); a child nests when indented to
  its parent's text column (2 under `- `, 3 under `1. `; Tab's 4 works for both); a blank line between
  items makes the list loose (paragraph spacing). Display touches only: `1)` shows ")" (`ol.paren`), a
  numbered todo keeps its number with the box after it ("3. ☑"), a bullet todo's box sits in the marker
  gutter, and `- {label} text` hangs the label as the marker (`li[data-label]`).
- **Editor keys:** Tab / Shift+Tab indent / outdent every line the selection touches (no selection:
  Tab inserts four spaces, Shift+Tab outdents the line). Four, not two: VS Code / GitHub (CommonMark)
  only nest a list under `1. ` with 3+ spaces, so the user's files must nest the same there — `lib/indent.ts`, applied through
  `execCommand` so each step is undoable.
- **Rendered HTML is always sanitized** (`renderMarkdown`) before `v-html`.
- **Desktop-first, phone-safe:** keep controls tappable and the side-by-side panes usable at phone width.
- **No zoom on focus (iOS):** `index.html` adds `maximum-scale=1` to the viewport on iPhone/iPad only, so
  tapping the editor doesn't zoom in and crop the preview. iOS still allows pinch-zoom; don't add it
  for Android, where it would block pinch-zoom.

## Debugging on device (no console)

- **Errors are captured automatically.** `installErrorCapture(app)` in
  `main.ts` routes four sources into the on-screen log: Vue's
  `errorHandler` (throws inside event handlers, hooks and watchers — the
  "button does nothing" case), `console.error`/`console.warn`, `window.error`
  (including failed resource loads), and `unhandledrejection`. Nobody has to
  have anticipated the failure for it to be visible.
- The footer shows **View logs** with a red count badge when errors exist;
  the panel has **Copy log**, which includes build id, user agent and URL.
  **Ask for it by name** — "tap View logs, then Copy log, and paste it here"
  — rather than asking what they see. Repeated identical errors collapse to
  `×N`, so a handler firing every tap can't flush the buffer.
- `logDebug(msg, kind?)` still exists for deliberate diagnostics. When
  something's invisible on device, add a **one-shot, guarded** one (in
  `onMounted`, wrapped in try/catch) and ask for the log. Remove or quiet
  noisy logs before merge.

## Reference docs

- `.claude/skills/finish-setup/SKILL.md` — scaffold personalization + one-time hosting setup (resumable).
- `.claude/skills/ship-feature/SKILL.md` — the loop for every change.
- `.claude/skills/add-github-pages/SKILL.md` — optional Netlify-independent mirror, on request.
- `docs/TODO.md` — current backlog and what's been done.
- `docs/experience.md` — dead ends (with reasons) + version history.
- `docs/system-design.md` — developer/system documentation; §2 contains the wrapper template.
- `docs/concepts/*.md` — per-page user docs, also rendered into the Help modal.
