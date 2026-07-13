<h1 align="center">
  <img src="./public/icons/icon-128.png" alt="Figma Export Saver icon" width="42" height="42" valign="middle" />
  <span valign="middle">Figma Export Saver</span>
</h1>

<p align="center">
  Save selected Figma layers as SVG or PNG directly from the native context menu.
</p>

<p align="center">
  <img src="./cover.png" alt="Figma Export Saver cover" width="100%" />
</p>

## Overview

Figma Export Saver is a focused browser extension that adds:

- `Save as SVG`
- `Save as PNG`

directly into Figma's native right-click menu.

The goal is simple: no extra dashboard, no plugin launcher friction, no detour away from the workflow you already use.

## What It Does

- Injects `Save as SVG` right below Figma's native `Copy as SVG`
- Injects `Save as PNG` right below Figma's native `Copy as PNG`
- Saves files locally without opening an extra panel
- Supports popup preferences for filename prefix, naming pattern, PNG scale, language, and theme
- Shows an active-state indicator on Figma tabs

## Core Workflow

1. Open a Figma file in the browser
2. Right-click a layer, frame, group, or selection
3. Choose `Save as SVG` or `Save as PNG`
4. Download the file immediately

## Product Principles

- Native-feeling: the extension should feel like part of Figma's own menu
- Fast: one job, minimal friction
- Clear: user-facing copy should stay non-technical
- Local-first: exports stay on the user's machine

## Project Structure

- `src/background` - tab state, downloads, toolbar icon state
- `src/content` - Figma menu detection and injected menu actions
- `src/popup` - popup UI and preferences
- `src/i18n` - popup and menu localizations
- `public` - manifests, popup HTML, icons, static assets
- `scripts` - build helpers and icon generation
- `release` - release checklist, store asset notes, launch prep

## Development

```bash
npm install
npm run build
```

Useful commands:

```bash
npm run icons:generate
npm run build
npm run build:firefox
npm run build:all
```

Build output:

- Chrome: `dist/`
- Firefox: `dist-firefox/`

## Load In Chrome

1. Open `chrome://extensions`
2. Enable Developer Mode
3. Click `Load unpacked`
4. Select `figma-export-saver/dist`

## Localization

Supported languages:

- `en`
- `es`
- `de`
- `fr`
- `pt_BR`
- `ru`
- `pl`
- `ja`
- `ko`
- `it`
- `sl`

## Release

Before publishing, use:

- `release/checklists/pre-launch.md`
- `release/store-assets/README.md`
- `release/notes/positioning.md`

## Notes

The visual direction used in `cover.png` is now the baseline style reference for future store assets and marketing images around this extension.

## License

Private internal project for now.
