/**
 * Stabilized Media Bridge for Firefox (YouTube Music / YouTube / Spotify)
 * Queries fresh DOM / shadow-DOM media elements and YTM progress bar every 500ms.
 */
(function () {
  'use strict';

  if (window.__velvetBridgeActive) return;
  window.__velvetBridgeActive = true;

  const runtime = (typeof browser !== 'undefined' && browser.runtime)
    ? browser.runtime
    : (typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime : null);

  let lastGoodArt = '';
  let lastBroadcast = '';
  let debounceTimer = null;

  function queryText(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        const text = (el.innerText || el.textContent || '').trim();
        if (text) return text;
      }
    }
    return '';
  }

  function collectMediaElements(root = document, depth = 0, out = []) {
    if (!root || depth > 4) return out;
    const direct = root.querySelectorAll ? root.querySelectorAll('video, audio') : [];
    for (const el of direct) {
      out.push(el);
    }
    const all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (const node of all) {
      if (node.shadowRoot) {
        collectMediaElements(node.shadowRoot, depth + 1, out);
      }
    }
    return out;
  }

  function findActiveVideo() {
    const mainVideo = document.querySelector('video.html5-main-video');
    if (mainVideo && (mainVideo.currentSrc || mainVideo.src)) {
      return mainVideo;
    }

    const directList = Array.from(document.querySelectorAll('video, audio'));
    const allMedia = directList.length > 0 ? directList : collectMediaElements();

    return (
      allMedia.find((m) => !m.paused && !m.ended && (m.currentSrc || m.src)) ||
      allMedia.find((m) => (m.currentSrc || m.src) && Number.isFinite(m.duration) && m.duration > 0) ||
      allMedia[0] ||
      null
    );
  }

  function parseClockTime(str) {
    const parts = String(str || '').trim().split(':').map((n) => Number(n));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  function getYtmBarProgress() {
    let timeInfoResult = null;
    const timeInfoEl =
      document.querySelector('ytmusic-player-bar .time-info') ||
      document.querySelector('ytmusic-player-bar #left-controls .time-info') ||
      document.querySelector('#left-controls .time-info');

    if (timeInfoEl) {
      const text = (timeInfoEl.textContent || '').trim();
      const parts = text.split('/');
      if (parts.length === 2) {
        const cur = parseClockTime(parts[0]);
        const dur = parseClockTime(parts[1]);
        if (cur !== null && dur !== null && dur > 0) {
          timeInfoResult = { currentTime: cur, duration: dur };
        }
      }
    }

    const bar =
      document.querySelector('ytmusic-player-bar #progress-bar') ||
      document.querySelector('#progress-bar');

    let sliderResult = null;
    if (bar) {
      const nowVal = Number(bar.getAttribute('aria-valuenow'));
      const maxVal = Number(bar.getAttribute('aria-valuemax'));
      if (Number.isFinite(maxVal) && maxVal > 0) {
        sliderResult = {
          currentTime: Number.isFinite(nowVal) && nowVal >= 0 ? Math.floor(nowVal) : 0,
          duration: Math.floor(maxVal)
        };
      }
    }

    if (timeInfoResult) {
      // Cross-check with slider if they match the same song length
      if (sliderResult && Math.abs(sliderResult.duration - timeInfoResult.duration) <= 2) {
        return {
          currentTime: Math.min(timeInfoResult.duration, Math.max(0, timeInfoResult.currentTime)),
          duration: timeInfoResult.duration
        };
      }
      return timeInfoResult;
    }

    return sliderResult;
  }

  function getArtworkUrl() {
    const coverSelectors = [
      'ytmusic-player-bar img#img',
      'ytmusic-player-bar .image img',
      'ytmusic-player-bar .thumbnail img',
      '[data-testid="cover-art-image"]',
      'img[data-testid="entity-image"]'
    ];

    for (const sel of coverSelectors) {
      const el = document.querySelector(sel);
      const src = el?.currentSrc || el?.src || el?.getAttribute('src') || '';
      if (src && !src.startsWith('data:image/svg') && !src.includes('pixel')) {
        const cleanSrc = src.replace(/=w\d+-h\d+/, '=w300-h300');
        lastGoodArt = cleanSrc;
        return cleanSrc;
      }
    }

    if (navigator.mediaSession?.metadata?.artwork?.length) {
      const artwork = navigator.mediaSession.metadata.artwork;
      const best = artwork[artwork.length - 1];
      if (best?.src && !best.src.startsWith('data:image/svg')) {
        const cleanSrc = best.src.replace(/=w\d+-h\d+/, '=w300-h300');
        lastGoodArt = cleanSrc;
        return cleanSrc;
      }
    }

    try {
      const vid = new URL(window.location.href).searchParams.get('v');
      if (vid) return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    } catch {}

    return lastGoodArt;
  }

  function detectIsPlaying(media) {
    if (media && !media.paused && !media.ended && media.readyState > 0) {
      return true;
    }

    const playBtn =
      document.querySelector('ytmusic-player-bar #play-pause-button') ||
      document.querySelector('#play-pause-button');
    if (playBtn) {
      const label = (playBtn.getAttribute('aria-label') || playBtn.getAttribute('title') || '').toLowerCase();
      if (label.includes('pause')) return true;
      if (label.includes('play')) return false;
    }

    return Boolean(media && !media.paused && !media.ended);
  }

  function extractTrackInfo() {
    const media = findActiveVideo();
    const isAdShowing = Boolean(document.querySelector('.ad-showing, ytmusic-player-bar .ad-badge'));
    const isPlaying = detectIsPlaying(media);

    let title = navigator.mediaSession?.metadata?.title?.trim() || '';
    let artist = navigator.mediaSession?.metadata?.artist?.trim() || '';

    if (!title) {
      title = queryText([
        'ytmusic-player-bar yt-formatted-string.title',
        'ytmusic-player-bar .title',
        'ytd-watch-metadata #title h1 yt-formatted-string',
        '[data-testid="context-item-info-title"] a'
      ]);
    }

    if (!artist) {
      artist = queryText([
        'ytmusic-player-bar yt-formatted-string.byline a',
        'ytmusic-player-bar .byline a',
        'ytmusic-player-bar .byline',
        'ytd-channel-name a',
        '[data-testid="context-item-info-artist"] a'
      ]);

      if (artist.includes(' • ')) {
        artist = artist.split(' • ')[0].trim();
      }
    }

    if (!title) {
      const docTitle = document.title || '';
      if (docTitle.includes(' - YouTube Music')) {
        title = docTitle.replace(/ - YouTube Music$/, '').trim();
      } else if (docTitle.includes(' - YouTube')) {
        title = docTitle.replace(/ - YouTube$/, '').trim();
      }
    }

    const ignoredTitles = ['YouTube Music', 'YouTube', 'Spotify', ''];
    const hasTrack = !ignoredTitles.includes(title);

    let currentTime = 0;
    let duration = 0;

    // Priority 1 & 2: YouTube Music's .time-info and #progress-bar (true song length, never MSE buffer duration)
    const barTime = getYtmBarProgress();
    if (barTime && barTime.duration > 0) {
      currentTime = Math.floor(barTime.currentTime);
      duration = Math.floor(barTime.duration);
    } else if (
      media &&
      !isAdShowing &&
      Number.isFinite(media.duration) &&
      media.duration > 0
    ) {
      // Priority 3: Standard HTML5 media fallback (non-YTM sites like YouTube / Spotify)
      currentTime = Number.isFinite(media.currentTime) ? Math.floor(media.currentTime) : 0;
      duration = Math.floor(media.duration);
    }

    const artwork = hasTrack ? getArtworkUrl() : '';

    return {
      hasTrack,
      isPlaying,
      title: hasTrack ? title : '',
      artist: hasTrack ? artist : '',
      artwork,
      albumArt: artwork,
      currentTime: hasTrack ? currentTime : 0,
      duration: hasTrack ? duration : 0,
      url: window.location.href
    };
  }

  function doTogglePlay() {
    const btn =
      document.querySelector('ytmusic-player-bar #play-pause-button') ||
      document.querySelector('#play-pause-button') ||
      document.querySelector('.ytp-play-button') ||
      document.querySelector('[data-testid="control-button-playpause"]');

    if (btn) {
      btn.click();
      return;
    }

    const media = findActiveVideo();
    if (media) {
      media.paused ? media.play().catch(() => {}) : media.pause();
    }
  }

  function doNext() {
    const btn =
      document.querySelector('ytmusic-player-bar .next-button') ||
      document.querySelector('.next-button') ||
      document.querySelector('.ytp-next-button') ||
      document.querySelector('[data-testid="control-button-skip-forward"]');
    if (btn) btn.click();
  }

  function doPrev() {
    const btn =
      document.querySelector('ytmusic-player-bar .previous-button') ||
      document.querySelector('.previous-button') ||
      document.querySelector('.ytp-prev-button') ||
      document.querySelector('[data-testid="control-button-skip-back"]');
    if (btn) btn.click();
  }

  function performSeek(targetSeconds) {
    const barTime = getYtmBarProgress();
    const v = findActiveVideo() || document.querySelector('video');
    const duration = (barTime && barTime.duration > 0)
      ? barTime.duration
      : ((v && Number.isFinite(v.duration) && v.duration > 0) ? v.duration : 0);

    if (!Number.isFinite(targetSeconds)) return;
    const clampedTime = duration > 0
      ? Math.max(0, Math.min(duration, Math.round(targetSeconds)))
      : Math.max(0, Math.round(targetSeconds));

    if (v && Number.isFinite(v.duration) && (duration === 0 || v.duration <= duration + 5)) {
      v.currentTime = clampedTime;
    }

    const bar =
      document.querySelector('ytmusic-player-bar #progress-bar') ||
      document.querySelector('#progress-bar');

    if (bar && duration > 0) {
      const ratio = Math.max(0, Math.min(1, clampedTime / duration));
      const sliderTarget = bar.querySelector('#sliderContainer, #progressContainer, #sliderBar') || bar;
      const rect = sliderTarget.getBoundingClientRect();
      if (rect.width > 0) {
        const clientX = rect.left + rect.width * ratio;
        const clientY = rect.top + rect.height / 2;
        ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((evtType) => {
          sliderTarget.dispatchEvent(new MouseEvent(evtType, {
            bubbles: true,
            cancelable: true,
            composed: true,
            clientX,
            clientY,
            button: 0
          }));
        });
      }
      bar.value = clampedTime;
      bar.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      bar.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }

  function broadcastState(immediate = false, forceWhilePlaying = false) {
    if (!runtime?.sendMessage) return;

    const send = () => {
      try {
        const info = extractTrackInfo();
        const secBucket = Math.floor(info.currentTime * 2);
        const durRound = Math.round(info.duration);
        const serialized = `${info.hasTrack}|${info.title}|${info.artist}|${info.isPlaying}|${info.artwork}|${secBucket}|${durRound}`;

        if (!forceWhilePlaying && !immediate && serialized === lastBroadcast) return;
        if (forceWhilePlaying && !info.isPlaying && serialized === lastBroadcast) return;

        lastBroadcast = serialized;

        runtime.sendMessage({
          type: 'MEDIA_STATE',
          title: info.title,
          artist: info.artist,
          artwork: info.artwork,
          currentTime: info.currentTime,
          duration: info.duration,
          isPlaying: info.isPlaying,
          hasTrack: info.hasTrack,
          data: info
        }).catch(() => {});
      } catch {}
    };

    if (immediate) {
      clearTimeout(debounceTimer);
      send();
      return;
    }

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(send, 150);
  }

  function setupObservers() {
    let observedTarget = null;
    let activeObserver = null;

    const bindObserver = () => {
      if (!window.MutationObserver) return;

      const preferredContainer =
        document.querySelector('ytmusic-player-bar .middle-controls') ||
        document.querySelector('ytmusic-player-bar') ||
        document.querySelector('[data-testid="now-playing-widget"]') ||
        document.querySelector('title');

      if (preferredContainer && preferredContainer !== observedTarget) {
        if (activeObserver) {
          activeObserver.disconnect();
        }
        observedTarget = preferredContainer;
        activeObserver = new MutationObserver(() => broadcastState(false));
        activeObserver.observe(preferredContainer, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['src', 'title', 'aria-valuenow', 'aria-valuemax']
        });
        broadcastState(true);
      }
    };

    const bindFreshMediaListeners = () => {
      const media = findActiveVideo();
      if (media && !media.__velvetObserved) {
        media.__velvetObserved = true;
        media.addEventListener('play', () => broadcastState(true));
        media.addEventListener('pause', () => broadcastState(true));
        media.addEventListener('loadedmetadata', () => broadcastState(true));
        media.addEventListener('seeked', () => broadcastState(true));
      }
      bindObserver();
    };

    bindFreshMediaListeners();
    setInterval(bindFreshMediaListeners, 2000);

    // 500ms active state sync querying fresh DOM nodes (prevents stale cached video refs)
    setInterval(() => {
      const info = extractTrackInfo();
      if (info.hasTrack) {
        broadcastState(true, info.isPlaying);
      }
    }, 500);
  }

  const msgTarget = (typeof browser !== 'undefined' && browser.runtime?.onMessage)
    ? browser.runtime
    : (typeof chrome !== 'undefined' && chrome.runtime?.onMessage ? chrome.runtime : null);

  if (msgTarget) {
    const isFirefox = typeof browser !== 'undefined';

    msgTarget.onMessage.addListener((request, sender, sendResponse) => {
      if (!request?.type) return false;

      if (request.type === 'GET_STATUS') {
        const info = extractTrackInfo();
        if (isFirefox) return Promise.resolve(info);
        sendResponse(info);
        return false;
      }

      if (request.type === 'TOGGLE_PLAY') {
        doTogglePlay();
        if (isFirefox) {
          return new Promise((resolve) => {
            setTimeout(() => {
              const updated = extractTrackInfo();
              broadcastState(true);
              resolve(updated);
            }, 200);
          });
        }
        setTimeout(() => {
          const updated = extractTrackInfo();
          broadcastState(true);
          sendResponse(updated);
        }, 200);
        return true;
      }

      if (request.type === 'NEXT_TRACK') {
        doNext();
        if (isFirefox) {
          return new Promise((resolve) => {
            setTimeout(() => {
              const updated = extractTrackInfo();
              broadcastState(true);
              resolve(updated);
            }, 350);
          });
        }
        setTimeout(() => {
          const updated = extractTrackInfo();
          broadcastState(true);
          sendResponse(updated);
        }, 350);
        return true;
      }

      if (request.type === 'PREV_TRACK') {
        doPrev();
        if (isFirefox) {
          return new Promise((resolve) => {
            setTimeout(() => {
              const updated = extractTrackInfo();
              broadcastState(true);
              resolve(updated);
            }, 350);
          });
        }
        setTimeout(() => {
          const updated = extractTrackInfo();
          broadcastState(true);
          sendResponse(updated);
        }, 350);
        return true;
      }

      if (request.type === 'SEEK_TO') {
        let targetTime = null;
        if (typeof request.time === 'number' && Number.isFinite(request.time)) {
          targetTime = request.time;
        } else if (typeof request.ratio === 'number' && Number.isFinite(request.ratio)) {
          const info = extractTrackInfo();
          if (info.duration > 0) {
            targetTime = info.duration * Math.max(0, Math.min(1, request.ratio));
          }
        }
        if (targetTime !== null) {
          performSeek(targetTime);
        }
        const updated = extractTrackInfo();
        broadcastState(true);
        if (isFirefox) return Promise.resolve(updated);
        sendResponse(updated);
        return false;
      }

      return false;
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupObservers);
  } else {
    setupObservers();
  }
})();
