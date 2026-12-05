# termcode

A compact, calm terminal code editor built with Bun + OpenTUI.

## Run

```bash
termcode [folder-or-file]
# or from the checkout:
bun run src/index.tsx [folder-or-file]
```

## Keys

- `Ctrl+P` quick open file
- `Ctrl+Shift+P` command palette
- `Ctrl+O` open folder
- `Ctrl+N` new file
- `Ctrl+S` save
- `Ctrl+Shift+S` save as
- `Ctrl+W` close tab
- `Ctrl+F` find
- `Ctrl+G` go to line
- `Ctrl+B` toggle sidebar
- `Ctrl+H` shortcuts / keybindings (editable)
- `Ctrl+Q` quit

Press `Ctrl+H` to see all shortcuts and rebind them. Custom bindings are saved in `~/.config/termcode/session.json`.

## Themes

Themes are CSS files in `themes/` (`midnight`, `ember`, `paper`). Switch with `Ctrl+K` / command palette.

## Layout

- `src/core/` core engine (store, keyboard, fs, syntax, updates, keymap)
- `src/ui/` UI components (updatable)
- `core/` core scripts (`update.py`, `core_engine_fileserver.py`)
- `ui/coreui.js` updatable UI manifest shim
- `server/worker/` Cloudflare Worker update server
- `.termcode/appdata/core/update_files/` local updater + temp data

## Updates

termcode checks a remote manifest (`TERMCODE_UPDATE_SERVER` or `~/.termcode/appdata/config.json`). The server is a Cloudflare Worker that reads update files from Upstash Blob (`termcodemain/` prefix). Uploads are done directly to Upstash Blob (no public upload/auth endpoint on the worker). If a core update is detected, termcode asks before applying; accepted updates run in the background after you close the editor.
