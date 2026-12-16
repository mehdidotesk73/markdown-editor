# About Markdown Lab

## What is this app?

A markdown editor for files on **your own computer**. The app runs entirely in your browser — your files are never uploaded anywhere. Open a `.md` file, edit it with a live preview beside it, and save it back where it came from.

## How do I use it?

- **Open** a markdown file from your computer. It opens in its own tab. Open more files to get more tabs — each tab is linked to its own file, and remembers where you were in it: switching tabs (or reloading) puts the cursor and both panes back where you left them.
- **Write on the left, read on the right.** The preview updates as you type. Drag the line between the two panes to resize them. The preview follows the editor by content: whatever is in the middle of the editor is in the middle of the preview. You can still scroll the preview on its own to look around; scrolling or typing in the editor brings it back.
- **Focus modes:** click **⇤** on the Markdown pane to hide the editor and read the document full-width. Click **⇥** on the Preview pane to hide the preview and write full-width. Click the thin bar on the side to bring a pane back.
- **Save** (or `Ctrl/⌘ S`) writes your changes back to the file on your computer. A tab with unsaved changes shows its name in amber, and the Save button's icon turns amber.
- **New file** (＋ on the tab bar, or Ctrl/⌘ Alt N) opens a new document that starts with **useful patterns** — to-do lists, workflows as nested steps, describing database tables (as a table, a schema, or UML-style blocks), flowcharts, math, code, tables and callouts — followed by the guide to the focus. Copy what you need, or select all and replace it with your own text. The first Save asks where to put the file.
- **Export PDF** downloads the document as a PDF straight away. The text in it is real (you can select and search it), pages never cut a line in half, and formulas are typeset. The first export takes a moment longer while the PDF tools and fonts load; after that they're kept for offline use too. The small arrow beside **Export PDF** picks the PDF's font — **Sans**, **Serif** or **Mono** — and remembers it. The PDF's contents — the list in your PDF viewer's sidebar (often called Bookmarks or Outline) — shows your headings nested as in the Contents panel; click one to jump there. To also put a **contents page** at the start of the PDF — the headings with their page numbers, each clickable — turn on **Contents page** in the same menu. It's off unless you turn it on, and it's left out when the document has fewer than two headings. Code blocks in the PDF sit on a pale panel tinted to match your current look; long lines wrap inside it, and a long block carries on over the page break.
- **Preview size:** the formatted side wraps its lines to however wide you make it (drag the divider). The slider in the Preview header makes its text smaller or larger (50–200%); double-click the percentage to go back to 100%. Your choice is remembered.
- **Scrollbars:** click anywhere along a pane's scrollbar to jump straight there, and keep holding to drag from that spot.
- **Contents:** the **Contents** strip at the far left opens a list of the document's headings, each nested under the larger heading it belongs to. Click a heading to jump there: its line becomes the top line of the editor, with the cursor at its start. Drag the bar between it and the editor to make it wider or narrower (double-click the bar to reset). Click the panel's collapse button to fold it back to a strip; the app remembers whether it's open and how wide.
- **Find and replace:** **Ctrl+F** (⌘F on a Mac) opens a find bar over the editor; every match is highlighted and marked beside the scrollbar. **Enter** / **Shift+Enter** step through them, and the buttons beside the box match case, whole words only, or a regular expression. **Ctrl+H** (⌘⌥F on a Mac), or the arrow at the left of the bar, opens replace: **Replace** changes the current match and moves to the next, **All** changes every one. **Ctrl+Z** undoes either. **Esc** closes the bar.
- **Reorder tabs:** drag a tab left or right along the tab bar and drop it where you want it; or select a tab and press **Ctrl+Shift+←** / **→** (⌘ on a Mac). The order is remembered.
- **Code colours:** name the language after the opening backticks (```` ```python ````, ```` ```typescript ````, `json`, `sql`, `bash` and hundreds more) and the preview colours the code the way VS Code does. The colours for a language download the first time a document uses it; until then the block shows as plain code. The PDF keeps code plain.
- **Diagrams:** a code block marked `mermaid` (```` ```mermaid ````) is drawn as a diagram — flowcharts, sequence diagrams and the other Mermaid types — in the preview and in the PDF. If the diagram has a mistake, it shows as code with a red edge; **View logs** says what Mermaid didn't understand. Lines are straight with rounded corners. A diagram can change its own layout with a config block at its top, for example:

  ```
  ---
  config:
    flowchart:
      rankSpacing: 80    # gap between rows
      nodeSpacing: 60    # gap between boxes side by side
      wrappingWidth: 300 # how wide a label grows before wrapping
      curve: basis       # curved lines instead (also: linear, step)
  ---
  ```

  For very large or tangled flowcharts, `layout: elk` (inside `config:`) can route lines more neatly.
- **Lists** work the standard way, so a file looks the same here, in VS Code and on GitHub. Start lines with `-`, `*`, `+`, `1.` or `1)`. To nest a line under an item, indent it to where the item's text starts — press **Tab** (four spaces), which works under every marker. A blank line between items spaces the whole list out like paragraphs.
- **Todos:** `- [ ] task` / `- [x] done`. A numbered todo keeps its number: `3. [x] Report` shows as 3. ☑ Report.
- **Labelled bullets:** start a bullet with a label in braces to show it as the marker: `- {1.1} Goals`, `- {a)} Option`. Elsewhere (GitHub, VS Code) it reads as • {1.1} Goals.
- **Alerts:** a quote whose first line is `> [!NOTE]` (or `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`) is a coloured callout, as on GitHub.
- **Dark / Light** (top bar) switches the whole app between your dark look and your light look. The arrow beside it opens all the looks — dark: Navy & Brass, Graphite, Midnight & Champagne; light: Porcelain, Fog. Every look uses the same serif for titles and headings. Picking one makes it your look for that mode, and it's remembered.
- **Math:** write LaTeX between dollar signs — `$x^2$` inside a sentence, or `$$ E = mc^2 $$` on a line of its own for a centred formula. Prices are safe: "$5 and $10" stays text (a `$` followed by a space, or a closing `$` followed by a digit, isn't math).

## The focus

As you move through your text, a field of **attention** follows the cursor, and the preview
**underlines** the stretch of text that holds most of it (60%). It's a quiet guide to what you're
reading or writing, and the basis for future features that look at your text with you. Nearby
text gets more attention than far text, and short sentences or paragraphs get more than long ones.

The **Focus** button sits at the top right of the Preview pane. Its eye shows whether the focus
is on (eye) or off (crossed-out eye). It starts off. Click it to drop down the focus settings; click it again to
close them — the focus keeps running either way:

- The **eye** button in the panel turns the focus itself on or off.
- **Words / Sentences / Paragraphs / Sections** chooses what gets underlined.
- **Decay** sets how far attention reaches, in words: higher spreads it wider, so more is
  underlined. Each scale remembers its own decay, so you can tune each one separately.
- **Lag** makes the focus follow the path your cursor has taken, that many steps behind, counted
  in the scale you're viewing: 2 on Sentences means the sentence you were in two sentences ago,
  wherever that was. At 0 (the default) the focus follows your cursor live.
- The **counter** on the right shows how many words, sentences, paragraphs or sections are in
  focus right now.

The underline needs a recent browser (Chrome, Edge, Safari 17.2+, Firefox 140+).

To see every effect, open the guide *Focus* (`docs/focus-shadow-showcase.md` in the project) and move through it.

**Shortcuts:** `Tab` / `⇧ Tab` indent / outdent the selected lines · `Ctrl/⌘ S` save · `Ctrl/⌘ ⇧ S` save as · `Ctrl/⌘ O` open · `Ctrl/⌘ P` export PDF · `Ctrl/⌘ \` hide/show editor · `Ctrl/⌘ ⇧ \` hide/show preview.

## Common Questions

**Q: Which browsers can save straight to my file?**

A: Chrome, Edge, Brave, Arc and Opera on a computer. Safari, Firefox and phone browsers can't write to files on your device, so there **Save** downloads a copy of the file instead.

**Q: Why does the browser ask about editing when I open a file?**

A: Opening a file lets the page *read* it; saving needs permission to *edit* it. Markdown Lab asks for both at once, right when you open the file, so you answer one prompt and Save just works from then on. If you don't allow it, the file still opens, with ⚠ on its tab until you click **Reconnect**. Tick **Allow on every visit** in that prompt and the browser keeps the permission across visits too.

**Q: I reloaded the page and see "Reconnect". Why?**

A: For your security the browser forgets permission to a file when the page reloads. Your tabs and any unsaved text are kept — click **Reconnect** and allow access, and saving works again.

**Q: I clicked Reconnect (or Save) and nothing happened.**

A: The browser didn't show its permission prompt, or refused. After a few seconds **View logs** says which. Click **Choose file…** on the same banner and pick the file again: that links the tab without the prompt, and your unsaved text is kept. Opening the same file with **Open** does the same. If it's somewhere else now, **Save as…** saves your text to a new file. If the log says a file **didn't finish opening**, it's usually in a OneDrive (or other cloud) folder and not downloaded to this computer, or another app has it locked: open the folder in File Explorer, right-click the file and choose **Always keep on this device**, then click **Reconnect** again.

**Q: I edited the file in another app. Will the editor see it?**

A: Yes — when you switch back to the editor it re-reads the file. If you also had unsaved changes in that tab, your changes are kept and the tab stays marked unsaved.

**Q: An image is missing from my PDF.**

A: Images from the web are included when the site that hosts them allows it. Some sites block other pages from copying their images; the PDF then shows the image's description in its place.

**Q: Images in my markdown don't show.**

A: Images from the web (`https://…`) show. Images referenced by a path on your computer (like `./pic.png`) can't be loaded by the browser.

**Q: Why is my change not showing?**

A: This is a progressive web app (PWA), which means it caches itself to work offline. If a new version was published but you see an old one, tap "Reload latest" in the footer.

**Q: Can I use this offline?**

A: Yes. Once you've opened the app once, it's cached locally and keeps working without internet.

**Q: How do I report a bug?**

A: Tap **View logs** in the footer, then **Copy log**, and send it along with a screenshot.

**Q: What data is stored on my device?**

A: Your open tabs, unsaved text, and links to the files you opened are stored in your browser so nothing is lost if the page closes. Nothing is sent anywhere.
