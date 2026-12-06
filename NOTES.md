# termcode  -  working notes

A calm, compact terminal code editor built with OpenTUI + React and themed by real CSS files.

Run: `bun run src/index.tsx [folder-or-file]` (or `./bin/termcode`).

## Environment constraints
- OpenTUI needs Bun >= 1.3.14 or Node >= 26.4. This machine has Bun 1.4.5.
- `useKeyboard` listens on `keypress`; `key.preventDefault()` stops the textarea from receiving the key.
- `<input>` has no `height` (always one row) and takes its initial text via `value` (the
  constructor turns that into the internal `initialValue` and puts the caret at EOL).
- Highlight `priority` must be a non-negative integer.
- `testRender` is headless-safe, but terminal title/background calls throw: guard them.

## Architecture
- `src/theme.ts`  -  reads `themes/*.css`, exposes `Theme` tokens, builds a Shiki theme.
- `src/syntax.ts`  -  Shiki singleton, sync + async tokenisation, highlight painters.
- `src/store.ts`  -  `TermcodeStore` + `useSyncExternalStore`; owns tabs, tree, overlays, focus.
- `src/keyboard.ts`  -  the single global key contract.
- `src/ui/*`  -  header, tabs, sidebar, editor, welcome, status bar, overlays.
- `src/App.tsx`  -  layout, SyntaxStyle lifecycle, responsive sidebar.
- `scripts/preview.tsx`  -  headless render → char frame + HTML + span JSON in /tmp/termcode-preview.

## Bugs found and fixed
- Shiki theme: a broad `source`/`text` token rule made the matcher paint whole lines the
  keyword colour. Removed; `editor.foreground` already provides the default.
- Shiki 4.6: the **first** `codeToTokens` after building a highlighter paints the first line
  with the wrong default colour (reproduced with stock nord too). A throwaway warm-up pass
  after loading "typescript" fixes every language/theme. `ensureLanguage` now serialises
  grammar loads so a background preload cannot race a real tokenise.
- `initialValue` is not an `Input` prop; use `value` once at mount.
- Overlay inputs stay uncontrolled so typing does not reset the caret.
- Save/Save As used a stale tab snapshot; sync the active editor before writing.
- Session save was debounced but never flushed on quit; quit now flushes pending session data.
- Fuzzy ranking: consecutive-run bonus increased so "abc" ranks `abc.ts` above `a_b_c.ts`.

## File loading UX
- `store.openFile` sets `loadingFile` before reading and clears it on success/error.
- `App` renders `LoadingPane` in the editor area while a file loads: grayed-out editor
  chrome (muted gutter + dim background) with centered placeholder text.
- `Spinner` (`src/ui/atoms.tsx`) cycles through multiple glyph sets over time (orbit,
  circular, long orbit, quarter/half/full circle, dot pulse, ellipsis, block pulse,
  thick braille, line, reverse line, growing dot, arrows, bar bounce) so waits feel alive.

## Next
- README: launch, keys, themes, CSS variables, preview script.
- Real-terminal smoke test (open demo, edit, save, quit).
- Final visual pass on narrow/short terminals.
