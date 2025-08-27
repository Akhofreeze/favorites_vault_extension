(async () => {
  let currentPath = window.location.pathname;
  let isProcessing = false;
  let containerObserver = null;
  let lastEngineCount = 0;
  let bodyObserver = null;
  let watchdogInterval = null;
  let firstInjectionDone = false;
  let initAttempts = 0;
  const MAX_INIT_ATTEMPTS = 75;
  let aggressiveScanStarted = false;

  function onRouteChange() {
    if (containerObserver) { try { containerObserver.disconnect(); } catch (_) {} containerObserver = null; }
    isProcessing = false;
    lastEngineCount = 0;
    firstInjectionDone = false;
    initAttempts = 0;
    ensureStarted();
    startIfSecretsPage();
  }

  function startIfSecretsPage() {
    const host = location.hostname.toLowerCase();
    if (!host.includes('vault')) return;
    if (!window.location.pathname.includes('/ui/vault/secrets')) return;
    pollForKVBlocks();
    startWatchdog();
    attachBodyObserver();
  }

  async function pollForKVBlocks(attempt = 0) {
    if (attempt > 40) return;
    const blocks = document.querySelectorAll('div.list-item-row.linked-block-item');
    if (blocks.length === 0) {
      setTimeout(() => pollForKVBlocks(attempt + 1), 250);
      return;
    }
    prepareContainer(blocks[0].parentElement);
    await refreshStarsAndOrdering();
    attachContainerObserver(blocks[0].parentElement);
  }

  function prepareContainer(container) {
    if (!container || container.dataset.vutPrepared === '1') return;
    const currentDisplay = getComputedStyle(container).display;
    if (!['flex','grid'].includes(currentDisplay)) {
      container.style.display = 'flex';
      container.style.flexDirection = 'column';
      container.style.gap = '0';
    } else if (currentDisplay === 'grid') {
    }
    container.dataset.vutPrepared = '1';
  }

  function attachContainerObserver(container) {
    if (!container || containerObserver) return;
    containerObserver = new MutationObserver(muts => {
  let added = false;
      for (const m of muts) {
        if (m.addedNodes && m.addedNodes.length) { added = true; break; }
      }
      if (added) {
        if (isProcessing) return;
        refreshStarsAndOrdering();
      }
    });
    containerObserver.observe(container, { childList: true });
  }

  const urlInterval = setInterval(() => {
    const newPath = window.location.pathname;
    if (newPath !== currentPath) {
      currentPath = newPath;
      onRouteChange();
    }
  }, 500);

  ['pushState','replaceState'].forEach(fn => {
    const orig = history[fn];
    history[fn] = function(...args) {
      const ret = orig.apply(this, args);
      setTimeout(() => {
        if (window.location.pathname !== currentPath) {
          currentPath = window.location.pathname;
          onRouteChange();
        }
      }, 0);
      return ret;
    };
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { startIfSecretsPage(); ensureStarted(); });
  } else {
    startIfSecretsPage();
    ensureStarted();
  }

  async function getFavorites() {
    try {
      const { favorites = [] } = await chrome.storage.sync.get({ favorites: [] });
      return favorites;
    } catch (e) {
      return [];
    }
  }

  async function toggleFavorite(name) {
    try {
      const favorites = await getFavorites();
      const newFavs = favorites.includes(name)
        ? favorites.filter(f => f !== name)
        : [...favorites, name];
      await chrome.storage.sync.set({ favorites: newFavs });
      await refreshStarsAndOrdering();
    } catch (_) {}
  }
  function collectBlocks() {
    let blocks = Array.from(document.querySelectorAll('div.list-item-row.linked-block-item'));
    if (blocks.length === 0) {
      const anchors = Array.from(document.querySelectorAll('a[href*="/kv/"]'));
      const alt = [];
      const seen = new Set();
      anchors.forEach(a => {
        const b = a.closest('div.list-item-row') || a.closest('div');
        if (b && !seen.has(b)) { seen.add(b); alt.push(b); }
      });
      if (alt.length) blocks = alt;
    }
    return blocks;
  }

  function extractName(block) {
    let kvName = null;
    const link = block.querySelector('a[href*="/kv/"]');
    if (link) {
      const href = link.getAttribute('href');
      const match = href && href.match(/\/([^\/]+)\/kv\//);
      if (match) kvName = match[1] + '/';
    }
    if (!kvName) {
      const descSpan = block.querySelector('.description-block');
      if (descSpan) {
        const text = descSpan.textContent.trim();
        const match = text.match(/for\s+([^\s]+)/i);
        kvName = match ? match[1] : text;
      }
    }
    return kvName || '';
  }

  function applyOrdering(favorites) {
    const blocks = collectBlocks();
    if (!blocks.length) return;
    const container = blocks[0].parentElement;
    if (!container) return;

    const data = blocks.map(b => ({ block: b, name: extractName(b) }));
    const favs = data.filter(d => favorites.includes(d.name)).sort((a,b)=>a.name.localeCompare(b.name));
    const nonFavs = data.filter(d => !favorites.includes(d.name)).sort((a,b)=>a.name.localeCompare(b.name));

    let order = 0;
    favs.forEach(d => { d.block.style.order = order++; d.block.dataset.vutFav = '1'; });
  order = 1000;
    nonFavs.forEach(d => { d.block.style.order = order++; d.block.dataset.vutFav = '0'; });
    prepareContainer(container);
  }

  async function refreshStarsAndOrdering() {
  if (isProcessing) return;
    isProcessing = true;
    try {
      const favorites = await getFavorites();
      document.querySelectorAll('.vut-star').forEach(s => s.remove());
      const blocks = collectBlocks();
      if (!blocks.length) { isProcessing = false; return; }
      applyOrdering(favorites);
      blocks.forEach(block => {
        const name = extractName(block);
        if (!name) return;
        if (block.querySelector('.vut-star')) return;
        const btn = block.querySelector('button.hds-tooltip-button');
        const star = document.createElement('span');
        star.className = 'vut-star';
        star.dataset.name = name;
        star.textContent = favorites.includes(name) ? '⭐' : '☆';
        Object.assign(star.style, {
          cursor: 'pointer', marginLeft: '4px', marginRight: '2px', display: 'inline', verticalAlign: 'baseline', fontSize: '14px', lineHeight: '1', flexShrink: '0'
        });
        star.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggleFavorite(name); });
        if (btn) {
          btn.insertAdjacentElement('afterend', star);
          const parentDiv = btn.parentElement;
          if (parentDiv) {
            parentDiv.style.whiteSpace = 'nowrap';
            parentDiv.style.display = 'flex';
            parentDiv.style.alignItems = 'center';
            parentDiv.style.overflow = 'visible';
          }
        } else {
          const firstDiv = block.querySelector('div:first-child');
          if (firstDiv) firstDiv.appendChild(star);
        }
  firstInjectionDone = true;
      });
      lastEngineCount = blocks.length;
    } finally {
      isProcessing = false;
    }
  }
  function injectStars() { refreshStarsAndOrdering(); }

  function attachBodyObserver() {
    if (bodyObserver) return;
    bodyObserver = new MutationObserver(muts => {
      let relevant = false;
      for (const m of muts) {
        if (m.addedNodes) {
          for (const n of m.addedNodes) {
            if (n.nodeType === 1) {
              if (n.matches && n.matches('div.list-item-row.linked-block-item')) { relevant = true; break; }
              if (n.querySelector && n.querySelector('div.list-item-row.linked-block-item')) { relevant = true; break; }
            }
          }
        }
        if (relevant) break;
      }
      if (relevant && !isProcessing && window.location.pathname.includes('/ui/vault/secrets')) {
        refreshStarsAndOrdering();
      }
    });
    bodyObserver.observe(document.documentElement || document.body, { childList: true, subtree: true });
  }

  function startWatchdog() {
    if (watchdogInterval) return;
    watchdogInterval = setInterval(() => {
      if (!window.location.pathname.includes('/ui/vault/secrets')) return;
      const hasBlocks = document.querySelector('div.list-item-row.linked-block-item');
  if (!hasBlocks) return;
      const stars = document.querySelectorAll('.vut-star');
      if (stars.length === 0 && !isProcessing) {
        refreshStarsAndOrdering();
      }
    }, 1200);
  }
  function ensureStarted() {
    if (firstInjectionDone) return;
    if (!window.location.pathname.includes('/ui/vault/secrets')) return;
    if (initAttempts++ > MAX_INIT_ATTEMPTS) return;
    if (!document.querySelector('div.list-item-row.linked-block-item') && !isProcessing) {
      pollForKVBlocks();
    } else if (!isProcessing) {
      refreshStarsAndOrdering();
    }
    if (!firstInjectionDone) setTimeout(ensureStarted, 400);
    if (!firstInjectionDone && !aggressiveScanStarted && initAttempts > 8) startAggressiveScan();
  }

  function startAggressiveScan() {
    aggressiveScanStarted = true;
    let tries = 0;
    const t = setInterval(() => {
      if (firstInjectionDone) { clearInterval(t); return; }
      if (!window.location.pathname.includes('/ui/vault/secrets')) return;
      if (!isProcessing) refreshStarsAndOrdering();
      if (++tries > 25) clearInterval(t);
    }, 200);
  }

  window.addEventListener('pageshow', () => { if (!firstInjectionDone) ensureStarted(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !firstInjectionDone) ensureStarted(); });

  window.addEventListener('beforeunload', () => {
    if (containerObserver) try { containerObserver.disconnect(); } catch(_) {}
    if (bodyObserver) try { bodyObserver.disconnect(); } catch(_) {}
    if (watchdogInterval) clearInterval(watchdogInterval);
  });
})();