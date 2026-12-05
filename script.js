

(function () {
  'use strict';

  /* 
   * YouTube Music Playlists Configuration
   *  */

  /**
   * Whether clicking a playlist opens in a new browser tab or navigates current tab
   * @type {boolean}
   */
  const OPEN_PLAYLIST_IN_NEW_TAB = false;

  /**
   * Your YouTube Music Playlists
   */
  const DEFAULT_YTM_PLAYLISTS = [
    
  ];

  /*  
   * 1. Storage & WebExtension API Abstraction Layer
   *   */

  const extensionApi = (function () {
    // Firefox WebExtension standard
    if (typeof browser !== 'undefined' && browser.storage && browser.storage.local) {
      return browser;
    }

    // Chromium fallback
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        storage: {
          local: {
            get: (keys) => new Promise((resolve) => chrome.storage.local.get(keys, resolve)),
                        set: (items) => new Promise((resolve) => chrome.storage.local.set(items, resolve)),
                        remove: (keys) => new Promise((resolve) => chrome.storage.local.remove(keys, resolve))
          }
        },
        topSites: chrome.topSites ? {
          get: () => new Promise((resolve) => chrome.topSites.get(resolve))
        } : null,
        history: chrome.history ? {
          search: (query) => new Promise((resolve) => chrome.history.search(query, resolve))
        } : null
      };
    }

    // Standalone / Live Server Preview Fallback (using localStorage & mock data)
    return {
      storage: {
        local: {
          get: async (keys) => {
            const result = {};
            const keyList = Array.isArray(keys) ? keys : (typeof keys === 'string' ? [keys] : Object.keys(keys || {}));
            for (const key of keyList) {
              const val = localStorage.getItem(`velvet_${key}`);
              if (val !== null) {
                try {
                  result[key] = JSON.parse(val);
                } catch {
                  result[key] = val;
                }
              } else if (keys && typeof keys === 'object' && !Array.isArray(keys) && key in keys) {
                result[key] = keys[key];
              }
            }
            return result;
          },
          set: async (items) => {
            for (const [k, v] of Object.entries(items)) {
              localStorage.setItem(`velvet_${k}`, JSON.stringify(v));
            }
          },
          remove: async (keys) => {
            const keyList = Array.isArray(keys) ? keys : [keys];
            keyList.forEach((k) => localStorage.removeItem(`velvet_${k}`));
          }
        }
      },
      topSites: {
        get: async () => [
          { title: 'MDN Web Docs', url: 'https://developer.mozilla.org' },
          { title: 'GitHub', url: 'https://github.com' },
          { title: 'Wikipedia', url: 'https://wikipedia.org' },
          { title: 'DuckDuckGo', url: 'https://duckduckgo.com' },
          { title: 'Figma', url: 'https://figma.com' },
          { title: 'Hacker News', url: 'https://news.ycombinator.com' }
        ]
      },
      history: null
    };
  })();

  /*
   * 2. Constants & Default State
    */

  const STORAGE_KEYS = {
    PINNED_SHORTCUTS: 'pinned_shortcuts',
    HIDDEN_URLS: 'hidden_urls',
    THEME_CONFIG: 'theme_config',
    WALLPAPER_CONFIG: 'wallpaper_config',
    MOVIE_WATCHLIST: 'movie_watchlist',
    CUSTOM_YTM_PLAYLISTS: 'custom_ytm_playlists',
    TMDB_API_KEY: 'tmdb_api_key',
    SEARCH_ENGINE: 'search_engine',
    WIDGET_VISIBILITY: 'widget_visibility',
    WIDGET_LAYOUT: 'widgetLayout',
    SURFACE_STYLE: 'surface_style',
    CLOCK_FONT: 'clock_font',
    CLOCK_STYLE: 'clock_style'
  };

  const CLOCK_FONT_PRESETS = [
    {
      id: 'ultra-thin',
      name: 'Ultra Thin Sans',
      font: '"Inter", "IBM Plex Sans Thin", "IBM Plex Sans", "DejaVu Sans", sans-serif',
      weight: '100',
      style: 'normal',
      tracking: '-0.04em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'heavy-geo',
      name: 'Heavy Geometric',
      font: '"Montserrat", "Space Grotesk", "IBM Plex Sans", "Liberation Sans", sans-serif',
      weight: '800',
      style: 'normal',
      tracking: '-0.04em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'editorial-serif',
      name: 'Editorial Serif',
      font: '"Playfair Display", "Noto Serif Display", "IBM Plex Serif", "Liberation Serif", serif',
      weight: '500',
      style: 'normal',
      tracking: '-0.02em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'italic-serif',
      name: 'Italic Serif Display',
      font: '"Cormorant Garamond", "Z003", "Noto Serif Display", "Liberation Serif", serif',
      weight: '600',
      style: 'italic',
      tracking: '-0.01em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'technical-mono',
      name: 'Technical Mono',
      font: '"JetBrains Mono", "IBM Plex Mono", "DM Mono", "DejaVu Sans Mono", monospace',
      weight: '400',
      style: 'normal',
      tracking: '-0.03em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'tall-condensed',
      name: 'Tall Condensed',
      font: '"Oswald", "IBM Plex Sans Condensed", "Nimbus Sans Narrow", "Liberation Sans Narrow", sans-serif',
      weight: '600',
      style: 'normal',
      tracking: '-0.03em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'rounded-modern',
      name: 'Rounded Modern',
      font: '"Quicksand", "URW Gothic", "Ubuntu", "Cantarell", sans-serif',
      weight: '500',
      style: 'normal',
      tracking: '-0.02em',
      stroke: '0',
      color: '#ffffff'
    },
    {
      id: 'outlined-hollow',
      name: 'Outlined Display',
      font: '"Montserrat", "IBM Plex Sans", "Liberation Sans", sans-serif',
      weight: '800',
      style: 'normal',
      tracking: '-0.02em',
      stroke: '2px #ffffff',
      color: 'transparent'
    }
  ];

  const LEGACY_CLOCK_FONT_MAP = {
    'thin-geometric': 'ultra-thin',
    'bold-editorial': 'heavy-geo',
    'classic-serif': 'editorial-serif',
    'condensed-display': 'tall-condensed'
  };

  const THEME_PRESETS = [
    {
      id: 'velvet-rose',
 name: 'Velvet & Rose',
 bgBase: '#12090c',
 bgGlow: '#241117',
 bgElevated: '#1a0d12',
 textPrimary: '#faf3f3',
 accent: '#e11d48',
 accentSoft: '#fb7185'
    },
    {
      id: 'midnight-cyan',
 name: 'Midnight & Cyan',
 bgBase: '#090d16',
 bgGlow: '#111c30',
 bgElevated: '#0e1524',
 textPrimary: '#f1f5f9',
 accent: '#06b6d4',
 accentSoft: '#22d3ee'
    },
    {
      id: 'emerald-obsidian',
 name: 'Emerald & Obsidian',
 bgBase: '#08100d',
 bgGlow: '#0e2019',
 bgElevated: '#0c1813',
 textPrimary: '#f0fdf4',
 accent: '#10b981',
 accentSoft: '#34d399'
    },
    {
      id: 'amber-espresso',
 name: 'Amber & Espresso',
 bgBase: '#120e0a',
 bgGlow: '#241b12',
 bgElevated: '#1a140e',
 textPrimary: '#fefce8',
 accent: '#d97706',
 accentSoft: '#fbbf24'
    }
  ];

  const DEFAULT_WATCHLIST_MOVIES = [
    {
      id: 'movie-seed-1',
 title: 'Dune: Part Two',
 actor: 'Timothée Chalamet, Zendaya',
 posterUrl: '',
 watched: false
    },
    {
      id: 'movie-seed-2',
 title: 'Blade Runner 2049',
 actor: 'Ryan Gosling, Ana de Armas',
 posterUrl: '',
 watched: false
    },
    {
      id: 'movie-seed-3',
 title: 'Past Lives',
 actor: 'Greta Lee, Teo Yoo',
 posterUrl: '',
 watched: true
    }
  ];

  const DEFAULT_PINNED_SHORTCUTS = [
    { id: 'pin-github', title: 'GitHub', url: 'https://github.com', isPinned: true },
    { id: 'pin-youtube', title: 'YouTube', url: 'https://youtube.com', isPinned: true },
    { id: 'pin-reddit', title: 'Reddit', url: 'https://reddit.com', isPinned: true },
    { id: 'pin-mdn', title: 'MDN', url: 'https://developer.mozilla.org', isPinned: true },
    { id: 'pin-duckduckgo', title: 'DuckDuckGo', url: 'https://duckduckgo.com', isPinned: true },
    { id: 'pin-wikipedia', title: 'Wikipedia', url: 'https://wikipedia.org', isPinned: true }
  ];

  const MAX_TOTAL_SHORTCUTS = 15; // Clean grid limit leaving 1 slot for "+ Add" tile

  /*
   * 3. Helper Utilities
    */

  function normalizeUrl(rawUrl) {
    if (!rawUrl) return '';
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
      const path = parsed.pathname.replace(/\/+$/, '');
      return `${host}${path}`;
    } catch {
      return rawUrl.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
    }
  }

  function getMonogram(title, url) {
    const cleanTitle = (title || '').trim();
    if (cleanTitle) {
      const parts = cleanTitle.split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return cleanTitle.slice(0, 2).toUpperCase();
    }
    const cleanUrl = normalizeUrl(url);
    return cleanUrl.slice(0, 2).toUpperCase() || 'W';
  }

  function getDisplayDomain(rawUrl) {
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      return parsed.hostname.replace(/^www\./, '');
    } catch {
      return rawUrl;
    }
  }

  function getFaviconUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
      return `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(parsed.origin)}`;
    } catch {
      return `https://www.google.com/s2/favicons?sz=64&domain_url=${encodeURIComponent(rawUrl)}`;
    }
  }

  function showToast(message) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 2400);
  }

  /*
   * 4. Signature Overlapping Rainmeter-Style Clock
    */

  class ClockController {
    constructor() {
      this.timeEl = document.getElementById('clockTime');
      this.hoursEl = document.getElementById('clockHours');
      this.minutesEl = document.getElementById('clockMinutes');
      this.secondsEl = document.getElementById('clockSeconds');
      this.dayEl = document.getElementById('clockDay');
      this.dateEl = document.getElementById('clockDate');

      this.dayNames = [
        'Sunday', 'Monday', 'Tuesday', 'Wednesday',
        'Thursday', 'Friday', 'Saturday'
      ];

      this.monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];

      this.init();
    }

    init() {
      this.update();
      setInterval(() => this.update(), 1000);
    }

    update() {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const dayName = this.dayNames[now.getDay()];
      const dayOfMonth = String(now.getDate()).padStart(2, '0');
      const monthName = this.monthNames[now.getMonth()];
      const year = now.getFullYear();

      if (this.hoursEl && this.minutesEl) {
        this.hoursEl.textContent = hours;
        this.minutesEl.textContent = minutes;
        if (this.secondsEl) {
          this.secondsEl.textContent = `:${seconds}`;
        }
      } else if (this.timeEl) {
        this.timeEl.textContent = `${hours}:${minutes}`;
      }

      if (this.dayEl) {
        this.dayEl.textContent = dayName;
      }

      if (this.dateEl) {
        this.dateEl.textContent = `${dayOfMonth} ${monthName} ${year}`;
      }
    }
  }

  /*
   * 5. Minimalist Multi-Engine Search Bar
    */

  const SEARCH_ENGINES = [
    {
      id: 'ddg',
 name: 'DuckDuckGo',
 bang: '!ddg',
 placeholder: 'Search DuckDuckGo or enter URL...',
 buildUrl: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
 iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.8 6.5c-.8-.4-1.8-.5-2.7-.2-1.1.4-1.8 1.5-2 2.7-.1.6 0 1.2.3 1.8-.6-.1-1.2 0-1.7.2-.8.4-1.4 1.2-1.5 2.1-.1 1 .4 2 1.2 2.6 1 .6 2.2.1 2.9-.7.1-.1.3-.3.4-.4.4.5.9.8 1.5.8 1 0 1.9-.5 2.3-1.3.5-.8.5-1.9.2-2.7l-.1-.3c.7-.6 1.2-1.5 1.2-2.6 0-1-.8-1.9-1.7-2.1l-.2.1z"/></svg>`
    },
    {
      id: 'google',
 name: 'Google',
 bang: '!g',
 placeholder: 'Search Google or enter URL...',
 buildUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
 iconSvg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.22-.92 2.26-1.96 2.95v2.45h3.17c1.86-1.71 2.93-4.23 2.93-7.21 0-.69-.06-1.36-.23-1.17z"/><path d="M12.17 21c2.65 0 4.87-.88 6.49-2.38l-3.17-2.45c-.88.59-2.01.94-3.32.94-2.55 0-4.71-1.72-5.48-4.04H3.41v2.53C5.02 18.8 8.34 21 12.17 21z"/><path d="M6.69 13.07c-.2-.59-.31-1.22-.31-1.87s.11-1.28.31-1.87V6.8H3.41A9.81 9.81 0 0 0 2.35 11.2c0 1.58.38 3.08 1.06 4.4l3.28-2.53z"/><path d="M12.17 5.29c1.44 0 2.73.5 3.75 1.47l2.81-2.81C17.03 2.37 14.82 1.4 12.17 1.4 8.34 1.4 5.02 3.6 3.41 6.8l3.28 2.53c.77-2.32 2.93-4.04 5.48-4.04z"/></svg>`
    },
    {
      id: 'brave',
 name: 'Brave Search',
 bang: '!br',
 placeholder: 'Search Brave or enter URL...',
 buildUrl: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
 iconSvg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"/><path d="M9 10l3 2 3-2"/><path d="M12 12v4"/></svg>`
    },
    {
      id: 'perplexity',
 name: 'Perplexity',
 bang: '!px',
 placeholder: 'Ask Perplexity or enter URL...',
 buildUrl: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
 iconSvg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"/><path d="M4.93 4.93l14.14 14.14"/><path d="M19.07 4.93L4.93 19.07"/><rect x="6" y="6" width="12" height="12" rx="1"/></svg>`
    },
    {
      id: 'startpage',
 name: 'Startpage',
 bang: '!sp',
 placeholder: 'Search Startpage or enter URL...',
 buildUrl: (q) => `https://www.startpage.com/sp/search?query=${encodeURIComponent(q)}`,
 iconSvg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>`
    },
    {
      id: 'youtube',
 name: 'YouTube',
 bang: '!yt',
 placeholder: 'Search YouTube or enter URL...',
 buildUrl: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
 iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M23 7s-.2-1.6-.9-2.3c-.9-.9-1.9-.9-2.4-1C16.4 3.5 12 3.5 12 3.5s-4.4 0-7.7.2c-.5.1-1.5.1-2.4 1C1.2 5.4 1 7 1 7S.8 8.9.8 10.8v1.8c0 1.9.2 3.8.2 3.8s.2 1.6.9 2.3c.9.9 2.1.9 2.6 1 1.9.2 7.5.2 7.5.2s4.4 0 7.7-.2c.5-.1 1.5-.1 2.4-1 .7-.7.9-2.3.9-2.3s.2-1.9.2-3.8v-1.8C23.2 8.9 23 7 23 7zM9.8 14.8V8.4l6.2 3.2-6.2 3.2z"/></svg>`
    }
  ];

  const SEARCH_BANGS = {
    ddg: {
      label: 'DuckDuckGo',
 buildUrl: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`
    },
 g: {
   label: 'Google',
 buildUrl: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`
 },
 br: {
   label: 'Brave',
 buildUrl: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}`
 },
 px: {
   label: 'Perplexity',
 buildUrl: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`
 },
 sp: {
   label: 'Startpage',
 buildUrl: (q) => `https://www.startpage.com/sp/search?query=${encodeURIComponent(q)}`
 },
 yt: {
   label: 'YouTube',
 buildUrl: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
 },
 ytm: {
   label: 'YTM',
 buildUrl: (q) => `https://music.youtube.com/search?q=${encodeURIComponent(q)}`
 },
 gh: {
   label: 'GitHub',
 buildUrl: (q) => `https://github.com/search?q=${encodeURIComponent(q)}`
 },
 mdn: {
   label: 'MDN',
 buildUrl: (q) => `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}`
 }
  };

  class SearchController {
    constructor() {
      this.form = document.getElementById('searchForm');
      this.input = document.getElementById('searchInput');
      this.submitBtn = document.getElementById('searchSubmitBtn');
      this.engineBadge = document.getElementById('searchEngineBadge');
      this.selectorWrap = document.getElementById('searchEngineSelector');
      this.engineTrigger = document.getElementById('searchEngineTrigger');
      this.engineMenu = document.getElementById('searchEngineMenu');

      this.activeEngineId = SEARCH_ENGINES[0].id;
      this.init();
    }

    async init() {
      if (!this.form || !this.input) return;

      this.renderEngineMenu();
      this.bindEvents();
      await this.loadSelectedEngine();

      requestAnimationFrame(() => {
        this.input.focus();
      });
    }

    getActiveEngine() {
      return SEARCH_ENGINES.find((e) => e.id === this.activeEngineId) || SEARCH_ENGINES[0];
    }

    async loadSelectedEngine() {
      try {
        const stored = await extensionApi.storage.local.get(STORAGE_KEYS.SEARCH_ENGINE);
        const savedId = stored?.[STORAGE_KEYS.SEARCH_ENGINE];
        if (savedId && SEARCH_ENGINES.some((e) => e.id === savedId)) {
          this.activeEngineId = savedId;
        }
      } catch {}
      this.applySelectedEngine(false);
    }

    async setSelectedEngine(engineId) {
      if (!SEARCH_ENGINES.some((e) => e.id === engineId)) return;
      this.activeEngineId = engineId;
      this.applySelectedEngine(true);
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.SEARCH_ENGINE]: this.activeEngineId
        });
      } catch (err) {
        console.error('Error saving search engine:', err);
      }
    }

    applySelectedEngine(announce = false) {
      const engine = this.getActiveEngine();

      if (this.engineTrigger) {
        this.engineTrigger.title = `Search Engine: ${engine.name} (click to switch)`;
        this.engineTrigger.setAttribute('aria-label', `Search Engine: ${engine.name}`);
        this.engineTrigger.innerHTML = `${engine.iconSvg}<svg class="search-engine-chevron" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
      }

      if (this.input) {
        this.input.placeholder = engine.placeholder;
      }

      if (this.engineMenu) {
        const options = this.engineMenu.querySelectorAll('.search-engine-option');
        options.forEach((btn) => {
          const isSelected = btn.dataset.engineId === engine.id;
          btn.classList.toggle('active', isSelected);
          btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        });
      }

      if (announce) {
        showToast(`Search engine: ${engine.name}`);
      }
    }

    renderEngineMenu() {
      if (!this.engineMenu) return;
      this.engineMenu.textContent = '';

      SEARCH_ENGINES.forEach((engine) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-engine-option';
        btn.dataset.engineId = engine.id;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', 'false');

        const iconSpan = document.createElement('span');
        iconSpan.className = 'search-engine-option-icon';
        iconSpan.innerHTML = engine.iconSvg;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'search-engine-option-name';
        nameSpan.textContent = engine.name;

        const bangSpan = document.createElement('span');
        bangSpan.className = 'search-engine-option-bang';
        bangSpan.textContent = engine.bang;

        btn.appendChild(iconSpan);
        btn.appendChild(nameSpan);
        btn.appendChild(bangSpan);

        btn.addEventListener('click', async () => {
          await this.setSelectedEngine(engine.id);
          this.toggleMenu(false);
          if (this.input) this.input.focus();
        });

          this.engineMenu.appendChild(btn);
      });
    }

    toggleMenu(forceState) {
      if (!this.engineMenu || !this.engineTrigger) return;
      const shouldOpen = typeof forceState === 'boolean'
      ? forceState
      : !this.engineMenu.classList.contains('open');

      this.engineMenu.classList.toggle('open', shouldOpen);
      this.engineMenu.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
      this.engineTrigger.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');

      const searchWidget = document.getElementById('searchWidget');
      if (searchWidget) {
        searchWidget.classList.toggle('is-active', shouldOpen);
      }
    }

    parseBang(rawValue) {
      const match = String(rawValue || '').match(/^!(ddg|g|br|px|sp|yt|ytm|gh|mdn)\s+(.*)$/i);
      if (!match) return null;
      const key = match[1].toLowerCase();
      const engine = SEARCH_BANGS[key];
      if (!engine) return null;
      return {
        key,
 label: engine.label,
 buildUrl: engine.buildUrl,
 cleanQuery: match[2].trim()
      };
    }

    updateEngineBadge() {
      if (!this.engineBadge || !this.input) return;
      const bang = this.parseBang(this.input.value);
      if (bang) {
        this.engineBadge.textContent = bang.label;
        this.engineBadge.classList.add('visible');
      } else {
        this.engineBadge.textContent = '';
        this.engineBadge.classList.remove('visible');
      }
    }

    bindEvents() {
      if (this.engineTrigger) {
        this.engineTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleMenu();
        });
      }

      document.addEventListener('click', (e) => {
        if (this.selectorWrap && !this.selectorWrap.contains(e.target)) {
          this.toggleMenu(false);
        }
      });

      this.input.addEventListener('input', () => {
        const hasText = this.input.value.trim().length > 0;
        if (hasText) {
          this.submitBtn.classList.add('active');
        } else {
          this.submitBtn.classList.remove('active');
        }
        this.updateEngineBadge();
      });

      this.form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSearchOrNavigate();
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this.engineMenu && this.engineMenu.classList.contains('open')) {
            this.toggleMenu(false);
            return;
          }
          if (document.activeElement === this.input) {
            this.input.value = '';
            this.submitBtn.classList.remove('active');
            this.updateEngineBadge();
          }
        }
      });
    }

    isDirectUrl(rawQuery) {
      const query = rawQuery.trim();
      if (!query || query.includes(' ')) return false;

      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(query)) {
        return true;
      }

      if (/^localhost(:\d+)?(\/.*)?$/i.test(query)) return true;
      if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?(\/.*)?$/.test(query)) return true;

      const domainPattern = /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]+)?(\/.*)?$/;
      return domainPattern.test(query);
    }

    resolveDestinationUrl(rawQuery) {
      const query = rawQuery.trim();
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(query)) {
        return query;
      }
      if (/^localhost(:\d+)?(\/.*)?$/i.test(query)) {
        return `http://${query}`;
      }
      return `https://${query}`;
    }

    handleSearchOrNavigate() {
      const rawValue = this.input.value;
      const bang = this.parseBang(rawValue);
      if (bang) {
        window.location.href = bang.buildUrl(bang.cleanQuery);
        return;
      }

      const query = rawValue.trim();
      if (!query) return;

      if (this.isDirectUrl(query)) {
        window.location.href = this.resolveDestinationUrl(query);
      } else {
        const engine = this.getActiveEngine();
        window.location.href = engine.buildUrl(query);
      }
    }
  }

  /*
   * 6. Clean Borderless Shortcut Grid Controller
    */

  class ShortcutsController {
    constructor() {
      this.gridEl = document.getElementById('shortcutsGrid');
      this.modalGridEl = document.getElementById('shortcutsModalGrid');
      this.modalBackdrop = document.getElementById('shortcutsModalBackdrop');
      this.modalCloseBtn = document.getElementById('shortcutsModalCloseBtn');
      this.modalAddBtn = document.getElementById('shortcutsModalAddBtn');
      this.addHeaderBtn = document.getElementById('shortcutsAddBtn');
      this.expandBtn = document.getElementById('shortcutsExpandBtn');
      this.openModalMenuBtn = document.getElementById('openShortcutsModalBtn');
      this.pinnedShortcuts = [];
      this.hiddenUrls = new Set();

      this.init();
    }

    async init() {
      this.bindModalEvents();
      await this.loadStoredData();
      await this.renderGrid();
    }

    bindModalEvents() {
      if (this.addHeaderBtn) {
        this.addHeaderBtn.addEventListener('click', () => {
          if (modalController) modalController.open();
        });
      }
      if (this.modalAddBtn) {
        this.modalAddBtn.addEventListener('click', () => {
          if (modalController) modalController.open();
        });
      }
      if (this.expandBtn) {
        this.expandBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openModal();
        });
      }
      if (this.openModalMenuBtn) {
        this.openModalMenuBtn.addEventListener('click', () => {
          if (widgetsController) widgetsController.toggleMenu(false);
          this.openModal();
        });
      }
      if (this.modalCloseBtn) {
        this.modalCloseBtn.addEventListener('click', () => this.closeModal());
      }
      if (this.modalBackdrop) {
        this.modalBackdrop.addEventListener('click', (e) => {
          if (e.target === this.modalBackdrop) {
            this.closeModal();
          }
        });
      }
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.modalBackdrop && this.modalBackdrop.classList.contains('open')) {
          const addOverlay = document.getElementById('modalOverlay');
          if (addOverlay && addOverlay.classList.contains('open')) return;
          this.closeModal();
        }
      });
    }

    openModal() {
      if (!this.modalBackdrop) return;
      if (watchlistController) watchlistController.closeDrawer();
      if (themeController) themeController.togglePopover(false);
      if (ytmMiniPlayerController) ytmMiniPlayerController.closeModal();
      if (widgetsController) widgetsController.toggleMenu(false);
      if (searchController) searchController.toggleMenu(false);

      this.modalBackdrop.classList.add('open');
      this.modalBackdrop.setAttribute('aria-hidden', 'false');
      const card = document.getElementById('shortcutsModalCard');
      if (card) card.setAttribute('aria-hidden', 'false');
    }

    closeModal() {
      if (!this.modalBackdrop) return;
      this.modalBackdrop.classList.remove('open');
      this.modalBackdrop.setAttribute('aria-hidden', 'true');
      const card = document.getElementById('shortcutsModalCard');
      if (card) card.setAttribute('aria-hidden', 'true');
    }

    async loadStoredData() {
      try {
        const stored = await extensionApi.storage.local.get([
          STORAGE_KEYS.PINNED_SHORTCUTS,
          STORAGE_KEYS.HIDDEN_URLS
        ]);

        if (stored && Array.isArray(stored[STORAGE_KEYS.PINNED_SHORTCUTS])) {
          this.pinnedShortcuts = stored[STORAGE_KEYS.PINNED_SHORTCUTS];
        } else {
          this.pinnedShortcuts = [...DEFAULT_PINNED_SHORTCUTS];
          await this.savePinnedShortcuts();
        }

        if (stored && Array.isArray(stored[STORAGE_KEYS.HIDDEN_URLS])) {
          this.hiddenUrls = new Set(stored[STORAGE_KEYS.HIDDEN_URLS]);
        }
      } catch (err) {
        console.warn('Error loading shortcuts:', err);
        this.pinnedShortcuts = [...DEFAULT_PINNED_SHORTCUTS];
      }
    }

    async savePinnedShortcuts() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.PINNED_SHORTCUTS]: this.pinnedShortcuts
        });
      } catch (err) {
        console.error('Error saving pinned shortcuts:', err);
      }
    }

    async saveHiddenUrls() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.HIDDEN_URLS]: Array.from(this.hiddenUrls)
        });
      } catch (err) {
        console.error('Error saving hidden URLs:', err);
      }
    }

    async fetchRecentVisits() {
      const candidates = [];

      if (extensionApi.topSites && typeof extensionApi.topSites.get === 'function') {
        try {
          const topSites = await extensionApi.topSites.get();
          if (Array.isArray(topSites)) {
            candidates.push(...topSites);
          }
        } catch (err) {
          console.warn('topSites error:', err);
        }
      }

      if (candidates.length < 8 && extensionApi.history && typeof extensionApi.history.search === 'function') {
        try {
          const historyItems = await extensionApi.history.search({
            text: '',
            maxResults: 24,
            startTime: 0
          });
          if (Array.isArray(historyItems)) {
            for (const item of historyItems) {
              if (item.url && !item.url.startsWith('about:') && !item.url.startsWith('chrome:')) {
                candidates.push({
                  title: item.title || getDisplayDomain(item.url),
                                url: item.url
                });
              }
            }
          }
        } catch (err) {
          console.warn('History error:', err);
        }
      }

      return candidates;
    }

    async getCombinedShortcuts() {
      const combined = [];
      const seenUrls = new Set();

      for (const item of this.pinnedShortcuts) {
        const norm = normalizeUrl(item.url);
        if (!seenUrls.has(norm)) {
          seenUrls.add(norm);
          combined.push({
            ...item,
            isPinned: true
          });
        }
      }

      const remainingSlots = Math.max(0, MAX_TOTAL_SHORTCUTS - combined.length);
      if (remainingSlots > 0) {
        const recentCandidates = await this.fetchRecentVisits();

        for (const item of recentCandidates) {
          if (combined.length >= MAX_TOTAL_SHORTCUTS) break;
          if (!item.url) continue;

          const norm = normalizeUrl(item.url);
          if (!seenUrls.has(norm) && !this.hiddenUrls.has(norm)) {
            seenUrls.add(norm);
            combined.push({
              id: `recent-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
                          title: (item.title || getDisplayDomain(item.url)).trim(),
                          url: item.url,
                          isPinned: false
            });
          }
        }
      }

      return combined;
    }

    async renderGrid() {
      const shortcuts = await this.getCombinedShortcuts();
      const targets = [this.gridEl, this.modalGridEl].filter(Boolean);

      targets.forEach((targetEl) => {
        targetEl.textContent = '';
        shortcuts.forEach((item) => {
          const tile = this.createShortcutTile(item);
          targetEl.appendChild(tile);
        });
        targetEl.appendChild(this.createAddTile());
      });
    }

    createShortcutTile(item) {
      const tile = document.createElement('a');
      tile.className = 'shortcut-tile';
      tile.href = item.url;
      tile.setAttribute('role', 'listitem');
      tile.setAttribute('title', `${item.title} (${item.url})`);

      const iconBox = document.createElement('div');
      iconBox.className = 'tile-icon-box';

      if (item.isPinned) {
        const dot = document.createElement('div');
        dot.className = 'tile-pin-dot';
        dot.title = 'Pinned';
        iconBox.appendChild(dot);
      }

      const microActions = document.createElement('div');
      microActions.className = 'tile-micro-actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `micro-btn ${item.isPinned ? 'pinned' : ''}`;
      pinBtn.title = item.isPinned ? 'Unpin' : 'Pin to top';
      pinBtn.setAttribute('aria-label', pinBtn.title);

      pinBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="9" height="9" fill="${item.isPinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2">
      <path d="M16 4l4 4-2.5 2.5 1.5 6-4-4L9 14.5l-4.5 4.5L3 17.5 7.5 13 6 7l6-4 2 2z"/>
      </svg>
      `;

      pinBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.togglePin(item);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'micro-btn';
      removeBtn.title = item.isPinned ? 'Delete' : 'Hide';
      removeBtn.setAttribute('aria-label', removeBtn.title);

      removeBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="8" height="8" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
      `;

      removeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.removeShortcut(item);
      });

      microActions.appendChild(pinBtn);
      microActions.appendChild(removeBtn);
      iconBox.appendChild(microActions);

      const faviconImg = document.createElement('img');
      faviconImg.className = 'tile-favicon';
      faviconImg.alt = '';
      faviconImg.loading = 'lazy';
      faviconImg.src = getFaviconUrl(item.url);

      const monogramFallback = document.createElement('span');
      monogramFallback.className = 'tile-avatar';
      monogramFallback.textContent = getMonogram(item.title, item.url);
      monogramFallback.style.display = 'none';

      faviconImg.addEventListener('error', () => {
        faviconImg.style.display = 'none';
        monogramFallback.style.display = 'inline-block';
      });

      iconBox.appendChild(faviconImg);
      iconBox.appendChild(monogramFallback);
      tile.appendChild(iconBox);

      const label = document.createElement('span');
      label.className = 'tile-label';
      label.textContent = item.title || getDisplayDomain(item.url);
      tile.appendChild(label);

      return tile;
    }

    createAddTile() {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile-add-btn';
      tile.setAttribute('aria-label', 'Add custom shortcut');
      tile.setAttribute('role', 'listitem');

      const iconBox = document.createElement('div');
      iconBox.className = 'tile-add-icon';
      iconBox.innerHTML = `
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <line x1="12" y1="5" x2="12" y2="19"></line>
      <line x1="5" y1="12" x2="19" y2="12"></line>
      </svg>
      `;

      const label = document.createElement('span');
      label.className = 'tile-add-label';
      label.textContent = 'Add';

      tile.appendChild(iconBox);
      tile.appendChild(label);

      tile.addEventListener('click', () => {
        modalController.open();
      });

      return tile;
    }

    async togglePin(item) {
      const norm = normalizeUrl(item.url);

      if (item.isPinned) {
        this.pinnedShortcuts = this.pinnedShortcuts.filter((p) => normalizeUrl(p.url) !== norm);
        await this.savePinnedShortcuts();
        showToast(`Unpinned "${item.title}"`);
      } else {
        this.pinnedShortcuts.push({
          id: `pin-${Date.now()}`,
                                  title: item.title,
                                  url: item.url,
                                  isPinned: true
        });
        await this.savePinnedShortcuts();
        showToast(`Pinned "${item.title}"`);
      }

      await this.renderGrid();
    }

    async removeShortcut(item) {
      const norm = normalizeUrl(item.url);

      if (item.isPinned) {
        this.pinnedShortcuts = this.pinnedShortcuts.filter((p) => normalizeUrl(p.url) !== norm);
        await this.savePinnedShortcuts();
        showToast(`Removed "${item.title}"`);
      } else {
        this.hiddenUrls.add(norm);
        await this.saveHiddenUrls();
        showToast(`Hidden "${item.title}"`);
      }

      await this.renderGrid();
    }

    async addCustomShortcut(title, rawUrl) {
      let finalUrl = rawUrl.trim();
      if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(finalUrl)) {
        finalUrl = `https://${finalUrl}`;
      }

      const newShortcut = {
        id: `pin-${Date.now()}`,
 title: title.trim() || getDisplayDomain(finalUrl),
 url: finalUrl,
 isPinned: true,
 isCustom: true
      };

      this.pinnedShortcuts.push(newShortcut);
      await this.savePinnedShortcuts();
      await this.renderGrid();

      showToast(`Added "${newShortcut.title}"`);
    }
  }

  /*
   * 7. Minimalist Modal Dialog Controller
    */

  class ModalController {
    constructor() {
      this.overlay = document.getElementById('modalOverlay');
      this.form = document.getElementById('addShortcutForm');
      this.titleInput = document.getElementById('shortcutTitleInput');
      this.urlInput = document.getElementById('shortcutUrlInput');
      this.closeBtn = document.getElementById('modalCloseBtn');
      this.cancelBtn = document.getElementById('modalCancelBtn');
      this.errorEl = document.getElementById('formError');

      this.bindEvents();
    }

    bindEvents() {
      if (!this.overlay) return;

      if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
      if (this.cancelBtn) this.cancelBtn.addEventListener('click', () => this.close());

      this.overlay.addEventListener('click', (e) => {
        if (e.target === this.overlay) this.close();
      });

        window.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && this.overlay.classList.contains('open')) {
            this.close();
          }
        });

        if (this.form) {
          this.form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleSubmit();
          });
        }
    }

    open() {
      if (!this.overlay) return;
      this.clearError();
      this.form.reset();
      this.overlay.classList.add('open');
      this.overlay.setAttribute('aria-hidden', 'false');

      setTimeout(() => {
        if (this.titleInput) this.titleInput.focus();
      }, 50);
    }

    close() {
      if (!this.overlay) return;
      this.overlay.classList.remove('open');
      this.overlay.setAttribute('aria-hidden', 'true');
      this.clearError();

      const shortcutsModal = document.getElementById('shortcutsModalBackdrop');
      if (!shortcutsModal || !shortcutsModal.classList.contains('open')) {
        const searchInput = document.getElementById('searchInput');
        if (searchInput) searchInput.focus();
      }
    }

    showError(msg) {
      if (this.errorEl) {
        this.errorEl.textContent = msg;
      }
    }

    clearError() {
      if (this.errorEl) {
        this.errorEl.textContent = '';
      }
    }

    handleSubmit() {
      const title = this.titleInput.value.trim();
      const rawUrl = this.urlInput.value.trim();

      if (!rawUrl) {
        this.showError('Please enter a web address or domain.');
        this.urlInput.focus();
        return;
      }

      let valid = false;
      try {
        const testUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        const parsed = new URL(testUrl);
        if (parsed.hostname.length > 0) {
          valid = true;
        }
      } catch {
        valid = false;
      }

      if (!valid) {
        this.showError('Please enter a valid URL (e.g. github.com).');
        this.urlInput.focus();
        return;
      }

      shortcutsController.addCustomShortcut(title, rawUrl);
      this.close();
    }
  }

  /*
   * 8. YouTube Music Playlists Controller
    */

  class PlaylistsController {
    constructor() {
      this.shelfEl = document.getElementById('playlistsShelf');
      this.playlists = [];
      this.init();
    }

    async init() {
      if (!this.shelfEl) return;
      await this.loadPlaylists();
      this.render();
    }

    async loadPlaylists() {
      try {
        const stored = await extensionApi.storage.local.get(STORAGE_KEYS.CUSTOM_YTM_PLAYLISTS);
        if (stored && Array.isArray(stored[STORAGE_KEYS.CUSTOM_YTM_PLAYLISTS])) {
          this.playlists = stored[STORAGE_KEYS.CUSTOM_YTM_PLAYLISTS];
        } else {
          this.playlists = DEFAULT_YTM_PLAYLISTS.map((p) => ({ ...p }));
          await this.savePlaylists();
        }
      } catch (err) {
        console.warn('Error loading playlists:', err);
        this.playlists = DEFAULT_YTM_PLAYLISTS.map((p) => ({ ...p }));
      }
    }

    async savePlaylists() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.CUSTOM_YTM_PLAYLISTS]: this.playlists
        });
      } catch (err) {
        console.error('Error saving playlists:', err);
      }
    }

    async addPlaylist({ title, url, cover }) {
      const cleanUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url) ? url : `https://${url}`;
      const newPlaylist = {
        id: `ytm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
 title: title.trim() || 'Untitled Playlist',
 url: cleanUrl,
 cover: (cover || '').trim()
      };

      this.playlists.push(newPlaylist);
      await this.savePlaylists();
      this.render();
      showToast(`Added "${newPlaylist.title}"`);
    }

    async removePlaylist(id, title) {
      this.playlists = this.playlists.filter((p) => p.id !== id);
      await this.savePlaylists();
      this.render();
      showToast(`Removed "${title || 'Playlist'}"`);
    }

    render() {
      if (!this.shelfEl) return;
      this.shelfEl.textContent = '';

      this.playlists.forEach((playlist, index) => {
        if (!playlist.id) {
          playlist.id = `ytm-legacy-${index}-${Date.now()}`;
        }
        const pill = this.createPlaylistPill(playlist);
        this.shelfEl.appendChild(pill);
      });

      this.shelfEl.appendChild(this.createAddPlaylistPill());
    }

    createMusicNoteSvg() {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '18');
      svg.setAttribute('height', '18');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M9 18V5l12-2v13');
      svg.appendChild(path);

      const c1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c1.setAttribute('cx', '6');
      c1.setAttribute('cy', '18');
      c1.setAttribute('r', '3');
      svg.appendChild(c1);

      const c2 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c2.setAttribute('cx', '18');
      c2.setAttribute('cy', '16');
      c2.setAttribute('r', '3');
      svg.appendChild(c2);

      return svg;
    }

    createPlaylistPill(playlist) {
      const pill = document.createElement('a');
      pill.className = 'playlist-pill';
      pill.href = playlist.url || '#';
      pill.setAttribute('role', 'listitem');
      pill.setAttribute('title', `${playlist.title || 'Playlist'} (YouTube Music)`);

      if (OPEN_PLAYLIST_IN_NEW_TAB) {
        pill.target = '_blank';
        pill.rel = 'noopener noreferrer';
      }

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'playlist-remove-btn';
      removeBtn.textContent = '×';
      removeBtn.title = 'Remove playlist';
      removeBtn.setAttribute('aria-label', `Remove "${playlist.title || 'Playlist'}"`);
      removeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.removePlaylist(playlist.id, playlist.title);
      });
      pill.appendChild(removeBtn);

      const coverWrap = document.createElement('div');
      coverWrap.className = 'playlist-cover-wrap';

      const fallback = document.createElement('div');
      fallback.className = 'playlist-cover-fallback';
      fallback.appendChild(this.createMusicNoteSvg());

      if (playlist.cover) {
        const img = document.createElement('img');
        img.className = 'playlist-cover-img';
        img.alt = playlist.title || 'Playlist cover';
        img.loading = 'lazy';
        img.src = playlist.cover;

        fallback.style.display = 'none';

        img.addEventListener('error', () => {
          img.style.display = 'none';
          fallback.style.display = 'flex';
        });

        coverWrap.appendChild(img);
        coverWrap.appendChild(fallback);
      } else {
        coverWrap.appendChild(fallback);
      }

      pill.appendChild(coverWrap);

      const title = document.createElement('span');
      title.className = 'playlist-title';
      title.textContent = playlist.title || 'Untitled Playlist';
      pill.appendChild(title);

      const playIcon = document.createElement('div');
      playIcon.className = 'playlist-play-icon';
      const playSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      playSvg.setAttribute('viewBox', '0 0 24 24');
      playSvg.setAttribute('width', '12');
      playSvg.setAttribute('height', '12');
      playSvg.setAttribute('fill', 'currentColor');
      playSvg.setAttribute('aria-hidden', 'true');
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      poly.setAttribute('points', '6 3 20 12 6 21 6 3');
      playSvg.appendChild(poly);
      playIcon.appendChild(playSvg);
      pill.appendChild(playIcon);

      return pill;
    }

    createAddPlaylistPill() {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'playlist-add-pill';
      btn.setAttribute('role', 'listitem');
      btn.setAttribute('aria-label', 'Add YouTube Music playlist');

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '15');
      svg.setAttribute('height', '15');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2.2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('aria-hidden', 'true');

      const l1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l1.setAttribute('x1', '12');
      l1.setAttribute('y1', '5');
      l1.setAttribute('x2', '12');
      l1.setAttribute('y2', '19');

      const l2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l2.setAttribute('x1', '5');
      l2.setAttribute('y1', '12');
      l2.setAttribute('x2', '19');
      l2.setAttribute('y2', '12');

      svg.appendChild(l1);
      svg.appendChild(l2);

      const label = document.createElement('span');
      label.textContent = 'Add';

      btn.appendChild(svg);
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        if (playlistModalController) {
          playlistModalController.open();
        }
      });

      return btn;
    }
  }

  class PlaylistModalController {
    constructor() {
      this.overlay = document.getElementById('playlistModalOverlay');
      this.form = document.getElementById('addPlaylistForm');
      this.titleInput = document.getElementById('playlistTitleInput');
      this.urlInput = document.getElementById('playlistUrlInput');
      this.coverUrlInput = document.getElementById('playlistCoverUrlInput');
      this.coverFileInput = document.getElementById('playlistCoverFileInput');
      this.fileStatusEl = document.getElementById('playlistFileStatus');
      this.errorEl = document.getElementById('playlistFormError');
      this.closeBtn = document.getElementById('playlistModalCloseBtn');
      this.cancelBtn = document.getElementById('playlistModalCancelBtn');

      this.localCoverDataUrl = '';
      this.bindEvents();
    }

    bindEvents() {
      if (!this.overlay) return;

      if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
      if (this.cancelBtn) this.cancelBtn.addEventListener('click', () => this.close());

      this.overlay.addEventListener('click', (e) => {
        if (e.target === this.overlay) this.close();
      });

        window.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && this.overlay.classList.contains('open')) {
            this.close();
          }
        });

        if (this.coverFileInput) {
          this.coverFileInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            this.handleFileSelection(file);
          });
        }

        if (this.form) {
          this.form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleSubmit();
          });
        }
    }

    open() {
      if (!this.overlay) return;
      this.clearError();
      this.localCoverDataUrl = '';
      if (this.form) this.form.reset();
      if (this.fileStatusEl) this.fileStatusEl.textContent = 'No file chosen';
      this.overlay.classList.add('open');
      this.overlay.setAttribute('aria-hidden', 'false');

      setTimeout(() => {
        if (this.titleInput) this.titleInput.focus();
      }, 50);
    }

    close() {
      if (!this.overlay) return;
      this.overlay.classList.remove('open');
      this.overlay.setAttribute('aria-hidden', 'true');
      this.clearError();
      this.localCoverDataUrl = '';
    }

    showError(msg) {
      if (this.errorEl) this.errorEl.textContent = msg;
    }

    clearError() {
      if (this.errorEl) this.errorEl.textContent = '';
    }

    resizeImageToDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file.'));
          img.onload = () => {
            const size = 200;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas unavailable.'));
              return;
            }

            // Center-crop to square
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

            try {
              resolve(canvas.toDataURL('image/jpeg', 0.85));
            } catch (err) {
              reject(err);
            }
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    async handleFileSelection(file) {
      this.clearError();
      if (!file) {
        this.localCoverDataUrl = '';
        if (this.fileStatusEl) this.fileStatusEl.textContent = 'No file chosen';
        return;
      }

      if (!file.type.startsWith('image/')) {
        this.localCoverDataUrl = '';
        if (this.fileStatusEl) this.fileStatusEl.textContent = 'No file chosen';
        this.showError('Please choose an image file.');
        return;
      }

      try {
        if (this.fileStatusEl) this.fileStatusEl.textContent = 'Processing...';
        this.localCoverDataUrl = await this.resizeImageToDataUrl(file);
        if (this.fileStatusEl) this.fileStatusEl.textContent = file.name;
      } catch {
        this.localCoverDataUrl = '';
        if (this.fileStatusEl) this.fileStatusEl.textContent = 'No file chosen';
        this.showError('Could not process that image.');
      }
    }

    async handleSubmit() {
      const title = this.titleInput ? this.titleInput.value.trim() : '';
      const rawUrl = this.urlInput ? this.urlInput.value.trim() : '';
      const coverUrl = this.coverUrlInput ? this.coverUrlInput.value.trim() : '';

      if (!title) {
        this.showError('Please enter a playlist name.');
        if (this.titleInput) this.titleInput.focus();
        return;
      }

      if (!rawUrl) {
        this.showError('Please enter a YouTube Music playlist URL.');
        if (this.urlInput) this.urlInput.focus();
        return;
      }

      let validUrl = false;
      try {
        const testUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        const parsed = new URL(testUrl);
        if (parsed.hostname.length > 0) validUrl = true;
      } catch {
        validUrl = false;
      }

      if (!validUrl) {
        this.showError('Please enter a valid playlist URL.');
        if (this.urlInput) this.urlInput.focus();
        return;
      }

      const cover = this.localCoverDataUrl || coverUrl;
      await playlistsController.addPlaylist({ title, url: rawUrl, cover });
      this.close();
    }
  }

  /*
   * 9. Tab & Media Bridge Helpers
    */

  function runtimeHasError() {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError);
  }

  function getThumbnailFromUrl(url) {
    if (!url) return '';
    try {
      const videoId = new URL(url).searchParams.get('v');
      if (videoId) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    } catch {}
    return '';
  }

  function parseTrackDetails(tabTitle) {
    if (!tabTitle) return { title: '', artist: '' };
    const clean = tabTitle.trim().replace(/^\(\d+\+?\)\s*/, '');

    if (!clean || ['YouTube Music', 'YouTube', 'Spotify'].includes(clean)) {
      return { title: '', artist: '' };
    }

    const stripSuffix = (str) =>
    str.replace(/(?:\s*[-|]\s*YouTube Music|\s*[-|]\s*YouTube)$/i, '').trim();

    if (clean.includes(' • ')) {
      const parts = clean.split(' • ');
      return {
        title: parts[0].trim(),
 artist: stripSuffix(parts.slice(1).join(' • '))
      };
    }

    if (/(?:\s*[-|]\s*YouTube Music)$/i.test(clean)) {
      const stripped = stripSuffix(clean);
      if (stripped.includes(' - ')) {
        const parts = stripped.split(' - ');
        return { title: parts[0].trim(), artist: parts.slice(1).join(' - ').trim() };
      }
      return { title: stripped, artist: 'YouTube Music' };
    }

    if (/(?:\s*[-|]\s*YouTube)$/i.test(clean)) {
      const stripped = stripSuffix(clean);
      return { title: stripped, artist: 'YouTube' };
    }

    return { title: clean, artist: '' };
  }

  async function getOpenMediaTabs() {
    const tabsApi = (typeof browser !== 'undefined' && browser.tabs) ? browser.tabs :
    (typeof chrome !== 'undefined' && chrome.tabs ? chrome.tabs : null);
    if (!tabsApi || !tabsApi.query) return [];

    try {
      if (typeof browser !== 'undefined' && browser.tabs?.query) {
        return await browser.tabs.query({});
      }
      return await new Promise((resolve) => chrome.tabs.query({}, resolve));
    } catch {
      return [];
    }
  }

  function findBestMusicTab(tabs) {
    if (!Array.isArray(tabs) || tabs.length === 0) return null;

    // 1. Prioritize YouTube Music tabs (playing first, then paused)
    const ytmTabs = tabs.filter((t) => t.url && t.url.includes('music.youtube.com'));
    if (ytmTabs.length > 0) {
      return ytmTabs.find((t) => t.audible) || ytmTabs[0];
    }

    // 2. Any currently audible media tab
    const audibleMedia = tabs.find((t) => t.audible && t.url && (
      t.url.includes('youtube.com/watch') || t.url.includes('spotify.com')
    ));
    if (audibleMedia) return audibleMedia;

    // 3. Fallback to any open YouTube watch or Spotify tab
    return tabs.find((t) => t.url && (
      t.url.includes('youtube.com/watch') || t.url.includes('spotify.com')
    )) || null;
  }

  /*
   * 10. Stabilized Live Mini-Player Controller (Zero-Flicker In-Place DOM)
    */

  class YtmMiniPlayerController {
    constructor() {
      this.containerEl = document.getElementById('ytmMiniPlayer');
      this.contentEl = document.getElementById('ytmPlayerContent') || this.containerEl;
      this.modalBackdrop = document.getElementById('musicModalBackdrop');
      this.modalBodyEl = document.getElementById('musicModalBody');
      this.modalCloseBtn = document.getElementById('musicModalCloseBtn');
      this.openModalMenuBtn = document.getElementById('openMusicModalBtn');

      this.currentTabId = null;
      this.currentWindowId = null;
      this.pollTimer = null;
      this.progressTimer = null;
      this.actionLockUntil = 0;
      this.injectedTabs = new Set();
      this.lastRenderedKey = '';
      this.domRefs = null;
      this.modalRefs = null;
      this.lastSampledArt = '';
      this.isScrubbing = false;
      this.scrubRatio = 0;

      this.progressState = {
        currentTime: 0,
        duration: 0,
        lastSyncAt: Date.now()
      };

      this.currentState = {
        hasTrack: false,
        isPlaying: false,
        title: '',
        artist: '',
        albumArt: ''
      };

      this.init();
    }

    async init() {
      if (!this.containerEl) return;

      this.bindModalEvents();

      const runtimeApi = (typeof browser !== 'undefined' && browser.runtime) ? browser.runtime :
      (typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime : null);
      if (runtimeApi && runtimeApi.onMessage) {
        runtimeApi.onMessage.addListener((message, sender) => {
          if ((message?.type === 'MEDIA_STATE' || message?.type === 'YTM_STATE_CHANGED')) {
            if (Date.now() < this.actionLockUntil) return;
            if (!sender?.tab || sender.tab.id === this.currentTabId) {
              const payload = message.data || message;
              this.applyState({
                hasTrack: typeof payload.hasTrack === 'boolean' ? payload.hasTrack : Boolean(payload.title),
                isPlaying: Boolean(payload.isPlaying),
                title: payload.title || '',
                artist: payload.artist || '',
                albumArt: payload.artwork || payload.albumArt || '',
                currentTime: Number(payload.currentTime) || 0,
                duration: Number(payload.duration) || 0
              });
            }
          }
        });
      }

      await this.pollYtmTab();
      this.pollTimer = setInterval(() => {
        if (!document.hidden) {
          this.pollYtmTab();
        }
      }, 500);
      this.progressTimer = setInterval(() => this.tickProgress(), 250);
    }

    bindModalEvents() {
      if (this.openModalMenuBtn) {
        this.openModalMenuBtn.addEventListener('click', () => {
          if (widgetsController) widgetsController.toggleMenu(false);
          this.openModal();
        });
      }
      if (this.modalCloseBtn) {
        this.modalCloseBtn.addEventListener('click', () => this.closeModal());
      }
      if (this.modalBackdrop) {
        this.modalBackdrop.addEventListener('click', (e) => {
          if (e.target === this.modalBackdrop) {
            this.closeModal();
          }
        });
      }
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.modalBackdrop && this.modalBackdrop.classList.contains('open')) {
          this.closeModal();
        }
      });
    }

    openModal() {
      if (!this.modalBackdrop) return;
      if (watchlistController) watchlistController.closeDrawer();
      if (themeController) themeController.togglePopover(false);
      if (shortcutsController) shortcutsController.closeModal();
      if (widgetsController) widgetsController.toggleMenu(false);
      if (searchController) searchController.toggleMenu(false);

      this.modalBackdrop.classList.add('open');
      this.modalBackdrop.setAttribute('aria-hidden', 'false');
      const card = document.getElementById('musicModalCard');
      if (card) card.setAttribute('aria-hidden', 'false');
    }

    closeModal() {
      if (!this.modalBackdrop) return;
      this.modalBackdrop.classList.remove('open');
      this.modalBackdrop.setAttribute('aria-hidden', 'true');
      const card = document.getElementById('musicModalCard');
      if (card) card.setAttribute('aria-hidden', 'true');
    }

    async ensureBridgeInjected(tabId, force = false) {
      if (!tabId || (!force && this.injectedTabs.has(tabId))) return;
      const scriptingApi = (typeof browser !== 'undefined' && browser.scripting) ? browser.scripting :
      (typeof chrome !== 'undefined' && chrome.scripting ? chrome.scripting : null);
      if (scriptingApi && scriptingApi.executeScript) {
        try {
          await scriptingApi.executeScript({ target: { tabId }, files: ['ytm-bridge.js'] });
          this.injectedTabs.add(tabId);
        } catch {}
      }
    }

    async sendMessageWithAutoInject(tabId, message) {
      let response = await this.sendMessageToTab(tabId, message);
      if (response === null) {
        await this.ensureBridgeInjected(tabId, true);
        await new Promise((resolve) => setTimeout(resolve, 150));
        response = await this.sendMessageToTab(tabId, message);
      }
      return response;
    }

    async sendMessageToTab(tabId, message) {
      if (!tabId) return null;

      if (typeof browser !== 'undefined' && browser.tabs?.sendMessage) {
        try {
          const res = await browser.tabs.sendMessage(tabId, message);
          return res || null;
        } catch {
          return null;
        }
      }

      if (typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
        return new Promise((resolve) => {
          try {
            chrome.tabs.sendMessage(tabId, message, (response) => {
              resolve(runtimeHasError() ? null : (response || null));
            });
          } catch {
            resolve(null);
          }
        });
      }

      return null;
    }

    async executeDirectMediaFallback(tabId, actionType, payload = 0) {
      if (!tabId) return null;
      const scriptingApi = (typeof browser !== 'undefined' && browser.scripting) ? browser.scripting :
      (typeof chrome !== 'undefined' && chrome.scripting ? chrome.scripting : null);
      if (!scriptingApi || !scriptingApi.executeScript) return null;

      try {
        const results = await scriptingApi.executeScript({
          target: { tabId },
          args: [actionType, payload],
          func: (action, argVal) => {
            const media =
            Array.from(document.querySelectorAll('video, audio')).find((m) => m.currentSrc) ||
            document.querySelector('video');

            if (action === 'TOGGLE_PLAY') {
              const btn =
              document.querySelector('ytmusic-player-bar #play-pause-button') ||
              document.querySelector('#play-pause-button') ||
              document.querySelector('.ytp-play-button') ||
              document.querySelector('[data-testid="control-button-playpause"]');
              if (btn) btn.click();
              else if (media) media.paused ? media.play().catch(() => {}) : media.pause();
            } else if (action === 'NEXT_TRACK') {
              const btn =
              document.querySelector('ytmusic-player-bar .next-button') ||
              document.querySelector('.next-button') ||
              document.querySelector('.ytp-next-button') ||
              document.querySelector('[data-testid="control-button-skip-forward"]');
              if (btn) btn.click();
            } else if (action === 'PREV_TRACK') {
              const btn =
              document.querySelector('ytmusic-player-bar .previous-button') ||
              document.querySelector('.previous-button') ||
              document.querySelector('.ytp-prev-button') ||
              document.querySelector('[data-testid="control-button-skip-back"]');
              if (btn) btn.click();
            } else if (action === 'SEEK_TO') {
              if (media && Number.isFinite(media.duration) && media.duration > 0) {
                const target = Math.max(0, Math.min(media.duration, Number(argVal) || 0));
                media.currentTime = target;
              }
            }

            return {
              currentTime: (media && Number.isFinite(media.currentTime)) ? media.currentTime : 0,
              duration: (media && Number.isFinite(media.duration) && media.duration > 0) ? media.duration : 0
            };
          }
        });
        return results?.[0]?.result || null;
      } catch {
        return null;
      }
    }

    async pollYtmTab() {
      if (Date.now() < this.actionLockUntil) return;

      const tabs = await getOpenMediaTabs();
      const mediaTab = findBestMusicTab(tabs);

      if (!mediaTab) {
        this.currentTabId = null;
        this.currentWindowId = null;
        this.applyState({ hasTrack: false, isPlaying: false, title: '', artist: '', albumArt: '' });
        return;
      }

      this.currentTabId = mediaTab.id;
      this.currentWindowId = mediaTab.windowId;

      await this.ensureBridgeInjected(mediaTab.id);

      const bridgeStatus = await this.sendMessageWithAutoInject(mediaTab.id, { type: 'GET_STATUS' });

      if (bridgeStatus && bridgeStatus.hasTrack) {
        this.applyState({
          hasTrack: true,
          isPlaying: Boolean(bridgeStatus.isPlaying),
          title: bridgeStatus.title,
          artist: bridgeStatus.artist || 'YouTube Music',
          albumArt: bridgeStatus.artwork || bridgeStatus.albumArt || getThumbnailFromUrl(mediaTab.url),
          currentTime: bridgeStatus.currentTime || 0,
          duration: bridgeStatus.duration || 0
        });
        return;
      }

      const parsed = parseTrackDetails(mediaTab.title);
      if (parsed.title) {
        this.applyState({
          hasTrack: true,
          isPlaying: Boolean(mediaTab.audible),
          title: parsed.title,
          artist: parsed.artist || 'YouTube Music',
          albumArt: getThumbnailFromUrl(mediaTab.url)
        });
      } else {
        this.applyState({ hasTrack: false, isPlaying: false, title: '', artist: '', albumArt: '' });
      }
    }

    formatTime(totalSeconds) {
      const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      if (h > 0) {
        return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      }
      return `${m}:${String(s).padStart(2, '0')}`;
    }

    applyState(next) {
      if (!this.isScrubbing && (typeof next.currentTime === 'number' || typeof next.duration === 'number')) {
        this.syncProgress(next.currentTime || 0, next.duration || 0);
      }

      const stateKey = `${next.hasTrack}|${next.isPlaying}|${next.title}|${next.artist}|${next.albumArt}`;
      if (stateKey === this.lastRenderedKey) return;
      this.lastRenderedKey = stateKey;

      this.currentState = {
        hasTrack: Boolean(next.hasTrack),
        isPlaying: Boolean(next.isPlaying),
        title: next.title || '',
        artist: next.artist || '',
        albumArt: next.albumArt || ''
      };

      if (!next.hasTrack) {
        this.renderIdleState(Boolean(this.currentTabId));
        return;
      }

      this.updateActivePlayerInPlace();
    }

    syncProgress(currentTime, duration) {
      if (this.isScrubbing) return;
      this.progressState.currentTime = Math.max(0, Number(currentTime) || 0);
      this.progressState.duration = Math.max(0, Number(duration) || 0);
      this.progressState.lastSyncAt = Date.now();
      this.renderProgressBar();
    }

    tickProgress() {
      if (this.isScrubbing) return;
      if (!this.currentState.hasTrack || !this.currentState.isPlaying) return;
      if (this.progressState.duration <= 0) return;
      this.renderProgressBar();
    }

    renderProgressBar() {
      const { currentTime, duration, lastSyncAt } = this.progressState;

      let displayTime = 0;
      let pct = 0;

      if (duration > 0) {
        if (this.isScrubbing) {
          displayTime = duration * this.scrubRatio;
          pct = this.scrubRatio * 100;
        } else {
          const elapsed = this.currentState.isPlaying ? (Date.now() - lastSyncAt) / 1000 : 0;
          displayTime = Math.max(0, Math.min(duration, currentTime + elapsed));
          pct = Math.max(0, Math.min(100, (displayTime / duration) * 100));
        }
      }

      const pctStr = `${pct.toFixed(2)}%`;
      const elapsedText = this.formatTime(displayTime);
      const totalText = this.formatTime(duration);

      [this.domRefs, this.modalRefs].forEach((refs) => {
        if (!refs) return;
        if (refs.progressFill) refs.progressFill.style.width = pctStr;
        if (refs.progressThumb) refs.progressThumb.style.left = pctStr;
        if (refs.elapsedEl) refs.elapsedEl.textContent = elapsedText;
        if (refs.totalEl) refs.totalEl.textContent = totalText;
      });
    }

    async seekToTime(targetSeconds) {
      if (!this.currentTabId) return;
      const duration = this.progressState.duration;
      const clampedTime = duration > 0
        ? Math.max(0, Math.min(duration, Number(targetSeconds) || 0))
        : Math.max(0, Number(targetSeconds) || 0);

      this.actionLockUntil = Date.now() + 700;
      if (duration > 0) {
        this.progressState.currentTime = clampedTime;
        this.progressState.duration = duration;
        this.progressState.lastSyncAt = Date.now();
        this.renderProgressBar();
      }

      const updated = await this.sendMessageWithAutoInject(this.currentTabId, {
        type: 'SEEK_TO',
        time: clampedTime
      });
      if (updated && updated.hasTrack) {
        this.applyState({
          ...updated,
          albumArt: updated.artwork || updated.albumArt || this.currentState.albumArt
        });
      } else if (!updated) {
        const fallback = await this.executeDirectMediaFallback(this.currentTabId, 'SEEK_TO', clampedTime);
        if (fallback && fallback.duration > 0) {
          this.syncProgress(fallback.currentTime, fallback.duration);
        }
      }
    }

    clearDynamicGlow() {
      if (this.containerEl) {
        this.containerEl.style.borderColor = '';
      }
      if (this.domRefs?.playPauseBtn) {
        this.domRefs.playPauseBtn.style.color = '';
        this.domRefs.playPauseBtn.style.backgroundColor = '';
        this.domRefs.playPauseBtn.style.borderColor = '';
      }
      if (this.domRefs?.progressFill) {
        this.domRefs.progressFill.style.backgroundColor = '';
      }
    }

    applyDynamicGlow(r, g, b) {
      if (this.containerEl) {
        this.containerEl.style.borderColor = `rgba(${r}, ${g}, ${b}, 0.35)`;
      }
      if (this.domRefs?.playPauseBtn) {
        this.domRefs.playPauseBtn.style.color = `rgb(${r}, ${g}, ${b})`;
        this.domRefs.playPauseBtn.style.backgroundColor = `rgba(${r}, ${g}, ${b}, 0.16)`;
        this.domRefs.playPauseBtn.style.borderColor = `rgba(${r}, ${g}, ${b}, 0.35)`;
      }
      if (this.domRefs?.progressFill) {
        this.domRefs.progressFill.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
      }
    }

    boostColorVibrancy(r, g, b) {
      // Lift dark/muted averages so the border & play button stay legible on dark themes
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const avg = (r + g + b) / 3;

      if (max < 110) {
        const lift = 145 / Math.max(1, max);
        r = Math.min(255, Math.round(r * lift));
        g = Math.min(255, Math.round(g * lift));
        b = Math.min(255, Math.round(b * lift));
      }

      if (max - min > 12) {
        const boost = 1.28;
        r = Math.max(0, Math.min(255, Math.round(avg + (r - avg) * boost)));
        g = Math.max(0, Math.min(255, Math.round(avg + (g - avg) * boost)));
        b = Math.max(0, Math.min(255, Math.round(avg + (b - avg) * boost)));
      }

      return { r, g, b };
    }

    sampleAlbumArtColor(artUrl) {
      if (!artUrl) {
        this.lastSampledArt = '';
        this.clearDynamicGlow();
        return;
      }

      if (artUrl === this.lastSampledArt) return;
      this.lastSampledArt = artUrl;

      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 10;
          canvas.height = 10;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            this.clearDynamicGlow();
            return;
          }

          ctx.drawImage(probe, 0, 0, 10, 10);
          const data = ctx.getImageData(0, 0, 10, 10).data;

          let sumR = 0;
          let sumG = 0;
          let sumB = 0;
          let count = 0;

          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 128) continue;
            sumR += data[i];
            sumG += data[i + 1];
            sumB += data[i + 2];
            count++;
          }

          if (count === 0) {
            this.clearDynamicGlow();
            return;
          }

          const boosted = this.boostColorVibrancy(
            Math.round(sumR / count),
                                                  Math.round(sumG / count),
                                                  Math.round(sumB / count)
          );
          if (this.currentState.hasTrack && this.currentState.albumArt === artUrl) {
            this.applyDynamicGlow(boosted.r, boosted.g, boosted.b);
          }
        } catch {
          this.clearDynamicGlow();
        }
      };
      probe.onerror = () => {
        this.clearDynamicGlow();
      };
      probe.src = artUrl;
    }

    async focusYtmTab() {
      const tabsApi = (typeof browser !== 'undefined' && browser.tabs) ? browser.tabs :
      (typeof chrome !== 'undefined' && chrome.tabs ? chrome.tabs : null);
      const windowsApi = (typeof browser !== 'undefined' && browser.windows) ? browser.windows :
      (typeof chrome !== 'undefined' && chrome.windows ? chrome.windows : null);

      if (this.currentTabId && tabsApi) {
        try {
          await tabsApi.update(this.currentTabId, { active: true });
          if (this.currentWindowId && windowsApi) {
            await windowsApi.update(this.currentWindowId, { focused: true });
          }
          return;
        } catch {}
      }

      const url = 'https://music.youtube.com';
      if (tabsApi?.create) tabsApi.create({ url });
      else window.open(url, '_blank');
    }

    async dispatchAction(actionType) {
      if (!this.currentTabId) return;

      this.actionLockUntil = Date.now() + 800;

      if (actionType === 'TOGGLE_PLAY') {
        this.applyState({
          ...this.currentState,
          isPlaying: !this.currentState.isPlaying
        });
      }

      const updated = await this.sendMessageWithAutoInject(this.currentTabId, { type: actionType });
      if (updated && updated.hasTrack) {
        this.applyState({
          hasTrack: true,
          isPlaying: Boolean(updated.isPlaying),
                        title: updated.title,
                        artist: updated.artist || 'YouTube Music',
                        albumArt: updated.albumArt || this.currentState.albumArt,
                        currentTime: updated.currentTime || 0,
                        duration: updated.duration || 0
        });
      } else if (!updated) {
        await this.executeDirectMediaFallback(this.currentTabId, actionType);
      }
    }

    createScrubberElements() {
      const progressTrack = document.createElement('div');
      progressTrack.className = 'ytm-progress-track';
      progressTrack.setAttribute('role', 'slider');
      progressTrack.setAttribute('aria-label', 'Seek track position');

      const rail = document.createElement('div');
      rail.className = 'ytm-progress-rail';

      const progressFill = document.createElement('div');
      progressFill.className = 'ytm-progress-fill';

      const progressThumb = document.createElement('div');
      progressThumb.className = 'ytm-progress-thumb';

      rail.appendChild(progressFill);
      rail.appendChild(progressThumb);
      progressTrack.appendChild(rail);

      const getRatioFromEvent = (clientX) => {
        const rect = progressTrack.getBoundingClientRect();
        if (rect.width <= 0) return 0;
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      };

      progressTrack.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this.progressState.duration <= 0) return;
        e.stopPropagation();
        e.preventDefault();
        this.isScrubbing = true;
        this.scrubRatio = getRatioFromEvent(e.clientX);
        progressTrack.classList.add('is-scrubbing');
        progressTrack.setPointerCapture(e.pointerId);
        this.renderProgressBar();
      });

      progressTrack.addEventListener('pointermove', (e) => {
        if (!this.isScrubbing) return;
        e.stopPropagation();
        this.scrubRatio = getRatioFromEvent(e.clientX);
        this.renderProgressBar();
      });

      const finishScrub = (e, commit) => {
        if (!this.isScrubbing) return;
        e.stopPropagation();
        this.isScrubbing = false;
        progressTrack.classList.remove('is-scrubbing');
        if (progressTrack.hasPointerCapture(e.pointerId)) {
          progressTrack.releasePointerCapture(e.pointerId);
        }
        if (commit && this.progressState.duration > 0) {
          const finalRatio = getRatioFromEvent(e.clientX);
          this.seekToTime(this.progressState.duration * finalRatio);
        } else {
          this.renderProgressBar();
        }
      };

      progressTrack.addEventListener('pointerup', (e) => finishScrub(e, true));
      progressTrack.addEventListener('pointercancel', (e) => finishScrub(e, false));

      const elapsedEl = document.createElement('span');
      elapsedEl.className = 'ytm-time-label';
      elapsedEl.textContent = '0:00';

      const totalEl = document.createElement('span');
      totalEl.className = 'ytm-time-label is-total';
      totalEl.textContent = '0:00';

      return { progressTrack, progressFill, progressThumb, elapsedEl, totalEl };
    }

    createTransportButtons() {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'ytm-ctrl-btn btn-prev';
      prevBtn.setAttribute('aria-label', 'Previous track');
      prevBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>`;
      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dispatchAction('PREV_TRACK');
      });

      const playPauseBtn = document.createElement('button');
      playPauseBtn.type = 'button';
      playPauseBtn.className = 'ytm-ctrl-btn btn-play-pause';
      playPauseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dispatchAction('TOGGLE_PLAY');
      });

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'ytm-ctrl-btn btn-next';
      nextBtn.setAttribute('aria-label', 'Next track');
      nextBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>`;
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dispatchAction('NEXT_TRACK');
      });

      return { prevBtn, playPauseBtn, nextBtn };
    }

    updateActivePlayerInPlace() {
      if (!this.contentEl) return;

      if (!this.domRefs) {
        this.contentEl.textContent = '';

        const activeWrap = document.createElement('div');
        activeWrap.className = 'ytm-active-wrap';

        const infoSection = document.createElement('div');
        infoSection.className = 'ytm-mini-info';
        infoSection.setAttribute('role', 'button');
        infoSection.setAttribute('tabindex', '0');
        infoSection.setAttribute('title', 'Switch to music tab');
        infoSection.addEventListener('click', () => this.focusYtmTab());
        infoSection.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.focusYtmTab();
          }
        });

        const coverBox = document.createElement('div');
        coverBox.className = 'ytm-mini-cover-box';

        const fallback = document.createElement('div');
        fallback.className = 'ytm-mini-cover-fallback';
        fallback.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;

        const img = document.createElement('img');
        img.className = 'ytm-mini-cover-img';
        img.alt = 'Album cover';
        img.addEventListener('error', () => {
          img.style.display = 'none';
          fallback.style.display = 'flex';
        });

        coverBox.appendChild(img);
        coverBox.appendChild(fallback);
        infoSection.appendChild(coverBox);

        const textBox = document.createElement('div');
        textBox.className = 'ytm-mini-text';

        const titleEl = document.createElement('div');
        titleEl.className = 'ytm-mini-title';

        const artistEl = document.createElement('div');
        artistEl.className = 'ytm-mini-artist';

        textBox.appendChild(titleEl);
        textBox.appendChild(artistEl);
        infoSection.appendChild(textBox);
        activeWrap.appendChild(infoSection);

        const transport = this.createTransportButtons();
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'ytm-ctrl-btn btn-expand';
        expandBtn.setAttribute('aria-label', 'Open Music Window');
        expandBtn.setAttribute('title', 'Open Music Window');
        expandBtn.textContent = '⤢';
        expandBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openModal();
        });

        const controlsSection = document.createElement('div');
        controlsSection.className = 'ytm-mini-controls';
        controlsSection.appendChild(transport.prevBtn);
        controlsSection.appendChild(transport.playPauseBtn);
        controlsSection.appendChild(transport.nextBtn);
        controlsSection.appendChild(expandBtn);
        activeWrap.appendChild(controlsSection);

        const scrubber = this.createScrubberElements();
        const compactProgressRow = document.createElement('div');
        compactProgressRow.className = 'ytm-compact-progress-row';
        compactProgressRow.appendChild(scrubber.elapsedEl);
        compactProgressRow.appendChild(scrubber.progressTrack);
        compactProgressRow.appendChild(scrubber.totalEl);

        this.contentEl.appendChild(activeWrap);
        this.contentEl.appendChild(compactProgressRow);

        this.domRefs = {
          img,
          fallback,
          titleEl,
          artistEl,
          playPauseBtn: transport.playPauseBtn,
          progressFill: scrubber.progressFill,
          progressThumb: scrubber.progressThumb,
          elapsedEl: scrubber.elapsedEl,
          totalEl: scrubber.totalEl,
          lastArt: ''
        };
      }

      if (this.modalBodyEl && !this.modalRefs) {
        this.modalBodyEl.textContent = '';

        const coverBox = document.createElement('div');
        coverBox.className = 'music-modal-cover';
        coverBox.setAttribute('role', 'button');
        coverBox.setAttribute('tabindex', '0');
        coverBox.setAttribute('title', 'Switch to music tab');
        coverBox.addEventListener('click', () => this.focusYtmTab());

        const fallback = document.createElement('div');
        fallback.className = 'music-modal-cover-fallback';
        fallback.innerHTML = `<svg viewBox="0 0 24 24" width="44" height="44" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;

        const img = document.createElement('img');
        img.alt = 'Album cover';
        img.addEventListener('error', () => {
          img.style.display = 'none';
          fallback.style.display = 'flex';
        });

        coverBox.appendChild(img);
        coverBox.appendChild(fallback);

        const meta = document.createElement('div');
        meta.className = 'music-modal-meta';
        const titleEl = document.createElement('div');
        titleEl.className = 'music-modal-title';
        const artistEl = document.createElement('div');
        artistEl.className = 'music-modal-artist';
        meta.appendChild(titleEl);
        meta.appendChild(artistEl);

        const scrubber = this.createScrubberElements();
        const scrubberWrap = document.createElement('div');
        scrubberWrap.className = 'music-modal-scrubber';
        scrubberWrap.appendChild(scrubber.progressTrack);

        const timeRow = document.createElement('div');
        timeRow.className = 'music-modal-timestamps';
        timeRow.appendChild(scrubber.elapsedEl);
        timeRow.appendChild(scrubber.totalEl);
        scrubberWrap.appendChild(timeRow);

        const transport = this.createTransportButtons();
        const controls = document.createElement('div');
        controls.className = 'music-modal-controls';
        controls.appendChild(transport.prevBtn);
        controls.appendChild(transport.playPauseBtn);
        controls.appendChild(transport.nextBtn);

        this.modalBodyEl.appendChild(coverBox);
        this.modalBodyEl.appendChild(meta);
        this.modalBodyEl.appendChild(scrubberWrap);
        this.modalBodyEl.appendChild(controls);

        this.modalRefs = {
          img,
          fallback,
          titleEl,
          artistEl,
          playPauseBtn: transport.playPauseBtn,
          progressFill: scrubber.progressFill,
          progressThumb: scrubber.progressThumb,
          elapsedEl: scrubber.elapsedEl,
          totalEl: scrubber.totalEl,
          lastArt: ''
        };
      }

      const state = this.currentState;
      const playIconHtml = state.isPlaying
        ? `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`
        : `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;

      [this.domRefs, this.modalRefs].forEach((refs) => {
        if (!refs) return;
        refs.titleEl.textContent = state.title || 'Untitled Track';
        refs.artistEl.textContent = state.artist || 'YouTube Music';

        if (state.albumArt && state.albumArt !== refs.lastArt) {
          refs.lastArt = state.albumArt;
          refs.img.src = state.albumArt;
          refs.img.style.display = 'block';
          refs.fallback.style.display = 'none';
        } else if (!state.albumArt) {
          refs.lastArt = '';
          refs.img.style.display = 'none';
          refs.fallback.style.display = 'flex';
        }

        refs.playPauseBtn.setAttribute('aria-label', state.isPlaying ? 'Pause' : 'Play');
        refs.playPauseBtn.innerHTML = playIconHtml;
      });

      if (state.albumArt) {
        this.sampleAlbumArtColor(state.albumArt);
      } else {
        this.sampleAlbumArtColor('');
      }

      this.renderProgressBar();
    }

    renderIdleState(hasOpenTab) {
      this.domRefs = null;
      this.modalRefs = null;
      this.lastSampledArt = '';
      this.clearDynamicGlow();

      const buildIdle = () => {
        const pill = document.createElement('div');
        pill.className = 'ytm-idle-pill';
        pill.setAttribute('role', 'button');
        pill.setAttribute('tabindex', '0');

        const iconWrap = document.createElement('span');
        iconWrap.className = 'ytm-idle-icon';
        iconWrap.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;

        const textBox = document.createElement('div');
        textBox.className = 'ytm-idle-text';

        const title = document.createElement('div');
        title.className = 'ytm-idle-title';
        title.textContent = hasOpenTab ? 'Media Paused' : 'No Active Media';

        const sub = document.createElement('div');
        sub.className = 'ytm-idle-sub';
        sub.textContent = hasOpenTab ? 'YouTube Music tab is idle' : 'Launch YouTube Music to sync';

        textBox.appendChild(title);
        textBox.appendChild(sub);

        const actionTag = document.createElement('span');
        actionTag.className = 'ytm-idle-action';
        actionTag.textContent = 'Open';

        pill.appendChild(iconWrap);
        pill.appendChild(textBox);
        pill.appendChild(actionTag);
        pill.addEventListener('click', () => this.focusYtmTab());
        pill.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            this.focusYtmTab();
          }
        });
        return pill;
      };

      if (this.contentEl) {
        this.contentEl.textContent = '';
        this.contentEl.appendChild(buildIdle());
      }
      if (this.modalBodyEl) {
        this.modalBodyEl.textContent = '';
        this.modalBodyEl.appendChild(buildIdle());
      }
    }
  }

  /*
   * 11. Theme Color Switcher Controller
    */

  class ThemeController {
    constructor() {
      this.triggerBtn = document.getElementById('themeTrigger');
      this.backdropEl = document.getElementById('customizeBackdrop');
      this.popoverEl = document.getElementById('themePopover');
      this.closeBtn = document.getElementById('customizeCloseBtn');
      this.presetsListEl = document.getElementById('themePresetsList');
      this.customAccentInput = document.getElementById('customAccentInput');
      this.customAccentHex = document.getElementById('customAccentHex');
      this.triggerDot = document.getElementById('themeTriggerDot');
      this.surfaceFrostedBtn = document.getElementById('surfaceFrostedBtn');
      this.surfaceLiquidBtn = document.getElementById('surfaceLiquidBtn');
      this.clockStyleGroup = document.getElementById('clockStyleGroup');
      this.clockFontListEl = document.getElementById('clockFontList');

      this.currentThemeId = THEME_PRESETS[0].id;
      this.customAccent = THEME_PRESETS[0].accent;
      this.currentSurface = 'frosted';
      this.currentClockFontId = CLOCK_FONT_PRESETS[0].id;
      this.currentClockStyle = 'minimal';
      this.saveTimer = null;

      this.init();
    }

    async init() {
      this.renderPresets();
      this.renderClockFonts();
      this.bindEvents();
      await this.loadTheme();
    }

    hexToRgb(hex) {
      const clean = String(hex || '').replace('#', '');
      if (clean.length !== 6) return { r: 225, g: 29, b: 72 };
      const num = parseInt(clean, 16);
      if (Number.isNaN(num)) return { r: 225, g: 29, b: 72 };
      return {
        r: (num >> 16) & 255,
 g: (num >> 8) & 255,
 b: num & 255
      };
    }

    lightenHex(hex, ratio) {
      const { r, g, b } = this.hexToRgb(hex);
      const mix = (channel) => Math.min(255, Math.round(channel + (255 - channel) * ratio));
      const toHex = (val) => val.toString(16).padStart(2, '0');
      return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
    }

    applyTheme(themeId, customAccentHex) {
      const preset = THEME_PRESETS.find((t) => t.id === themeId) || THEME_PRESETS[0];
      this.currentThemeId = preset.id;

      const accent = customAccentHex || preset.accent;
      this.customAccent = accent;

      const isPresetDefaultAccent = accent.toLowerCase() === preset.accent.toLowerCase();
      const accentSoft = isPresetDefaultAccent ? preset.accentSoft : this.lightenHex(accent, 0.28);
      const accentBlush = this.lightenHex(accent, 0.52);

      const accentRgb = this.hexToRgb(accent);
      const accentSoftRgb = this.hexToRgb(accentSoft);
      const textRgb = this.hexToRgb(preset.textPrimary);

      const root = document.documentElement;
      root.style.setProperty('--bg-base', preset.bgBase);
      root.style.setProperty('--bg-glow', preset.bgGlow);
      root.style.setProperty('--bg-elevated', preset.bgElevated);
      root.style.setProperty('--text-primary', preset.textPrimary);
      root.style.setProperty('--text-muted', `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.58)`);
      root.style.setProperty('--text-subtle', `rgba(${textRgb.r}, ${textRgb.g}, ${textRgb.b}, 0.36)`);
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-soft', accentSoft);
      root.style.setProperty('--accent-blush', accentBlush);
      root.style.setProperty('--accent-rgb', `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`);
      root.style.setProperty('--accent-soft-rgb', `${accentSoftRgb.r}, ${accentSoftRgb.g}, ${accentSoftRgb.b}`);
      root.style.setProperty('--surface', 'rgba(255, 255, 255, 0.04)');
      root.style.setProperty('--surface-hover', 'rgba(255, 255, 255, 0.08)');
      root.style.setProperty('--border', 'rgba(255, 255, 255, 0.1)');
      root.style.setProperty('--border-subtle', 'rgba(255, 255, 255, 0.16)');

      if (this.customAccentInput) {
        this.customAccentInput.value = accent;
      }
      if (this.customAccentHex) {
        this.customAccentHex.textContent = accent.toLowerCase();
      }
      if (this.triggerDot) {
        this.triggerDot.style.backgroundColor = accent;
      }

      this.updateActivePresetUI();
    }

    applySurfaceStyle(styleId) {
      const next = styleId === 'liquid' ? 'liquid' : 'frosted';
      this.currentSurface = next;
      document.documentElement.setAttribute('data-surface', next);

      if (this.surfaceFrostedBtn) {
        const active = next === 'frosted';
        this.surfaceFrostedBtn.classList.toggle('active', active);
        this.surfaceFrostedBtn.setAttribute('aria-checked', active ? 'true' : 'false');
      }
      if (this.surfaceLiquidBtn) {
        const active = next === 'liquid';
        this.surfaceLiquidBtn.classList.toggle('active', active);
        this.surfaceLiquidBtn.setAttribute('aria-checked', active ? 'true' : 'false');
      }
    }

    async saveSurfaceStyle() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.SURFACE_STYLE]: this.currentSurface
        });
      } catch (err) {
        console.error('Error saving surface style:', err);
      }
    }

    applyClockStyle(styleId) {
      const allowed = ['minimal', 'stacked', 'split', 'glass'];
      const next = allowed.includes(styleId) ? styleId : 'minimal';
      this.currentClockStyle = next;

      const clockWidget = document.getElementById('clockWidget');
      if (clockWidget) {
        clockWidget.setAttribute('data-clock-style', next);
      }

      if (this.clockStyleGroup) {
        const buttons = this.clockStyleGroup.querySelectorAll('.clock-style-btn');
        buttons.forEach((btn) => {
          const isActive = btn.dataset.clockStyle === next;
          btn.classList.toggle('active', isActive);
          btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
        });
      }

      if (widgetsController && typeof widgetsController.clampWidgetInViewport === 'function') {
        requestAnimationFrame(() => widgetsController.clampWidgetInViewport('clock'));
      }
    }

    async saveClockStyle() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.CLOCK_STYLE]: this.currentClockStyle
        });
      } catch (err) {
        console.error('Error saving clock style:', err);
      }
    }

    applyClockFont(fontId) {
      const normalizedId = LEGACY_CLOCK_FONT_MAP[fontId] || fontId;
      const preset = CLOCK_FONT_PRESETS.find((f) => f.id === normalizedId) || CLOCK_FONT_PRESETS[0];
      this.currentClockFontId = preset.id;

      const root = document.documentElement;
      root.style.setProperty('--clock-font', preset.font);
      root.style.setProperty('--clock-weight', preset.weight);
      root.style.setProperty('--clock-font-style', preset.style || 'normal');
      root.style.setProperty('--clock-tracking', preset.tracking);
      root.style.setProperty('--clock-stroke', preset.stroke || '0');
      root.style.setProperty('--clock-color', preset.color || '#ffffff');

      if (this.clockFontListEl) {
        const buttons = this.clockFontListEl.querySelectorAll('.clock-font-btn');
        buttons.forEach((btn) => {
          const isActive = btn.dataset.fontId === preset.id;
          btn.classList.toggle('active', isActive);
          btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
        });
      }
    }

    async saveClockFont() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.CLOCK_FONT]: this.currentClockFontId
        });
      } catch (err) {
        console.error('Error saving clock font:', err);
      }
    }

    renderClockFonts() {
      if (!this.clockFontListEl) return;
      this.clockFontListEl.textContent = '';

      CLOCK_FONT_PRESETS.forEach((preset) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'clock-font-btn';
        btn.dataset.fontId = preset.id;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');

        const nameSpan = document.createElement('span');
        nameSpan.textContent = preset.name;

        const previewSpan = document.createElement('span');
        previewSpan.className = 'clock-font-preview';
        previewSpan.textContent = '12:45';
        previewSpan.style.fontFamily = preset.font;
        previewSpan.style.fontWeight = preset.weight;
        previewSpan.style.fontStyle = preset.style || 'normal';
        if (preset.stroke && preset.stroke !== '0') {
          previewSpan.style.webkitTextStroke = '1px #ffffff';
          previewSpan.style.color = 'transparent';
        }

        btn.appendChild(nameSpan);
        btn.appendChild(previewSpan);

        btn.addEventListener('click', () => {
          this.applyClockFont(preset.id);
          this.saveClockFont();
        });

        this.clockFontListEl.appendChild(btn);
      });
    }

    async loadTheme() {
      try {
        const stored = await extensionApi.storage.local.get([
          STORAGE_KEYS.THEME_CONFIG,
          STORAGE_KEYS.SURFACE_STYLE,
          STORAGE_KEYS.CLOCK_FONT,
          STORAGE_KEYS.CLOCK_STYLE
        ]);
        const config = stored && stored[STORAGE_KEYS.THEME_CONFIG];
        if (config && typeof config === 'object') {
          this.applyTheme(config.themeId, config.customAccent);
        } else {
          this.applyTheme(THEME_PRESETS[0].id, THEME_PRESETS[0].accent);
        }

        const surface = stored?.[STORAGE_KEYS.SURFACE_STYLE];
        this.applySurfaceStyle(surface === 'liquid' ? 'liquid' : 'frosted');

        const clockFont = stored?.[STORAGE_KEYS.CLOCK_FONT];
        this.applyClockFont(clockFont || CLOCK_FONT_PRESETS[0].id);

        const clockStyle = stored?.[STORAGE_KEYS.CLOCK_STYLE];
        this.applyClockStyle(clockStyle || 'minimal');
      } catch (err) {
        console.warn('Error loading theme:', err);
        this.applyTheme(THEME_PRESETS[0].id, THEME_PRESETS[0].accent);
        this.applySurfaceStyle('frosted');
        this.applyClockFont(CLOCK_FONT_PRESETS[0].id);
        this.applyClockStyle('minimal');
      }
    }

    async saveTheme() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.THEME_CONFIG]: {
            themeId: this.currentThemeId,
            customAccent: this.customAccent
          }
        });
      } catch (err) {
        console.error('Error saving theme:', err);
      }
    }

    renderPresets() {
      if (!this.presetsListEl) return;
      this.presetsListEl.textContent = '';

      THEME_PRESETS.forEach((preset) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-preset-btn';
        btn.dataset.themeId = preset.id;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');

        const swatchPair = document.createElement('span');
        swatchPair.className = 'theme-swatch-pair';

        const bgSwatch = document.createElement('span');
        bgSwatch.className = 'theme-swatch-bg';
        bgSwatch.style.backgroundColor = preset.bgBase;

        const accentSwatch = document.createElement('span');
        accentSwatch.className = 'theme-swatch-accent';
        accentSwatch.style.backgroundColor = preset.accent;

        swatchPair.appendChild(bgSwatch);
        swatchPair.appendChild(accentSwatch);

        const label = document.createElement('span');
        label.className = 'theme-preset-name';
        label.textContent = preset.name;

        const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        checkSvg.setAttribute('viewBox', '0 0 24 24');
        checkSvg.setAttribute('width', '14');
        checkSvg.setAttribute('height', '14');
        checkSvg.setAttribute('fill', 'none');
        checkSvg.setAttribute('stroke', 'currentColor');
        checkSvg.setAttribute('stroke-width', '2.5');
        checkSvg.setAttribute('stroke-linecap', 'round');
        checkSvg.setAttribute('stroke-linejoin', 'round');
        checkSvg.classList.add('theme-preset-check');

        const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        polyline.setAttribute('points', '20 6 9 17 4 12');
        checkSvg.appendChild(polyline);

        btn.appendChild(swatchPair);
        btn.appendChild(label);
        btn.appendChild(checkSvg);

        btn.addEventListener('click', () => {
          this.applyTheme(preset.id, preset.accent);
          this.saveTheme();
        });

        this.presetsListEl.appendChild(btn);
      });
    }

    updateActivePresetUI() {
      if (!this.presetsListEl) return;
      const buttons = this.presetsListEl.querySelectorAll('.theme-preset-btn');
      buttons.forEach((btn) => {
        const isActive = btn.dataset.themeId === this.currentThemeId;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
      });
    }

    togglePopover(forceState) {
      if (!this.popoverEl || !this.triggerBtn) return;
      const isOpen = this.backdropEl
        ? this.backdropEl.classList.contains('open')
        : this.popoverEl.classList.contains('open');
      const shouldOpen = typeof forceState === 'boolean' ? forceState : !isOpen;

      if (shouldOpen) {
        if (watchlistController) watchlistController.closeDrawer();
        if (ytmMiniPlayerController) ytmMiniPlayerController.closeModal();
        if (shortcutsController) shortcutsController.closeModal();
        if (widgetsController) widgetsController.toggleMenu(false);
        if (searchController) searchController.toggleMenu(false);
      }

      if (this.backdropEl) {
        this.backdropEl.classList.toggle('open', shouldOpen);
        this.backdropEl.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
      }
      this.popoverEl.classList.toggle('open', shouldOpen);
      this.popoverEl.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
      this.triggerBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    }

    bindEvents() {
      if (this.triggerBtn) {
        this.triggerBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.togglePopover();
        });
      }

      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', () => this.togglePopover(false));
      }

      if (this.backdropEl) {
        this.backdropEl.addEventListener('click', (e) => {
          if (e.target === this.backdropEl) {
            this.togglePopover(false);
          }
        });
      }

      if (this.surfaceFrostedBtn) {
        this.surfaceFrostedBtn.addEventListener('click', () => {
          this.applySurfaceStyle('frosted');
          this.saveSurfaceStyle();
        });
      }

      if (this.surfaceLiquidBtn) {
        this.surfaceLiquidBtn.addEventListener('click', () => {
          this.applySurfaceStyle('liquid');
          this.saveSurfaceStyle();
        });
      }

      if (this.clockStyleGroup) {
        const styleBtns = this.clockStyleGroup.querySelectorAll('.clock-style-btn');
        styleBtns.forEach((btn) => {
          btn.addEventListener('click', () => {
            this.applyClockStyle(btn.dataset.clockStyle);
            this.saveClockStyle();
          });
        });
      }

      if (this.customAccentInput) {
        this.customAccentInput.addEventListener('input', (e) => {
          this.applyTheme(this.currentThemeId, e.target.value);
          clearTimeout(this.saveTimer);
          this.saveTimer = setTimeout(() => this.saveTheme(), 150);
        });

        this.customAccentInput.addEventListener('change', (e) => {
          this.applyTheme(this.currentThemeId, e.target.value);
          this.saveTheme();
        });
      }

      window.addEventListener('keydown', (e) => {
        const isOpen = this.backdropEl
          ? this.backdropEl.classList.contains('open')
          : (this.popoverEl && this.popoverEl.classList.contains('open'));
        if (e.key === 'Escape' && isOpen) {
          this.togglePopover(false);
        }
      });
    }
  }

  /*
   * 12. List-Wise Movie Watchlist Controller (TMDB v3/v4 Powered)
    */

  class WatchlistController {
    constructor() {
      this.triggerBtn = document.getElementById('watchlistTrigger');
      this.addMovieTriggerBtn = document.getElementById('addMovieTrigger');
      this.triggerCountEl = document.getElementById('watchlistCount');
      this.backdropEl = document.getElementById('watchlistBackdrop');
      this.drawerEl = document.getElementById('add-movie-modal');
      this.widgetEl = document.getElementById('watchlist-widget');
      this.widgetAddBtn = document.getElementById('watchlistWidgetAddBtn');
      this.widgetCloseBtn = document.getElementById('watchlistWidgetCloseBtn');
      this.closeBtn = document.getElementById('watchlistCloseBtn');
      this.tabToWatchBtn = document.getElementById('tabToWatch');
      this.tabWatchedBtn = document.getElementById('tabWatched');
      this.toWatchCountEl = document.getElementById('toWatchTabCount');
      this.watchedCountEl = document.getElementById('watchedTabCount');
      this.addForm = document.getElementById('watchlistAddForm');
      this.searchWrapEl = document.getElementById('watchlistSearchWrap');
      this.titleInput = document.getElementById('movieTitleInput');
      this.searchBtn = document.getElementById('movieSearchBtn');
      this.suggestionsEl = document.getElementById('movieSuggestionsDropdown');
      this.lookupHintEl = document.getElementById('movieLookupHint');
      this.actorInput = document.getElementById('movieActorInput');
      this.posterInput = document.getElementById('moviePosterInput');
      this.listEl = document.getElementById('watchlistList');

      this.movies = [];
      this.tmdbApiKey = '';
      this.activeTab = 'to-watch';
      this.searchDebounceTimer = null;
      this.searchRequestId = 0;

      this.init();
    }

    async init() {
      this.injectApiKeyControls();
      this.bindEvents();
      await this.loadApiKey();
      await this.loadMovies();
      this.render();
    }

    injectApiKeyControls() {
      this.tmdbStatusEl = document.getElementById('tmdbKeyStatus');
      this.tmdbToggleBtn = document.getElementById('tmdbKeyToggleBtn');
      this.tmdbInputRow = document.getElementById('tmdbKeyInputRow');
      this.tmdbKeyInput = document.getElementById('tmdbApiKeyInput');
      const saveBtn = document.getElementById('tmdbKeySaveBtn');

      if (!this.tmdbToggleBtn || !this.tmdbInputRow || !this.tmdbKeyInput || !saveBtn) {
        return;
      }

      this.tmdbToggleBtn.addEventListener('click', () => {
        const isOpen = this.tmdbInputRow.classList.contains('open');
        this.tmdbInputRow.classList.toggle('open', !isOpen);
        if (!isOpen) {
          this.tmdbKeyInput.value = this.tmdbApiKey;
          this.tmdbKeyInput.focus();
        }
      });

      const commitKey = async () => {
        await this.saveApiKey(this.tmdbKeyInput.value.trim());
        this.tmdbInputRow.classList.remove('open');
      };

      saveBtn.addEventListener('click', commitKey);
      this.tmdbKeyInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitKey();
        }
      });
    }

    updateApiKeyUI() {
      if (!this.tmdbStatusEl || !this.tmdbToggleBtn) return;
      if (this.tmdbApiKey) {
        const masked = `••••${this.tmdbApiKey.slice(-4)}`;
        this.tmdbStatusEl.textContent = `TMDB API: Connected (${masked})`;
        this.tmdbStatusEl.style.color = 'var(--text-primary)';
        this.tmdbToggleBtn.textContent = 'Change Key';
      } else {
        this.tmdbStatusEl.textContent = 'TMDB API: Key required for search';
        this.tmdbStatusEl.style.color = 'var(--text-muted)';
        this.tmdbToggleBtn.textContent = 'Set API Key';
      }
    }

    async loadApiKey() {
      try {
        const stored = await extensionApi.storage.local.get(STORAGE_KEYS.TMDB_API_KEY);
        this.tmdbApiKey = typeof stored?.[STORAGE_KEYS.TMDB_API_KEY] === 'string'
        ? stored[STORAGE_KEYS.TMDB_API_KEY].trim()
        : '';
      } catch {
        this.tmdbApiKey = '';
      }
      this.updateApiKeyUI();
    }

    async saveApiKey(rawKey) {
      this.tmdbApiKey = (rawKey || '').trim();
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.TMDB_API_KEY]: this.tmdbApiKey
        });
        this.updateApiKeyUI();
        this.clearLookupHint();
        showToast(this.tmdbApiKey ? 'TMDB API key saved' : 'TMDB API key cleared');
      } catch (err) {
        console.error('Error saving TMDB API key:', err);
        showToast('Could not save TMDB API key');
      }
    }

    buildTmdbRequest(path, params = {}) {
      const url = new URL(`https://api.themoviedb.org/3${path}`);
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      });

      const headers = { Accept: 'application/json' };
      const token = this.tmdbApiKey.trim();

      if (token.startsWith('eyJ') || token.length > 40) {
        headers.Authorization = `Bearer ${token}`;
      } else {
        url.searchParams.set('api_key', token);
      }

      return { url: url.toString(), headers };
    }

    async loadMovies() {
      try {
        const stored = await extensionApi.storage.local.get(STORAGE_KEYS.MOVIE_WATCHLIST);
        if (stored && Array.isArray(stored[STORAGE_KEYS.MOVIE_WATCHLIST])) {
          this.movies = stored[STORAGE_KEYS.MOVIE_WATCHLIST];
        } else {
          this.movies = DEFAULT_WATCHLIST_MOVIES.map((m) => ({ ...m }));
          await this.saveMovies();
        }
      } catch (err) {
        console.warn('Error loading watchlist:', err);
        this.movies = DEFAULT_WATCHLIST_MOVIES.map((m) => ({ ...m }));
      }
    }

    async saveMovies() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.MOVIE_WATCHLIST]: this.movies
        });
      } catch (err) {
        console.error('Error saving watchlist:', err);
      }
    }

    openDrawer() {
      if (!this.drawerEl || !this.backdropEl) return;
      if (themeController) themeController.togglePopover(false);
      if (ytmMiniPlayerController) ytmMiniPlayerController.closeModal();
      if (shortcutsController) shortcutsController.closeModal();
      if (widgetsController) widgetsController.toggleMenu(false);
      if (searchController) searchController.toggleMenu(false);

      this.drawerEl.classList.add('open');
      this.backdropEl.classList.add('open');
      this.drawerEl.setAttribute('aria-hidden', 'false');
      this.backdropEl.setAttribute('aria-hidden', 'false');
      if (this.addMovieTriggerBtn) this.addMovieTriggerBtn.setAttribute('aria-expanded', 'true');

      setTimeout(() => {
        if (!this.tmdbApiKey && this.tmdbInputRow && this.tmdbKeyInput) {
          this.tmdbInputRow.classList.add('open');
          this.tmdbKeyInput.focus();
        } else if (this.titleInput) {
          this.titleInput.focus();
        }
      }, 60);
    }

    closeDrawer() {
      if (!this.drawerEl || !this.backdropEl) return;
      this.drawerEl.classList.remove('open');
      this.backdropEl.classList.remove('open');
      this.drawerEl.setAttribute('aria-hidden', 'true');
      this.backdropEl.setAttribute('aria-hidden', 'true');
      if (this.addMovieTriggerBtn) this.addMovieTriggerBtn.setAttribute('aria-expanded', 'false');
      this.hideSuggestions();
    }

    setTab(tab) {
      this.activeTab = tab === 'watched' ? 'watched' : 'to-watch';

      if (this.tabToWatchBtn) {
        const active = this.activeTab === 'to-watch';
        this.tabToWatchBtn.classList.toggle('active', active);
        this.tabToWatchBtn.setAttribute('aria-selected', active ? 'true' : 'false');
      }

      if (this.tabWatchedBtn) {
        const active = this.activeTab === 'watched';
        this.tabWatchedBtn.classList.toggle('active', active);
        this.tabWatchedBtn.setAttribute('aria-selected', active ? 'true' : 'false');
      }

      this.render();
    }

    updateCounts() {
      const toWatchCount = this.movies.filter((m) => !m.watched).length;
      const watchedCount = this.movies.filter((m) => m.watched).length;

      if (this.triggerCountEl) this.triggerCountEl.textContent = String(toWatchCount);
      if (this.toWatchCountEl) this.toWatchCountEl.textContent = String(toWatchCount);
      if (this.watchedCountEl) this.watchedCountEl.textContent = String(watchedCount);
    }

    createFilmReelSvg() {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '18');
      svg.setAttribute('height', '18');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', '2');
      rect.setAttribute('y', '4');
      rect.setAttribute('width', '20');
      rect.setAttribute('height', '16');
      rect.setAttribute('rx', '2');
      svg.appendChild(rect);

      const lines = [
        ['7', '4', '7', '20'],
 ['17', '4', '17', '20'],
 ['2', '12', '22', '12'],
 ['2', '8', '7', '8'],
 ['2', '16', '7', '16'],
 ['17', '8', '22', '8'],
 ['17', '16', '22', '16']
      ];
      lines.forEach(([x1, y1, x2, y2]) => {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        svg.appendChild(line);
      });

      return svg;
    }

    createMovieRow(movie) {
      const card = document.createElement('article');
      card.className = `watchlist-card${movie.watched ? ' is-watched' : ''}`;
      card.setAttribute('role', 'listitem');

      const rawTitle = String(movie.title || 'Untitled').trim();
      const yearMatch = rawTitle.match(/^(.*?)\s*\((\d{4})\)$/);
      const displayTitle = yearMatch ? yearMatch[1].trim() : rawTitle;
      const displayYear = yearMatch ? yearMatch[2] : (movie.year ? String(movie.year) : '');

      const posterBox = document.createElement('div');
      posterBox.className = 'watchlist-card-poster';

      const fallback = document.createElement('div');
      fallback.className = 'watchlist-poster-fallback';
      fallback.appendChild(this.createFilmReelSvg());

      const fallbackTitle = document.createElement('span');
      fallbackTitle.className = 'watchlist-fallback-title';
      fallbackTitle.textContent = displayTitle;
      fallback.appendChild(fallbackTitle);

      const safePosterUrl = (movie.posterUrl || '').trim();
      if (safePosterUrl && /^https?:\/\//i.test(safePosterUrl)) {
        const img = document.createElement('img');
        img.className = 'watchlist-poster-img';
        img.alt = `${displayTitle} poster`;
        img.loading = 'lazy';
        img.src = safePosterUrl;
        fallback.style.display = 'none';

        img.addEventListener('error', () => {
          img.style.display = 'none';
          fallback.style.display = 'flex';
        });

        posterBox.appendChild(img);
        posterBox.appendChild(fallback);
      } else {
        posterBox.appendChild(fallback);
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'watchlist-delete-btn';
      deleteBtn.textContent = '×';
      deleteBtn.title = 'Remove movie';
      deleteBtn.setAttribute('aria-label', `Remove "${rawTitle}"`);
      deleteBtn.addEventListener('click', async () => {
        this.movies = this.movies.filter((m) => m.id !== movie.id);
        await this.saveMovies();
        this.render();
        showToast(`Removed "${displayTitle}"`);
      });

      const body = document.createElement('div');
      body.className = 'watchlist-card-body';

      const titleRow = document.createElement('div');
      titleRow.className = 'watchlist-card-title-row';

      const titleEl = document.createElement('div');
      titleEl.className = 'watchlist-movie-title';
      titleEl.textContent = displayTitle;
      titleRow.appendChild(titleEl);

      if (displayYear) {
        const yearBadge = document.createElement('span');
        yearBadge.className = 'watchlist-year-badge';
        yearBadge.textContent = displayYear;
        titleRow.appendChild(yearBadge);
      }

      const actorEl = document.createElement('div');
      actorEl.className = 'watchlist-movie-actor';
      actorEl.textContent = movie.actor || 'Cast not specified';

      const watchBtn = document.createElement('button');
      watchBtn.type = 'button';
      watchBtn.className = 'watchlist-watch-btn';
      watchBtn.textContent = movie.watched ? 'Move to To Watch' : 'Mark as Watched';
      watchBtn.addEventListener('click', () => {
        card.classList.add('is-transitioning');
        setTimeout(async () => {
          movie.watched = !movie.watched;
          await this.saveMovies();
          this.render();
          showToast(movie.watched ? `Moved "${displayTitle}" to Watched` : `Moved "${displayTitle}" to To Watch`);
        }, 180);
      });

      body.appendChild(titleRow);
      body.appendChild(actorEl);
      body.appendChild(watchBtn);

      card.appendChild(posterBox);
      card.appendChild(deleteBtn);
      card.appendChild(body);

      return card;
    }

    render() {
      this.updateCounts();
      if (!this.listEl) return;

      this.listEl.textContent = '';

      const filtered = this.movies.filter((m) =>
      this.activeTab === 'watched' ? Boolean(m.watched) : !m.watched
      );

      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'watchlist-empty';
        empty.textContent = this.activeTab === 'watched'
        ? 'No watched movies yet.'
        : 'Your To Watch list is empty.';
        this.listEl.appendChild(empty);
        return;
      }

      filtered.forEach((movie) => {
        this.listEl.appendChild(this.createMovieRow(movie));
      });
    }

    async handleAddMovie() {
      const title = this.titleInput ? this.titleInput.value.trim() : '';
      if (!title) return;

      const actor = this.actorInput ? this.actorInput.value.trim() : '';
      const rawPosterUrl = this.posterInput ? this.posterInput.value.trim() : '';
      const posterUrl = /^https?:\/\//i.test(rawPosterUrl) ? rawPosterUrl : '';

      const newMovie = {
        id: `movie-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
 title,
 actor,
 posterUrl,
 watched: false
      };

      this.movies.unshift(newMovie);
      await this.saveMovies();

      if (this.addForm) this.addForm.reset();
      this.hideSuggestions();
      this.clearLookupHint();
      if (this.activeTab !== 'to-watch') {
        this.setTab('to-watch');
      } else {
        this.render();
      }

      showToast(`Added "${title}" to Watchlist`);
      this.closeDrawer();
    }

    setLookupHint(message) {
      if (this.lookupHintEl) {
        this.lookupHintEl.textContent = message || '';
      }
    }

    clearLookupHint() {
      this.setLookupHint('');
    }

    hideSuggestions() {
      if (!this.suggestionsEl) return;
      this.suggestionsEl.classList.remove('open');
      this.suggestionsEl.setAttribute('aria-hidden', 'true');
      this.suggestionsEl.textContent = '';
    }

    showSuggestionsStatus(message) {
      if (!this.suggestionsEl) return;
      this.suggestionsEl.textContent = '';
      const statusEl = document.createElement('div');
      statusEl.className = 'movie-suggestion-status';
      statusEl.textContent = message;
      this.suggestionsEl.appendChild(statusEl);
      this.suggestionsEl.classList.add('open');
      this.suggestionsEl.setAttribute('aria-hidden', 'false');
    }

    async fetchMovieSuggestions(rawQuery) {
      const query = (rawQuery || '').trim();
      if (!query) {
        this.hideSuggestions();
        this.clearLookupHint();
        return;
      }

      if (!this.tmdbApiKey) {
        this.hideSuggestions();
        this.setLookupHint('Click "Set API Key" above to enable TMDB search, or enter details manually.');
        return;
      }

      const requestId = ++this.searchRequestId;
      this.clearLookupHint();
      this.showSuggestionsStatus('Searching TMDB...');

      try {
        const req = this.buildTmdbRequest('/search/movie', {
          query,
          include_adult: 'false',
          language: 'en-US',
          page: 1
        });
        const response = await fetch(req.url, { headers: req.headers });
        if (response.status === 401) {
          if (requestId !== this.searchRequestId) return;
          this.hideSuggestions();
          this.setLookupHint('Invalid TMDB API key — click "Change Key" above to update it.');
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();

        if (requestId !== this.searchRequestId) return;

        const results = Array.isArray(payload.results) ? payload.results.slice(0, 6) : [];
        this.renderSuggestions(results);
      } catch {
        if (requestId !== this.searchRequestId) return;
        this.hideSuggestions();
        this.setLookupHint('Offline or TMDB unavailable — enter details manually.');
      }
    }

    async fetchMovieCast(movieId) {
      if (!movieId || !this.tmdbApiKey) return '';
      try {
        const req = this.buildTmdbRequest(`/movie/${encodeURIComponent(movieId)}`, {
          append_to_response: 'credits',
          language: 'en-US'
        });
        const response = await fetch(req.url, { headers: req.headers });
        if (!response.ok) return '';
        const data = await response.json();
        const cast = Array.isArray(data?.credits?.cast) ? data.credits.cast : [];
        return cast
        .slice(0, 3)
        .map((person) => person.name)
        .filter(Boolean)
        .join(', ');
      } catch {
        return '';
      }
    }

    renderSuggestions(results) {
      if (!this.suggestionsEl) return;
      this.suggestionsEl.textContent = '';

      if (!results || results.length === 0) {
        this.hideSuggestions();
        this.setLookupHint('No matching TMDB movies found — enter details manually.');
        return;
      }

      results.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'movie-suggestion-item';
        btn.setAttribute('role', 'option');

        const posterPath = typeof item.poster_path === 'string' ? item.poster_path : '';
        if (posterPath.startsWith('/')) {
          const img = document.createElement('img');
          img.className = 'movie-suggestion-poster';
          img.src = `https://image.tmdb.org/t/p/w185${posterPath}`;
          img.alt = '';
          img.loading = 'lazy';
          btn.appendChild(img);
        }

        const info = document.createElement('div');
        info.className = 'movie-suggestion-info';

        const year = item.release_date ? String(item.release_date).slice(0, 4) : '';
        const titleText = item.title || item.original_title || 'Untitled';
        const titleEl = document.createElement('div');
        titleEl.className = 'movie-suggestion-title';
        titleEl.textContent = year ? `${titleText} (${year})` : titleText;

        const rating = typeof item.vote_average === 'number' && item.vote_average > 0
        ? `★ ${item.vote_average.toFixed(1)}`
        : 'TMDB';
        const overviewSnippet = item.overview ? ` • ${item.overview.slice(0, 48)}…` : '';
        const metaEl = document.createElement('div');
        metaEl.className = 'movie-suggestion-meta';
        metaEl.textContent = `${rating}${overviewSnippet}`;

        info.appendChild(titleEl);
        info.appendChild(metaEl);
        btn.appendChild(info);

        btn.addEventListener('click', async () => {
          const fullTitle = year ? `${titleText} (${year})` : titleText;
          if (this.titleInput) {
            this.titleInput.value = fullTitle;
          }
          if (this.posterInput) {
            this.posterInput.value = posterPath.startsWith('/')
            ? `https://image.tmdb.org/t/p/w500${posterPath}`
            : '';
          }
          this.hideSuggestions();

          if (this.actorInput) {
            this.actorInput.value = 'Loading cast...';
            const topCast = await this.fetchMovieCast(item.id);
            this.actorInput.value = topCast;
            this.actorInput.focus();
          }
        });

        this.suggestionsEl.appendChild(btn);
      });

      this.suggestionsEl.classList.add('open');
      this.suggestionsEl.setAttribute('aria-hidden', 'false');
    }

    bindEvents() {
      if (this.triggerBtn) {
        this.triggerBtn.addEventListener('click', () => {
          if (widgetsController) {
            widgetsController.toggleWidgetVisibility('watchlist');
          }
        });
      }
      if (this.addMovieTriggerBtn) {
        this.addMovieTriggerBtn.addEventListener('click', () => this.openDrawer());
      }
      if (this.widgetAddBtn) {
        this.widgetAddBtn.addEventListener('click', () => this.openDrawer());
      }
      if (this.widgetCloseBtn) {
        this.widgetCloseBtn.addEventListener('click', () => {
          if (widgetsController) {
            widgetsController.setWidgetVisible('watchlist', false);
          }
        });
      }
      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', () => this.closeDrawer());
      }
      if (this.backdropEl) {
        this.backdropEl.addEventListener('click', (e) => {
          if (e.target === this.backdropEl) {
            this.closeDrawer();
          }
        });
      }
      if (this.tabToWatchBtn) {
        this.tabToWatchBtn.addEventListener('click', () => this.setTab('to-watch'));
      }
      if (this.tabWatchedBtn) {
        this.tabWatchedBtn.addEventListener('click', () => this.setTab('watched'));
      }
      if (this.titleInput) {
        this.titleInput.addEventListener('input', () => {
          clearTimeout(this.searchDebounceTimer);
          this.clearLookupHint();
          const q = this.titleInput.value.trim();
          if (q.length < 2) {
            this.hideSuggestions();
            return;
          }
          this.searchDebounceTimer = setTimeout(() => {
            this.fetchMovieSuggestions(q);
          }, 350);
        });
      }
      if (this.actorInput) {
        this.actorInput.addEventListener('focus', () => this.hideSuggestions());
      }
      if (this.posterInput) {
        this.posterInput.addEventListener('focus', () => this.hideSuggestions());
      }
      if (this.searchBtn) {
        this.searchBtn.addEventListener('click', () => {
          clearTimeout(this.searchDebounceTimer);
          const q = this.titleInput ? this.titleInput.value.trim() : '';
          if (q) {
            this.fetchMovieSuggestions(q);
          } else if (this.titleInput) {
            this.titleInput.focus();
          }
        });
      }
      if (this.addForm) {
        this.addForm.addEventListener('submit', (e) => {
          e.preventDefault();
          this.handleAddMovie();
        });
      }

      document.addEventListener('click', (e) => {
        if (this.searchWrapEl && !this.searchWrapEl.contains(e.target)) {
          this.hideSuggestions();
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this.suggestionsEl && this.suggestionsEl.classList.contains('open')) {
            this.hideSuggestions();
            return;
          }
          if (this.drawerEl && this.drawerEl.classList.contains('open')) {
            this.closeDrawer();
          }
        }
      });
    }
  }

  /*
   * 13. Custom Wallpaper Layer Controller
    */

  class WallpaperController {
    constructor() {
      this.fileInput = document.getElementById('wallpaperFileInput');
      this.clearBtn = document.getElementById('wallpaperClearBtn');
      this.dimInput = document.getElementById('wallpaperDimInput');
      this.dimValueEl = document.getElementById('wallpaperDimValue');
      this.blurInput = document.getElementById('wallpaperBlurInput');
      this.blurValueEl = document.getElementById('wallpaperBlurValue');

      this.config = {
        dataUrl: '',
 dim: 55,
 blur: 2
      };
      this.saveTimer = null;

      this.init();
    }

    async init() {
      this.bindEvents();
      await this.loadWallpaper();
    }

    applyWallpaper() {
      const root = document.documentElement;
      const hasImage = Boolean(this.config.dataUrl);

      root.style.setProperty(
        '--wallpaper-image',
        hasImage ? `url("${this.config.dataUrl}")` : 'none'
      );
      root.style.setProperty('--wallpaper-dim', String((this.config.dim ?? 55) / 100));
      root.style.setProperty('--wallpaper-blur', `${this.config.blur ?? 2}px`);
      document.body.classList.toggle('has-wallpaper', hasImage);

      if (this.dimInput) this.dimInput.value = String(this.config.dim ?? 55);
      if (this.dimValueEl) this.dimValueEl.textContent = `${this.config.dim ?? 55}%`;
      if (this.blurInput) this.blurInput.value = String(this.config.blur ?? 2);
      if (this.blurValueEl) this.blurValueEl.textContent = `${this.config.blur ?? 2}px`;
    }

    async loadWallpaper() {
      try {
        const stored = await extensionApi.storage.local.get(STORAGE_KEYS.WALLPAPER_CONFIG);
        const saved = stored && stored[STORAGE_KEYS.WALLPAPER_CONFIG];
        if (saved && typeof saved === 'object') {
          this.config = {
            dataUrl: typeof saved.dataUrl === 'string' ? saved.dataUrl : '',
 dim: Number.isFinite(Number(saved.dim)) ? Number(saved.dim) : 55,
 blur: Number.isFinite(Number(saved.blur)) ? Number(saved.blur) : 2
          };
        } else {
          this.config = { dataUrl: '', dim: 55, blur: 2 };
        }
      } catch (err) {
        console.warn('Error loading wallpaper:', err);
      }
      this.applyWallpaper();
    }

    async saveWallpaper() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.WALLPAPER_CONFIG]: this.config
        });
      } catch (err) {
        console.error('Error saving wallpaper:', err);
      }
    }

    compressImageToDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read image.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file.'));
          img.onload = () => {
            const maxWidth = 1920;
            const scale = img.width > maxWidth ? maxWidth / img.width : 1;
            const targetW = Math.max(1, Math.round(img.width * scale));
            const targetH = Math.max(1, Math.round(img.height * scale));

            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas unavailable.'));
              return;
            }

            ctx.drawImage(img, 0, 0, targetW, targetH);
            try {
              resolve(canvas.toDataURL('image/jpeg', 0.82));
            } catch (err) {
              reject(err);
            }
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    bindEvents() {
      if (this.fileInput) {
        this.fileInput.addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          if (!file.type.startsWith('image/')) {
            showToast('Please select a valid image file');
            return;
          }

          try {
            const dataUrl = await this.compressImageToDataUrl(file);
            this.config.dataUrl = dataUrl;
            this.applyWallpaper();
            await this.saveWallpaper();
            showToast('Custom wallpaper applied');
          } catch {
            showToast('Could not load wallpaper image');
          } finally {
            this.fileInput.value = '';
          }
        });
      }

      if (this.clearBtn) {
        this.clearBtn.addEventListener('click', async () => {
          this.config.dataUrl = '';
          this.applyWallpaper();
          await this.saveWallpaper();
          showToast('Wallpaper cleared');
        });
      }

      if (this.dimInput) {
        this.dimInput.addEventListener('input', (e) => {
          this.config.dim = Number(e.target.value);
          this.applyWallpaper();
          clearTimeout(this.saveTimer);
          this.saveTimer = setTimeout(() => this.saveWallpaper(), 150);
        });
      }

      if (this.blurInput) {
        this.blurInput.addEventListener('input', (e) => {
          this.config.blur = Number(e.target.value);
          this.applyWallpaper();
          clearTimeout(this.saveTimer);
          this.saveTimer = setTimeout(() => this.saveWallpaper(), 150);
        });
      }
    }
  }

  /*
   * 14. One-Click JSON Backup & Restore Controller
    */

  class BackupController {
    constructor() {
      this.exportBtn = document.getElementById('backupExportBtn');
      this.importBtn = document.getElementById('backupImportBtn');
      this.importInput = document.getElementById('backupImportInput');

      this.bindEvents();
    }

    bindEvents() {
      if (this.exportBtn) {
        this.exportBtn.addEventListener('click', () => this.exportBackup());
      }
      if (this.importBtn && this.importInput) {
        this.importBtn.addEventListener('click', () => this.importInput.click());
        this.importInput.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (file) {
            this.importBackup(file);
          }
          this.importInput.value = '';
        });
      }
    }

    async exportBackup() {
      try {
        const allKeys = Object.values(STORAGE_KEYS);
        const stored = await extensionApi.storage.local.get(allKeys);

        const payload = {
          version: '2.2.0',
          exportedAt: new Date().toISOString(),
          data: stored || {}
        };

        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const dateStamp = new Date().toISOString().slice(0, 10);

        const a = document.createElement('a');
        a.href = url;
        a.download = `velvet-newtab-backup-${dateStamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showToast('Backup exported');
      } catch (err) {
        console.error('Export failed:', err);
        showToast('Failed to export backup');
      }
    }

    async importBackup(file) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);

        if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
          showToast('Invalid backup file format');
          return;
        }

        const allowedKeys = new Set(Object.values(STORAGE_KEYS));
        const toRestore = {};
        for (const [key, val] of Object.entries(parsed.data)) {
          if (allowedKeys.has(key)) {
            toRestore[key] = val;
          }
        }

        if (Object.keys(toRestore).length === 0) {
          showToast('No valid extension data found');
          return;
        }

        await extensionApi.storage.local.set(toRestore);

        if (themeController) await themeController.loadTheme();
        if (wallpaperController) await wallpaperController.loadWallpaper();
        if (searchController) await searchController.loadSelectedEngine();
        if (shortcutsController) {
          await shortcutsController.loadStoredData();
          await shortcutsController.renderGrid();
        }
        if (playlistsController) {
          await playlistsController.loadPlaylists();
          playlistsController.render();
        }
        if (watchlistController) {
          await watchlistController.loadApiKey();
          await watchlistController.loadMovies();
          watchlistController.render();
        }
        if (widgetsController) {
          await widgetsController.loadLayout();
        }

        showToast('Backup restored successfully');
      } catch (err) {
        console.error('Import failed:', err);
        showToast('Failed to parse backup JSON');
      }
    }
  }

  /*
   * 15. Free-Placement Widget Canvas, Drag/Resize & Layout Persistence Controller
   */

  const WIDGET_SPECS = {
    clock: {
      id: 'clock',
      elId: 'clockWidget',
      minWidth: 180,
      minHeight: 76,
      defaultVisible: true,
      horizontalOnly: false
    },
    search: {
      id: 'search',
      elId: 'searchWidget',
      minWidth: 280,
      minHeight: 46,
      defaultVisible: true,
      horizontalOnly: true
    },
    musicPlayer: {
      id: 'musicPlayer',
      elId: 'ytmMiniPlayer',
      minWidth: 260,
      minHeight: 96,
      defaultVisible: true,
      horizontalOnly: false
    },
    shortcuts: {
      id: 'shortcuts',
      elId: 'shortcutsWidget',
      minWidth: 240,
      minHeight: 160,
      defaultVisible: false,
      horizontalOnly: false
    },
    watchlist: {
      id: 'watchlist',
      elId: 'watchlist-widget',
      minWidth: 260,
      minHeight: 280,
      defaultVisible: false,
      horizontalOnly: false
    }
  };

  class WidgetsController {
    constructor() {
      this.menuWrap = document.getElementById('widgetsMenuWrap');
      this.toggleBtn = document.getElementById('widgetsToggleBtn');
      this.popoverEl = document.getElementById('widgetsPopover');
      this.clockCheckbox = document.getElementById('widgetToggleClock');
      this.searchCheckbox = document.getElementById('widgetToggleSearch');
      this.musicCheckbox = document.getElementById('widgetToggleMusic');
      this.shortcutsCheckbox = document.getElementById('widgetToggleShortcuts');
      this.watchlistCheckbox = document.getElementById('widgetToggleWatchlist');
      this.watchlistTriggerBtn = document.getElementById('watchlistTrigger');
      this.lockCheckbox = document.getElementById('widgetLockToggle');
      this.resetBtn = document.getElementById('resetLayoutBtn');

      this.gridSnapSize = 16;
      this.interaction = null;
      this.suppressNextClick = false;
      this.topZIndex = 16;

      this.layout = this.createDefaultLayout();
      this.init();
    }

    createDefaultLayout() {
      return {
        locked: false,
        clock: { x: null, y: null, width: null, height: null, visible: true, expanded: false },
        search: { x: null, y: null, width: null, height: null, visible: true, expanded: false },
        musicPlayer: { x: null, y: null, width: null, height: null, visible: true, expanded: false },
        shortcuts: { x: null, y: null, width: null, height: null, visible: false, expanded: false },
        watchlist: { x: null, y: null, width: null, height: null, visible: false, expanded: false }
      };
    }

    getDefaultRect(id) {
      const vw = window.innerWidth;
      const isNarrow = vw < 960;

      if (id === 'clock') {
        return { x: 24, y: 16, width: null, height: null };
      }

      if (id === 'search') {
        const w = isNarrow
          ? Math.max(280, Math.min(540, vw - 32))
          : Math.min(580, Math.max(420, Math.round(vw * 0.4)));
        return {
          x: Math.max(8, Math.round((vw - w) / 2)),
          y: isNarrow ? 112 : 24,
          width: w,
          height: null
        };
      }

      if (id === 'musicPlayer') {
        const w = Math.min(380, Math.max(260, vw - 48));
        return {
          x: 24,
          y: isNarrow ? 204 : 168,
          width: w,
          height: 108
        };
      }

      if (id === 'shortcuts') {
        const w = Math.min(420, Math.max(240, vw - 48));
        return {
          x: isNarrow ? 24 : Math.min(vw - w - 24, 428),
          y: isNarrow ? 336 : 168,
          width: w,
          height: 280
        };
      }

      if (id === 'watchlist') {
        const w = Math.min(540, Math.max(280, vw - 48));
        const h = Math.min(480, Math.max(300, Math.round(window.innerHeight * 0.62)));
        return {
          x: isNarrow ? 24 : Math.max(24, vw - w - 24),
          y: isNarrow ? 120 : 88,
          width: w,
          height: h
        };
      }

      return { x: 24, y: 120, width: 320, height: null };
    }

    async init() {
      this.bindEvents();
      await this.loadLayout();
    }

    sanitizeWidgetEntry(raw, id) {
      const spec = WIDGET_SPECS[id];
      const entry = {
        x: null,
        y: null,
        width: null,
        height: null,
        visible: spec.defaultVisible,
        expanded: false
      };

      if (!raw || typeof raw !== 'object') return entry;

      if (typeof raw.x === 'number' && Number.isFinite(raw.x)) entry.x = raw.x;
      if (typeof raw.y === 'number' && Number.isFinite(raw.y)) entry.y = raw.y;
      if (typeof raw.width === 'number' && Number.isFinite(raw.width)) {
        entry.width = Math.max(spec.minWidth, raw.width);
      }
      if (typeof raw.height === 'number' && Number.isFinite(raw.height) && !spec.horizontalOnly) {
        entry.height = Math.max(spec.minHeight, raw.height);
      }
      if (typeof raw.visible === 'boolean') entry.visible = raw.visible;
      if (typeof raw.expanded === 'boolean') entry.expanded = raw.expanded;

      return entry;
    }

    async loadLayout() {
      try {
        const stored = await extensionApi.storage.local.get([
          STORAGE_KEYS.WIDGET_LAYOUT,
          STORAGE_KEYS.WIDGET_VISIBILITY
        ]);

        const saved = stored?.[STORAGE_KEYS.WIDGET_LAYOUT];
        const legacyVis = stored?.[STORAGE_KEYS.WIDGET_VISIBILITY];
        const nextLayout = this.createDefaultLayout();

        if (saved && typeof saved === 'object') {
          nextLayout.locked = Boolean(saved.locked);
          Object.keys(WIDGET_SPECS).forEach((id) => {
            nextLayout[id] = this.sanitizeWidgetEntry(saved[id], id);
          });
        } else if (legacyVis && typeof legacyVis === 'object') {
          if (typeof legacyVis.musicPlayer === 'boolean') {
            nextLayout.musicPlayer.visible = legacyVis.musicPlayer;
          }
          if (typeof legacyVis.shortcuts === 'boolean') {
            nextLayout.shortcuts.visible = legacyVis.shortcuts;
          }
        }

        this.layout = nextLayout;
      } catch (err) {
        console.warn('Error loading widget layout:', err);
        this.layout = this.createDefaultLayout();
      }

      this.applyLayout();
    }

    async saveLayout() {
      try {
        await extensionApi.storage.local.set({
          [STORAGE_KEYS.WIDGET_LAYOUT]: this.layout
        });
      } catch (err) {
        console.error('Error saving widget layout:', err);
      }
    }

    applyLayout() {
      document.body.classList.toggle('layout-locked', Boolean(this.layout.locked));

      Object.keys(WIDGET_SPECS).forEach((id) => {
        const spec = WIDGET_SPECS[id];
        const el = document.getElementById(spec.elId);
        const state = this.layout[id];
        if (!el || !state) return;

        el.classList.toggle('is-hidden', !state.visible);
        el.setAttribute('aria-hidden', state.visible ? 'false' : 'true');

        const fallback = this.getDefaultRect(id);
        const width = state.width !== null ? state.width : fallback.width;
        const height = !spec.horizontalOnly
          ? (state.height !== null ? state.height : fallback.height)
          : null;

        el.style.width = width !== null ? `${Math.round(width)}px` : '';
        el.style.height = height !== null ? `${Math.round(height)}px` : '';

        const rawX = state.x !== null ? state.x : fallback.x;
        const rawY = state.y !== null ? state.y : fallback.y;

        el.style.left = `${Math.round(rawX)}px`;
        el.style.top = `${Math.round(rawY)}px`;

        if (state.visible) {
          this.clampWidgetInViewport(id);
        }
      });

      if (this.clockCheckbox) this.clockCheckbox.checked = Boolean(this.layout.clock.visible);
      if (this.searchCheckbox) this.searchCheckbox.checked = Boolean(this.layout.search.visible);
      if (this.musicCheckbox) this.musicCheckbox.checked = Boolean(this.layout.musicPlayer.visible);
      if (this.shortcutsCheckbox) this.shortcutsCheckbox.checked = Boolean(this.layout.shortcuts.visible);
      if (this.watchlistCheckbox) this.watchlistCheckbox.checked = Boolean(this.layout.watchlist.visible);
      if (this.watchlistTriggerBtn) {
        const isWatchlistVisible = Boolean(this.layout.watchlist.visible);
        this.watchlistTriggerBtn.setAttribute('aria-expanded', isWatchlistVisible ? 'true' : 'false');
        this.watchlistTriggerBtn.classList.toggle('active', isWatchlistVisible);
      }
      if (this.lockCheckbox) this.lockCheckbox.checked = Boolean(this.layout.locked);
    }

    bringToFront(targetEl) {
      if (!targetEl) return;
      if (this.topZIndex >= 38) {
        const els = Object.values(WIDGET_SPECS)
          .map((spec) => document.getElementById(spec.elId))
          .filter(Boolean)
          .sort((a, b) => (parseInt(a.style.zIndex || '15', 10) || 15) - (parseInt(b.style.zIndex || '15', 10) || 15));
        let z = 16;
        els.forEach((widgetEl) => {
          if (widgetEl !== targetEl) {
            widgetEl.style.zIndex = String(z++);
          }
        });
        this.topZIndex = z;
        targetEl.style.zIndex = String(this.topZIndex);
        return;
      }
      this.topZIndex += 1;
      targetEl.style.zIndex = String(this.topZIndex);
    }

    async setWidgetVisible(widgetId, isVisible) {
      if (!this.layout[widgetId] || !WIDGET_SPECS[widgetId]) return;
      this.layout[widgetId].visible = Boolean(isVisible);
      this.applyLayout();
      if (isVisible) {
        this.bringToFront(document.getElementById(WIDGET_SPECS[widgetId].elId));
      }
      await this.saveLayout();
    }

    async toggleWidgetVisibility(widgetId) {
      if (!this.layout[widgetId]) return;
      await this.setWidgetVisible(widgetId, !this.layout[widgetId].visible);
    }

    clampWidgetInViewport(id) {
      const spec = WIDGET_SPECS[id];
      const el = spec ? document.getElementById(spec.elId) : null;
      if (!el || el.classList.contains('is-hidden')) return;

      const maxX = Math.max(0, window.innerWidth - el.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - el.offsetHeight);

      const curX = parseFloat(el.style.left) || 0;
      const curY = parseFloat(el.style.top) || 0;

      const clampedX = Math.max(0, Math.min(maxX, curX));
      const clampedY = Math.max(0, Math.min(maxY, curY));

      el.style.left = `${Math.round(clampedX)}px`;
      el.style.top = `${Math.round(clampedY)}px`;
    }

    async resetLayout() {
      this.layout = this.createDefaultLayout();
      this.applyLayout();
      await this.saveLayout();
      showToast('Layout reset to default');
    }

    toggleMenu(forceState) {
      if (!this.popoverEl || !this.toggleBtn) return;
      const isOpen = this.popoverEl.classList.contains('open');
      const shouldOpen = typeof forceState === 'boolean' ? forceState : !isOpen;

      this.popoverEl.classList.toggle('open', shouldOpen);
      this.popoverEl.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
      this.toggleBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    }

    snapValue(value, shouldSnap) {
      if (!shouldSnap) return Math.round(value);
      return Math.round(value / this.gridSnapSize) * this.gridSnapSize;
    }

    isInteractiveTarget(target) {
      if (!target || !(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          'input, button, a, select, textarea, label, [role="slider"], .ytm-progress-track, .ytm-volume-slider, .search-engine-menu, .widget-resize-handle'
        )
      );
    }

    startDrag(id, el, e) {
      const rect = el.getBoundingClientRect();
      this.interaction = {
        mode: 'drag',
        id,
        el,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startLeft: rect.left,
        startTop: rect.top,
        width: rect.width,
        height: rect.height,
        moved: false
      };
      el.setPointerCapture(e.pointerId);
    }

    startResize(id, el, dir, e) {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      this.interaction = {
        mode: 'resize',
        dir,
        id,
        el,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startLeft: rect.left,
        startTop: rect.top,
        startWidth: rect.width,
        startHeight: rect.height,
        moved: true
      };
      el.classList.add('is-dragging');
      el.setPointerCapture(e.pointerId);
    }

    handlePointerMove(e) {
      const act = this.interaction;
      if (!act || e.pointerId !== act.pointerId) return;

      const dx = e.clientX - act.startClientX;
      const dy = e.clientY - act.startClientY;

      if (act.mode === 'drag') {
        if (!act.moved && Math.hypot(dx, dy) < 4) return;
        if (!act.moved) {
          act.moved = true;
          act.el.classList.add('is-dragging');
        }

        const rawX = this.snapValue(act.startLeft + dx, e.shiftKey);
        const rawY = this.snapValue(act.startTop + dy, e.shiftKey);

        const maxX = Math.max(0, window.innerWidth - act.el.offsetWidth);
        const maxY = Math.max(0, window.innerHeight - act.el.offsetHeight);

        const clampedX = Math.max(0, Math.min(maxX, rawX));
        const clampedY = Math.max(0, Math.min(maxY, rawY));

        act.el.style.left = `${clampedX}px`;
        act.el.style.top = `${clampedY}px`;
        return;
      }

      if (act.mode === 'resize') {
        const spec = WIDGET_SPECS[act.id];
        if (!spec) return;

        if (act.dir.includes('e')) {
          const maxW = Math.max(spec.minWidth, window.innerWidth - act.startLeft);
          const rawW = this.snapValue(act.startWidth + dx, e.shiftKey);
          const nextW = Math.max(spec.minWidth, Math.min(maxW, rawW));
          act.el.style.width = `${nextW}px`;
        }

        if (act.dir.includes('s') && !spec.horizontalOnly) {
          const maxH = Math.max(spec.minHeight, window.innerHeight - act.startTop);
          const rawH = this.snapValue(act.startHeight + dy, e.shiftKey);
          const nextH = Math.max(spec.minHeight, Math.min(maxH, rawH));
          act.el.style.height = `${nextH}px`;
        }
      }
    }

    async finishInteraction(e) {
      const act = this.interaction;
      if (!act || e.pointerId !== act.pointerId) return;

      this.interaction = null;
      act.el.classList.remove('is-dragging');

      if (act.el.hasPointerCapture(e.pointerId)) {
        act.el.releasePointerCapture(e.pointerId);
      }

      if (!act.moved) return;

      if (act.mode === 'drag') {
        this.suppressNextClick = true;
        setTimeout(() => {
          this.suppressNextClick = false;
        }, 60);
      }

      const rect = act.el.getBoundingClientRect();
      const spec = WIDGET_SPECS[act.id];
      const state = this.layout[act.id];
      if (!state || !spec) return;

      state.x = Math.round(rect.left);
      state.y = Math.round(rect.top);

      if (act.mode === 'resize') {
        state.width = Math.round(rect.width);
        if (!spec.horizontalOnly && act.dir.includes('s')) {
          state.height = Math.round(rect.height);
        }
      }

      await this.saveLayout();
    }

    bindWidgetInteractions() {
      Object.values(WIDGET_SPECS).forEach((spec) => {
        const el = document.getElementById(spec.elId);
        if (!el) return;

        el.addEventListener('pointerdown', (e) => {
          if (e.button === 0) {
            this.bringToFront(el);
          }
          if (e.button !== 0 || this.layout.locked) return;

          const resizeHandle = e.target instanceof Element
            ? e.target.closest('.widget-resize-handle')
            : null;
          if (resizeHandle && el.contains(resizeHandle)) {
            this.startResize(spec.id, el, resizeHandle.dataset.resize || 'se', e);
            return;
          }

          if (this.isInteractiveTarget(e.target)) return;

          this.startDrag(spec.id, el, e);
        });

        el.addEventListener('pointermove', (e) => this.handlePointerMove(e));
        el.addEventListener('pointerup', (e) => this.finishInteraction(e));
        el.addEventListener('pointercancel', (e) => this.finishInteraction(e));
      });

      document.addEventListener('click', (e) => {
        if (this.suppressNextClick) {
          e.preventDefault();
          e.stopPropagation();
          this.suppressNextClick = false;
        }
      }, true);
    }

    bindEvents() {
      this.bindWidgetInteractions();

      if (this.toggleBtn) {
        this.toggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleMenu();
        });
      }

      const bindVisibilityToggle = (checkbox, widgetId) => {
        if (!checkbox) return;
        checkbox.addEventListener('change', async () => {
          await this.setWidgetVisible(widgetId, checkbox.checked);
        });
      };

      bindVisibilityToggle(this.clockCheckbox, 'clock');
      bindVisibilityToggle(this.searchCheckbox, 'search');
      bindVisibilityToggle(this.musicCheckbox, 'musicPlayer');
      bindVisibilityToggle(this.shortcutsCheckbox, 'shortcuts');
      bindVisibilityToggle(this.watchlistCheckbox, 'watchlist');

      if (this.lockCheckbox) {
        this.lockCheckbox.addEventListener('change', async () => {
          this.layout.locked = this.lockCheckbox.checked;
          this.applyLayout();
          await this.saveLayout();
          showToast(this.layout.locked ? 'Widget layout locked' : 'Widget layout unlocked');
        });
      }

      if (this.resetBtn) {
        this.resetBtn.addEventListener('click', async () => {
          await this.resetLayout();
          this.toggleMenu(false);
        });
      }

      window.addEventListener('resize', () => {
        this.applyLayout();
      });

      document.addEventListener('click', (e) => {
        if (this.menuWrap && !this.menuWrap.contains(e.target)) {
          this.toggleMenu(false);
        }
      });

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.popoverEl && this.popoverEl.classList.contains('open')) {
          this.toggleMenu(false);
        }
      });
    }
  }

  /*
   * 16. Keyboard-First Global Navigation Controller
   */

  class KeyboardNavigationController {
    constructor() {
      this.bindEvents();
    }

    isEditableTarget(target) {
      if (!target || !(target instanceof Element)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    isAnyModalOpen() {
      return Boolean(
        document.querySelector('.modal-overlay.open')
      );
    }

    focusSearch() {
      const searchInput = document.getElementById('searchInput');
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    }

    launchPlaylistByIndex(index) {
      if (!playlistsController || !Array.isArray(playlistsController.playlists)) return;
      const playlist = playlistsController.playlists[index];
      if (!playlist || !playlist.url) return;

      if (OPEN_PLAYLIST_IN_NEW_TAB) {
        window.open(playlist.url, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = playlist.url;
      }
    }

    bindEvents() {
      window.addEventListener('keydown', (e) => {
        const isTyping = this.isEditableTarget(e.target);

        // Ctrl+K / Cmd+K: Focus & select search bar from anywhere
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          if (watchlistController) watchlistController.closeDrawer();
          if (themeController) themeController.togglePopover(false);
          if (ytmMiniPlayerController) ytmMiniPlayerController.closeModal();
          if (shortcutsController) shortcutsController.closeModal();
          if (modalController) modalController.close();
          this.focusSearch();
          return;
        }

        // Alt+1 through Alt+9: Launch 1st..9th playlist
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= '1' && e.key <= '9') {
          e.preventDefault();
          this.launchPlaylistByIndex(Number(e.key) - 1);
          return;
        }

        // Ignore single-key shortcuts while typing or while a modal is open
        if (isTyping || this.isAnyModalOpen()) return;

        // "/" focuses & selects search bar
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.focusSearch();
          return;
        }

        // Space toggles Play/Pause on YTM mini-player (unless activating a focused button/link)
        if (
          e.code === 'Space' &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          e.target.tagName !== 'BUTTON' &&
          e.target.tagName !== 'A'
        ) {
          e.preventDefault();
          if (ytmMiniPlayerController) {
            ytmMiniPlayerController.dispatchAction('TOGGLE_PLAY');
          }
        }
      });
    }
  }

  /*
   * 17. Application Bootstrap
   */

  let shortcutsController;
  let modalController;
  let playlistsController;
  let playlistModalController;
  let ytmMiniPlayerController;
  let themeController;
  let wallpaperController;
  let watchlistController;
  let searchController;
  let backupController;
  let widgetsController;
  let keyboardNavigationController;

  document.addEventListener('DOMContentLoaded', () => {
    themeController = new ThemeController();
    wallpaperController = new WallpaperController();
    watchlistController = new WatchlistController();
    new ClockController();
    searchController = new SearchController();
    shortcutsController = new ShortcutsController();
    modalController = new ModalController();
    playlistsController = new PlaylistsController();
    playlistModalController = new PlaylistModalController();
    ytmMiniPlayerController = new YtmMiniPlayerController();
    backupController = new BackupController();
    widgetsController = new WidgetsController();
    keyboardNavigationController = new KeyboardNavigationController();
  });
})();
