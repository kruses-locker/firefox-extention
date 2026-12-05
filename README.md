# Velvet New Tab

A minimalist, desktop-grade custom New Tab extension for Firefox (Manifest V3). Built around a free-placement, resizable widget canvas with Frosted Dark and Liquid Glass surfaces, customizable Rainmeter-style clock typography, multi-engine search with custom bangs, live YouTube Music controls, and a TMDB-powered movie watchlist—backed by local-first storage with zero tracking or external telemetry.

![Firefox 140.0+](https://img.shields.io/badge/Firefox-140.0%2B-FF7139?logo=firefox&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-E11D48)
![Version 2.0.0](https://img.shields.io/badge/Version-2.0.0-10B981)
![License MIT](https://img.shields.io/badge/License-MIT-3B82F6)

## Features

- **Free-Placement & Resizable Widget Canvas:** Drag and resize every module—Clock, Search Bar, Music Player, Quick Shortcuts, and Movie Watchlist—anywhere across the viewport. Layouts persist automatically in local storage with one-click reset and layout lock controls.
- **Frosted Dark & Liquid Glass Surfaces:** Switch seamlessly between classic dark translucent glass and specular Liquid Glass without altering widget geometry or spacing.
- **Customizable Rainmeter-Style Clock:** High-visibility tabular clock with multiple layout modes (*Minimal Horizontal*, *Stacked Editorial*, *Split Seconds*, *Glass Frame*) and 8 distinct typographic font styles.
- **Multi-Engine Search & Custom Bangs:** Centered search bar with direct URL detection, selectable search engine support, and instant bang shortcuts:
  - `!ytm <query>` — Search YouTube Music
  - `!gh <query>` — Search GitHub
  - `!mdn <query>` — Search MDN Web Docs
  - `!g <query>` — Search Google
- **Expandable Live Music Player (`ytm-bridge.js`):** Syncs directly with active YouTube Music, YouTube, or Spotify tabs for real-time song elapsed/total duration tracking, interactive seek scrubbing, and transport controls (*Previous*, *Play/Pause*, *Next*). Expands fluidly from a compact strip into a hero artwork card or dedicated modal popup.
- **Split Movie Watchlist & Add Movie Modal:**
  - **Add Movie Modal:** Search movies via the TMDB v3 API with automatic `w500` poster and lead cast lookup using your locally stored API key or Read Access Token, or add entries manually.
  - **Floating Watchlist Widget:** Draggable, resizable desktop widget with *To Watch* and *Watched* tabs that adapts between a multi-column poster grid when wide and a compact text-only list when narrow.
- **Resizable Quick Shortcuts Widget:** High-contrast shortcut tiles combining pinned custom links with Firefox `topSites` and history suggestions, complete with strict `http:` / `https:` URL validation.
- **Themes, Wallpapers & JSON Backup:** Built-in color presets (*Velvet & Rose*, *Midnight & Cyan*, *Emerald & Obsidian*, *Amber & Espresso*), custom hex accent picker, validated local wallpaper upload with dim and blur sliders, and full JSON export/restore (including widget coordinates and preferences).

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `/` or `Ctrl+K` (`Cmd+K`) | Focus and select the search bar |
| `Space` | Toggle Play / Pause on the active music tab |
| `Esc` | Clear search input or close active modal popups |

## Installation

### Load Locally for Development

1. Clone this repository:
   ```bash
   git clone [https://github.com/kruses-locker/firefox-extention.git](https://github.com/kruses-locker/firefox-extention.git)
   cd firefox-extention
