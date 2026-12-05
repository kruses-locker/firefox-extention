# Velvet New Tab

A minimalist, keyboard-first custom New Tab extension for Firefox (Manifest V3). Built with a free-placement Rainmeter-style widget canvas, selectable Frosted Dark and Liquid Glass surfaces, multi-engine search with custom bangs, live YouTube Music playback and seeking, a split TMDB movie watchlist, and local-first storage with zero tracking or external telemetry.

![Firefox 140.0+](https://img.shields.io/badge/Firefox-140.0%2B-FF7139?logo=firefox-browser&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-E11D48)
![Version 2.0.0](https://img.shields.io/badge/Version-2.0.0-10B981)
![License MIT](https://img.shields.io/badge/License-MIT-3B82F6)

## Features

* **Free-Placement & Resizable Widget Canvas:** Drag and resize every module anywhere on the screen, including the clock, search bar, music player, quick shortcuts, and movie watchlist, with persistent layout coordinates saved locally.
* **Customizable Rainmeter-Style Clock:** High-visibility clock display featuring multiple typography options and layout styles (Minimal Horizontal, Stacked Editorial, Split Seconds, and Glass Frame) alongside a compact day and date badge.
* **Multi-Engine Search & Custom Bangs:** Centered search bar with direct URL detection, selectable search engine support, and instant bang shortcuts:
  * `!ytm <query>` : Search YouTube Music
  * `!gh <query>` : Search GitHub
  * `!mdn <query>` : Search MDN Web Docs
  * `!g <query>` : Search Google
* **Expandable Live Music Player:** Syncs directly with active YouTube Music, YouTube, or Spotify tabs via a lightweight content script bridge (`ytm-bridge.js`) for play/pause, track skipping, real-time song progress tracking, interactive seek scrubbing, and an expandable hero view.
* **Split TMDB Movie Watchlist:** Combines a dedicated **Add Movie** modal (with live TMDB v3 title search, automatic `w500` poster fetching, and lead cast lookup using your own locally stored TMDB v3 API Key or Read Access Token) with a draggable, resizable **Movie Watchlist** desktop widget supporting grid and compact list views across *To Watch* and *Watched* tabs.
* **Resizable Quick Shortcuts Widget:** Combines pinned custom shortcuts with Firefox `topSites` and history suggestions inside a container-aware grid with high-contrast labels and strict `http:` / `https:` URL validation.
* **Frosted Dark & Liquid Glass Customization:** Switch between Frosted Dark and Liquid Glass surfaces without altering widget dimensions, choose from built-in color presets (*Velvet & Rose*, *Midnight & Cyan*, *Emerald & Obsidian*, *Amber & Espresso*) or a custom hex accent, upload a local wallpaper with dim and blur sliders, and export or restore your full setup via JSON backup.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `/` or `Ctrl+K` (`Cmd+K`) | Focus and select the search bar |
| `Space` | Toggle Play / Pause on the active music tab |
| `Esc` | Clear search input or close active popups |

## Installation

### Load Locally for Development

1. Clone this repository:
   ```bash
   git clone [https://github.com/kruses-locker/firefox-extention.git](https://github.com/kruses-locker/firefox-extention.git)
   cd firefox-extention
