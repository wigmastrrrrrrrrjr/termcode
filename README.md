# Tcode

A tiny terminal code editor that feels like home.

Tcode (command: `tcode`) is a compact, friendly terminal editor built with Bun and OpenTUI. It has tabs, a file tree, syntax highlighting, themes, quick open, and a few nice extras without trying to become a whole IDE.

> This is the developer v1 line (`1.0.0-dev.x`). It is usable, but it is still getting shaped.

## What you get

- Tabs, file tree, quick open, command palette, find, go to line
- Syntax highlighting (Shiki)
- Real CSS themes in `themes/` (drop in your own)
- Auto save (on by default, can be turned off)
- Drafts folder for unsaved files: `~/.termcode/drafts/`
- Run the current file with detected local runtimes (`Ctrl+R`)
- Shortcuts menu (`F1`, also `Ctrl+H` on terminals that support it) with editable keybindings
- Mod system (`.tcmd`) with a built-in mod menu (`Ctrl+P` -> "Mod menu")
- Optional developer update checks (opt-in only)

## Install

### macOS / Linux

```bash
git clone https://github.com/wigmastrrrrrrrrjr/termcode.git
cd termcode
./install.sh
```

### Windows (PowerShell)

```powershell
git clone https://github.com/wigmastrrrrrrrrjr/termcode.git
cd termcode
.\install.ps1
```

You need [Bun](https://bun.sh) installed.

## Run

```bash
tcode               # open current folder
tcode .             # same
tcode myfile.ts     # open a file
tcode ~/project     # open a folder
```

For local dev from this repo:

```bash
bun install
bun run dev
```

## Keys

- `Ctrl+S` save
- `Ctrl+O` open folder
- `Ctrl+P` quick open / commands
- `Ctrl+N` new tab
- `Ctrl+W` close tab
- `Ctrl+Q` quit
- `Ctrl+R` run current file
- `Ctrl+B` toggle sidebar
- `Ctrl+F` find in file
- `Ctrl+G` go to line
- `F1` shortcuts menu (editable)

## Mods

Mods live in `~/.termcode/mods/`.

A mod can be a folder with a `mod.tcmd` file:

```json
{
  "id": "my-mod",
  "name": "My Mod",
  "version": "1.0.0",
  "author": "you",
  "description": "What it does",
  "entry": "index.js",
  "style": "style.css",
  "enabled": true
}
```

- `entry` is a JS/TS module loaded at startup (optional)
- `style` is a CSS file for theme/mod styling (optional)
- You can also drop plain `.tcmd` files in the mods folder

Open the mod menu from the command palette to enable/disable mods or create an example mod.

## Developer updates

Developer builds can opt into developer update checks. This is off by default.
When enabled, Tcode checks the developer server for a new manifest and can apply it after you close the app.

There is also a private `tcode-dev` command for the maintainer workflow. It is not part of the public install story.

## Notes

- Large files open in a windowed read-only mode for now (so huge files do not freeze the editor).
- GitHub integration is a placeholder for now. Coming later.
- Themes are CSS files. Add one to `themes/` and pick it from the theme picker.

## Roadmap

- Full large-file editing/virtualization (bigger than windowed mode)
- GitHub integration (real auth, clone, push/pull UI)
- Proper settings screen
- Better Windows/macOS packaging
- More mod APIs (editor hooks, UI panels, commands)
- Plugin/theme marketplace ideas
- LSP / diagnostics (maybe, carefully)

Made to be small, hackable, and a little bit charming.
