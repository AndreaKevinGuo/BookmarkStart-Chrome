(() => {
  'use strict';

  const SYSTEM_LIGHT_BG = '#F5F5F7';
  const SYSTEM_DARK_BG = '#1E1E1E';
  const FAVICON_OK_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
  const FAVICON_NONE_TTL_MS = 24 * 60 * 60 * 1000;    // 24 hours
  const GLOBE_SIG_STORAGE_KEY = 'safariStartPageGlobeSig';
  const SETTINGS_SYNC_CACHE_KEY = 'safariStartPageSettingsSync';

  const I18N = {
    zh: {
      pageTitle: '起始页',
      searchPlaceholder: '搜索书签',
      clearSearch: '清除搜索',
      back: '返回',
      allBookmarks: '全部书签',
      bookmarksBar: '书签栏',
      customize: '自定义',
      panelTitle: '自定义起始页',
      closePanel: '关闭设置',
      background: '背景',
      solid: '纯色',
      wallpaper: '壁纸',
      uploadPrompt: '点击或拖拽图片上传壁纸',
      change: '更换',
      remove: '移除',
      dimming: '背景压暗',
      fit: '缩放方式',
      fitCover: '铺满',
      fitContain: '适应',
      scope: '书签显示范围',
      scopeAll: '全部书签（合并显示）',
      scopeBar: '仅书签栏',
      scopeFolders: '按系统分类文件夹',
      appearance: '外观模式',
      auto: '自动',
      light: '浅色',
      dark: '深色',
      language: '语言',
      emptyRoot: '暂无书签',
      emptyFolder: '此文件夹暂无书签',
      emptySearch: '未找到匹配的书签',
      untitled: '未命名',
      untitledFolder: '未命名文件夹',
      customColor: '自定义颜色',
      searchResults: (q, n) => `“${q}” 的搜索结果（${n}）`,
      swatches: {
        system: '跟随系统深浅色',
        safariLight: 'Safari 浅灰',
        pureWhite: '纯白',
        warmSand: '暖米',
        mistBlue: '雾蓝',
        softSage: '浅青',
        graphite: '深灰',
        safariDark: 'Safari 深色'
      }
    },
    en: {
      pageTitle: 'Start Page',
      searchPlaceholder: 'Search Bookmarks',
      clearSearch: 'Clear search',
      back: 'Back',
      allBookmarks: 'All Bookmarks',
      bookmarksBar: 'Bookmarks Bar',
      customize: 'Customize',
      panelTitle: 'Customize Start Page',
      closePanel: 'Close',
      background: 'Background',
      solid: 'Solid',
      wallpaper: 'Wallpaper',
      uploadPrompt: 'Click or drop an image here',
      change: 'Change',
      remove: 'Remove',
      dimming: 'Dimming',
      fit: 'Scale',
      fitCover: 'Fill',
      fitContain: 'Fit',
      scope: 'Bookmarks',
      scopeAll: 'All Bookmarks',
      scopeBar: 'Bookmarks Bar Only',
      scopeFolders: 'System Folders',
      appearance: 'Appearance',
      auto: 'Auto',
      light: 'Light',
      dark: 'Dark',
      language: 'Language',
      emptyRoot: 'No bookmarks yet',
      emptyFolder: 'This folder is empty',
      emptySearch: 'No matching bookmarks',
      untitled: 'Untitled',
      untitledFolder: 'Untitled Folder',
      customColor: 'Custom Color',
      searchResults: (q, n) => `Results for "${q}" (${n})`,
      swatches: {
        system: 'Match System Appearance',
        safariLight: 'Safari Light',
        pureWhite: 'Pure White',
        warmSand: 'Warm Sand',
        mistBlue: 'Mist Blue',
        softSage: 'Soft Sage',
        graphite: 'Graphite',
        safariDark: 'Safari Dark'
      }
    }
  };

  const DEFAULT_SETTINGS = {
    bgMode: 'solid',
    bgColor: 'system',
    wallpaperDim: 12,
    wallpaperFit: 'cover',
    bookmarkScope: 'all',
    themePref: 'auto',
    lang: 'zh'
  };

  // Load synchronous settings cache immediately for 0ms startup UI alignment
  function readSyncSettingsCache() {
    try {
      const raw = localStorage.getItem(SETTINGS_SYNC_CACHE_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return { ...DEFAULT_SETTINGS };
  }

  // State
  let settings = readSyncSettingsCache();
  let wallpaperRecord = null;
  let wallpaperObjectUrl = null;
  let bookmarkTree = null;
  let navStack = [];
  let searchQuery = '';
  let searchBarVisible = false;
  let defaultChromeGlobeSignature = null;
  try {
    defaultChromeGlobeSignature = localStorage.getItem(GLOBE_SIG_STORAGE_KEY) || null;
  } catch {
    defaultChromeGlobeSignature = null;
  }

  // Drag-and-drop state
  let draggedNode = null;
  let activeDropEl = null;
  let activeDropAction = null;

  // Persistent + in-memory favicon cache & pre-decoded image pool
  const faviconCache = new Map();
  const inflightFavicons = new Map();
  const activeDomTargets = new Map();
  const predecodedSrcs = new Set();
  const pendingDbWrites = new Map();
  let dbFlushTimer = null;

  const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  // DOM refs
  const htmlEl = document.documentElement;
  const stageEl = document.getElementById('stage');
  const bgLayer = document.getElementById('bg-layer');
  const bgOverlay = document.getElementById('bg-overlay');
  const searchBarWrap = document.getElementById('search-bar-wrap');
  const searchInput = document.getElementById('search-input');
  const searchClearBtn = document.getElementById('search-clear-btn');
  const searchStatusEl = document.getElementById('search-status');
  const folderNav = document.getElementById('folder-nav');
  const backBtn = document.getElementById('back-btn');
  const backBtnLabel = document.getElementById('back-btn-label');
  const breadcrumbsEl = document.getElementById('breadcrumbs');
  const gridEl = document.getElementById('bookmark-grid');
  const emptyStateEl = document.getElementById('empty-state');
  const emptyTextEl = document.getElementById('empty-text');

  const customizeBtn = document.getElementById('customize-btn');
  const customizeBtnLabel = document.getElementById('customize-btn-label');
  const customizePanel = document.getElementById('customize-panel');
  const panelTitleEl = document.getElementById('panel-title');
  const closePanelBtn = document.getElementById('close-panel-btn');
  const labelBackground = document.getElementById('label-background');
  const modeSolidBtn = document.getElementById('mode-solid-btn');
  const modeWallpaperBtn = document.getElementById('mode-wallpaper-btn');
  const solidControls = document.getElementById('solid-controls');
  const wallpaperControls = document.getElementById('wallpaper-controls');
  const swatchGrid = document.getElementById('swatch-grid');
  const customColorLabel = document.getElementById('custom-color-label');
  const customColorInput = document.getElementById('custom-color-input');

  const dropzone = document.getElementById('wallpaper-dropzone');
  const fileInput = document.getElementById('wallpaper-file-input');
  const emptyPrompt = document.getElementById('wallpaper-empty-prompt');
  const labelUploadPrompt = document.getElementById('label-upload-prompt');
  const previewWrap = document.getElementById('wallpaper-preview-wrap');
  const previewImg = document.getElementById('wallpaper-preview-img');
  const changeWallpaperBtn = document.getElementById('change-wallpaper-btn');
  const removeWallpaperBtn = document.getElementById('remove-wallpaper-btn');
  const labelDim = document.getElementById('label-dim');
  const dimSlider = document.getElementById('dim-slider');
  const dimValue = document.getElementById('dim-value');
  const labelFit = document.getElementById('label-fit');
  const fitCoverBtn = document.getElementById('fit-cover-btn');
  const fitContainBtn = document.getElementById('fit-contain-btn');
  const fitBtns = document.querySelectorAll('.fit-btn');
  const labelScope = document.getElementById('label-scope');
  const scopeSelect = document.getElementById('scope-select');
  const optScopeAll = document.getElementById('opt-scope-all');
  const optScopeBar = document.getElementById('opt-scope-bar');
  const optScopeFolders = document.getElementById('opt-scope-folders');
  const labelAppearance = document.getElementById('label-appearance');
  const themeAutoBtn = document.getElementById('theme-auto-btn');
  const themeLightBtn = document.getElementById('theme-light-btn');
  const themeDarkBtn = document.getElementById('theme-dark-btn');
  const themeBtns = document.querySelectorAll('.theme-btn');
  const labelLanguage = document.getElementById('label-language');
  const langBtns = document.querySelectorAll('.lang-btn');

  function t() {
    return I18N[settings.lang] || I18N.zh;
  }

  function applyLanguage() {
    const dict = t();
    htmlEl.lang = settings.lang === 'en' ? 'en' : 'zh-CN';
    document.title = dict.pageTitle;

    searchInput.placeholder = dict.searchPlaceholder;
    searchInput.setAttribute('aria-label', dict.searchPlaceholder);
    searchClearBtn.setAttribute('aria-label', dict.clearSearch);

    backBtnLabel.textContent = dict.back;
    backBtn.setAttribute('aria-label', dict.back);

    customizeBtnLabel.textContent = dict.customize;
    customizeBtn.setAttribute('aria-label', dict.customize);

    panelTitleEl.textContent = dict.panelTitle;
    closePanelBtn.setAttribute('aria-label', dict.closePanel);
    labelBackground.textContent = dict.background;
    modeSolidBtn.textContent = dict.solid;
    modeWallpaperBtn.textContent = dict.wallpaper;

    swatchGrid.querySelectorAll('.swatch[data-swatch-key]').forEach((btn) => {
      const label = dict.swatches[btn.dataset.swatchKey] || '';
      btn.title = label;
      btn.setAttribute('aria-label', label);
    });
    customColorLabel.title = dict.customColor;
    customColorLabel.setAttribute('aria-label', dict.customColor);

    labelUploadPrompt.textContent = dict.uploadPrompt;
    changeWallpaperBtn.textContent = dict.change;
    removeWallpaperBtn.textContent = dict.remove;
    labelDim.textContent = dict.dimming;
    labelFit.textContent = dict.fit;
    fitCoverBtn.textContent = dict.fitCover;
    fitContainBtn.textContent = dict.fitContain;

    labelScope.textContent = dict.scope;
    optScopeAll.textContent = dict.scopeAll;
    optScopeBar.textContent = dict.scopeBar;
    optScopeFolders.textContent = dict.scopeFolders;

    labelAppearance.textContent = dict.appearance;
    themeAutoBtn.textContent = dict.auto;
    themeLightBtn.textContent = dict.light;
    themeDarkBtn.textContent = dict.dark;

    labelLanguage.textContent = dict.language;

    langBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === settings.lang);
    });
  }

  // --- Storage Helpers ---
  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  function hasChromeBookmarks() {
    return typeof chrome !== 'undefined' && chrome.bookmarks && chrome.bookmarks.getTree;
  }

  async function loadSettings() {
    let saved = null;
    if (hasChromeStorage()) {
      saved = await new Promise((resolve) => {
        chrome.storage.local.get(['safariStartPageSettings'], (res) => {
          resolve(res.safariStartPageSettings || null);
        });
      });
    } else {
      try {
        const raw = localStorage.getItem('safariStartPageSettings');
        saved = raw ? JSON.parse(raw) : null;
      } catch {
        saved = null;
      }
    }

    const merged = { ...DEFAULT_SETTINGS, ...(saved || {}) };
    if (saved && !saved.version && saved.bgColor === '#F5F5F7' && saved.bgMode === 'solid') {
      merged.bgColor = 'system';
    }
    try {
      localStorage.setItem(SETTINGS_SYNC_CACHE_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
    return merged;
  }

  async function saveSettings() {
    const payload = { ...settings, version: 2 };
    try {
      localStorage.setItem(SETTINGS_SYNC_CACHE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    if (hasChromeStorage()) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ safariStartPageSettings: payload }, resolve);
      });
    }
    try {
      localStorage.setItem('safariStartPageSettings', JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  // --- Wallpaper Object URL Helper (fast GPU decode, zero base64 lag) ---
  function getWallpaperSrc() {
    if (!wallpaperRecord) return null;
    if (wallpaperRecord.blob instanceof Blob) {
      if (!wallpaperObjectUrl) {
        wallpaperObjectUrl = URL.createObjectURL(wallpaperRecord.blob);
      }
      return wallpaperObjectUrl;
    }
    return wallpaperRecord.dataUrl || null;
  }

  function revokeWallpaperUrl() {
    if (wallpaperObjectUrl) {
      URL.revokeObjectURL(wallpaperObjectUrl);
      wallpaperObjectUrl = null;
    }
  }

  // --- Color & Luminance Helpers ---
  function linearize(c) {
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function hexToLuminance(hex) {
    if (!hex || typeof hex !== 'string') return 0.9;
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 0.9;
    const r = linearize(parseInt(clean.slice(0, 2), 16) / 255);
    const g = linearize(parseInt(clean.slice(2, 4), 16) / 255);
    const b = linearize(parseInt(clean.slice(4, 6), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function computeImageLuminanceFromSrc(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 32, 32);
          const { data } = ctx.getImageData(0, 0, 32, 32);
          let sum = 0;
          const count = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
          }
          resolve(sum / count);
        } catch {
          resolve(0.45);
        }
      };
      img.onerror = () => resolve(0.45);
      img.src = src;
    });
  }

  function resolveTheme() {
    if (settings.themePref === 'light' || settings.themePref === 'dark') {
      return settings.themePref;
    }

    if (settings.bgMode === 'wallpaper' && wallpaperRecord) {
      const baseLum = typeof wallpaperRecord.luminance === 'number' ? wallpaperRecord.luminance : 0.45;
      const effectiveLum = baseLum * (1 - settings.wallpaperDim / 100);
      return effectiveLum < 0.52 ? 'dark' : 'light';
    }

    if (settings.bgColor === 'system') {
      return systemDarkQuery.matches ? 'dark' : 'light';
    }

    return hexToLuminance(settings.bgColor) < 0.36 ? 'dark' : 'light';
  }

  function resolveSolidColor(activeTheme) {
    if (settings.bgColor === 'system') {
      return activeTheme === 'dark' ? SYSTEM_DARK_BG : SYSTEM_LIGHT_BG;
    }
    return settings.bgColor;
  }

  function applyBackgroundAndTheme() {
    const activeTheme = resolveTheme();
    const wpSrc = getWallpaperSrc();
    const useWallpaper = settings.bgMode === 'wallpaper' && Boolean(wpSrc);
    const baseColor = useWallpaper
      ? (activeTheme === 'dark' ? SYSTEM_DARK_BG : SYSTEM_LIGHT_BG)
      : resolveSolidColor(activeTheme);

    htmlEl.setAttribute('data-theme', activeTheme);
    htmlEl.setAttribute('data-bg', useWallpaper ? 'wallpaper' : 'solid');
    htmlEl.style.setProperty('--init-bg', baseColor);

    if (useWallpaper) {
      bgLayer.style.backgroundColor = baseColor;
      bgLayer.style.backgroundImage = `url("${wpSrc}")`;
      bgLayer.style.backgroundSize = settings.wallpaperFit === 'contain' ? 'contain' : 'cover';
      bgOverlay.style.backgroundColor = `rgba(0, 0, 0, ${(settings.wallpaperDim / 100).toFixed(2)})`;
    } else {
      bgLayer.style.backgroundImage = 'none';
      bgLayer.style.backgroundColor = baseColor;
      bgOverlay.style.backgroundColor = 'rgba(0, 0, 0, 0)';
    }

    try {
      localStorage.setItem('safariStartPageFastPaint', JSON.stringify({
        theme: activeTheme,
        bgType: useWallpaper ? 'wallpaper' : 'solid',
        bgColor: baseColor
      }));
    } catch {
      // ignore
    }
  }

  function syncSettingsUI() {
    applyLanguage();

    const isWallpaper = settings.bgMode === 'wallpaper';
    modeSolidBtn.classList.toggle('active', !isWallpaper);
    modeWallpaperBtn.classList.toggle('active', isWallpaper);
    solidControls.classList.toggle('hidden', isWallpaper);
    wallpaperControls.classList.toggle('hidden', !isWallpaper);

    const swatches = swatchGrid.querySelectorAll('.swatch[data-color]');
    let matchedPreset = false;
    swatches.forEach((btn) => {
      const match = btn.dataset.color.toUpperCase() === settings.bgColor.toUpperCase();
      btn.classList.toggle('active', match);
      if (match) matchedPreset = true;
    });
    customColorLabel.classList.toggle('active', !matchedPreset);
    if (settings.bgColor !== 'system' && settings.bgColor.startsWith('#')) {
      customColorInput.value = settings.bgColor;
    }

    const wpSrc = getWallpaperSrc();
    if (wpSrc) {
      previewImg.src = wpSrc;
      emptyPrompt.classList.add('hidden');
      previewWrap.classList.remove('hidden');
    } else {
      previewImg.removeAttribute('src');
      emptyPrompt.classList.remove('hidden');
      previewWrap.classList.add('hidden');
    }

    dimSlider.value = String(settings.wallpaperDim);
    dimValue.textContent = `${settings.wallpaperDim}%`;

    fitBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fit === settings.wallpaperFit);
    });

    scopeSelect.value = settings.bookmarkScope;

    themeBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themePref === settings.themePref);
    });
  }

  // --- Search Bar Auto-Hide / Reveal Logic ---
  function setSearchBarVisible(show, shouldFocus = false) {
    if (searchBarVisible === show && !shouldFocus) return;
    searchBarVisible = show;
    searchBarWrap.classList.toggle('visible', show);
    searchBarWrap.setAttribute('aria-hidden', String(!show));
    if (show && shouldFocus) {
      searchInput.focus();
    }
    if (!show && document.activeElement === searchInput) {
      searchInput.blur();
    }
  }

  function updateSearchClearBtn() {
    searchClearBtn.classList.toggle('hidden', searchQuery.length === 0);
  }

  function searchTree(nodes, queryLower, results = []) {
    for (const node of nodes || []) {
      const title = (node.title || '').toLowerCase();
      const url = (node.url || '').toLowerCase();
      if (node.url) {
        if (title.includes(queryLower) || url.includes(queryLower)) {
          results.push(node);
        }
      } else if (Array.isArray(node.children)) {
        if (node.id !== '0' && node.id !== '1' && node.id !== '2' && node.id !== '3' && title.includes(queryLower)) {
          results.push(node);
        }
        searchTree(node.children, queryLower, results);
      }
    }
    return results;
  }

  // --- Bookmark Tree Logic ---
  async function fetchBookmarkTree() {
    if (hasChromeBookmarks()) {
      return new Promise((resolve) => {
        chrome.bookmarks.getTree((tree) => resolve(tree || []));
      });
    }
    return [];
  }

  function collectAllBookmarks(nodes, out = []) {
    for (const node of nodes || []) {
      if (node.url) {
        out.push(node);
      } else if (Array.isArray(node.children)) {
        collectAllBookmarks(node.children, out);
      }
    }
    return out;
  }

  function findNodeById(nodes, targetId) {
    for (const node of nodes || []) {
      if (node.id === targetId) return node;
      if (node.children) {
        const found = findNodeById(node.children, targetId);
        if (found) return found;
      }
    }
    return null;
  }

  function isDescendant(ancestorNode, possibleChildId) {
    if (!ancestorNode || !Array.isArray(ancestorNode.children)) return false;
    for (const child of ancestorNode.children) {
      if (child.id === possibleChildId || isDescendant(child, possibleChildId)) {
        return true;
      }
    }
    return false;
  }

  function isSystemRootFolder(nodeId) {
    return nodeId === '0' || nodeId === '1' || nodeId === '2' || nodeId === '3';
  }

  function getRootItems() {
    const root = bookmarkTree && bookmarkTree[0];
    if (!root || !root.children) return [];

    if (settings.bookmarkScope === 'bar') {
      const bar = root.children.find((c) => c.id === '1') || root.children[0];
      return (bar && bar.children) ? bar.children : [];
    }

    if (settings.bookmarkScope === 'folders') {
      return root.children.filter((c) => c.children && c.children.length > 0);
    }

    const merged = [];
    for (const container of root.children) {
      if (container.children && container.children.length > 0) {
        merged.push(...container.children);
      }
    }
    return merged;
  }

  function getCurrentItems() {
    if (searchQuery.trim().length > 0) {
      return searchTree(bookmarkTree, searchQuery.trim().toLowerCase());
    }

    if (navStack.length === 0) {
      return getRootItems();
    }

    while (navStack.length > 0) {
      const top = navStack[navStack.length - 1];
      const node = findNodeById(bookmarkTree, top.id);
      if (node && Array.isArray(node.children)) {
        top.title = node.title || t().untitledFolder;
        return node.children;
      }
      navStack.pop();
    }
    return getRootItems();
  }

  function collectFolderPreviewBookmarks(folderNode, limit = 4) {
    const picked = [];
    const queue = [...(folderNode.children || [])];
    const subfolders = [];
    for (const child of queue) {
      if (picked.length >= limit) break;
      if (child.url) {
        picked.push(child);
      } else if (Array.isArray(child.children)) {
        subfolders.push(child);
      }
    }
    while (picked.length < limit && subfolders.length > 0) {
      const sub = subfolders.shift();
      for (const child of sub.children || []) {
        if (picked.length >= limit) break;
        if (child.url) {
          picked.push(child);
        } else if (Array.isArray(child.children)) {
          subfolders.push(child);
        }
      }
    }
    return picked;
  }

  // --- Drag & Drop (Reorder, Move Into Folder, Move Out of Folder) ---
  function clearDropIndicators() {
    if (activeDropEl) {
      activeDropEl.classList.remove('drop-before', 'drop-after', 'drop-into', 'drop-out-active');
      activeDropEl = null;
      activeDropAction = null;
    }
    document.querySelectorAll('.drop-out-active').forEach((el) => {
      el.classList.remove('drop-out-active');
    });
  }

  function resetDragState() {
    clearDropIndicators();
    document.body.classList.remove('is-dragging');
    document.querySelectorAll('.tile.dragging').forEach((el) => el.classList.remove('dragging'));
    draggedNode = null;
  }

  function moveBookmark(id, destination) {
    if (!hasChromeBookmarks() || !chrome.bookmarks.move) return;
    chrome.bookmarks.move(id, destination, () => {
      if (chrome.runtime && chrome.runtime.lastError) {
        console.warn('Bookmark move failed:', chrome.runtime.lastError.message);
      }
    });
  }

  function getParentFolderIdForLevel(levelIndex) {
    if (levelIndex >= 0 && navStack[levelIndex]) {
      return navStack[levelIndex].id;
    }
    if (navStack.length > 0) {
      const firstFolder = findNodeById(bookmarkTree, navStack[0].id);
      if (firstFolder && firstFolder.parentId && firstFolder.parentId !== '0') {
        return firstFolder.parentId;
      }
    }
    return '1';
  }

  function attachTileDragHandlers(tileEl, node, isFolder) {
    const canDrag = searchQuery.trim().length === 0 && !isSystemRootFolder(node.id);
    tileEl.draggable = canDrag;

    if (canDrag) {
      tileEl.addEventListener('dragstart', (e) => {
        draggedNode = node;
        document.body.classList.add('is-dragging');
        tileEl.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', node.id);
      });

      tileEl.addEventListener('dragend', () => {
        resetDragState();
      });
    }

    tileEl.addEventListener('dragover', (e) => {
      if (!draggedNode || draggedNode.id === node.id) return;
      if (searchQuery.trim().length > 0) return;
      if (isDescendant(draggedNode, node.id)) return;

      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      const rect = tileEl.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);

      let nextAction;
      if (isFolder) {
        if (isSystemRootFolder(node.id)) {
          nextAction = 'into';
        } else if (ratio < 0.24) {
          nextAction = 'before';
        } else if (ratio > 0.76) {
          nextAction = 'after';
        } else {
          nextAction = 'into';
        }
      } else {
        nextAction = ratio < 0.5 ? 'before' : 'after';
      }

      if (activeDropEl !== tileEl || activeDropAction !== nextAction) {
        clearDropIndicators();
        activeDropEl = tileEl;
        activeDropAction = nextAction;
        tileEl.classList.add(`drop-${nextAction}`);
      }
    });

    tileEl.addEventListener('dragleave', (e) => {
      if (!tileEl.contains(e.relatedTarget) && activeDropEl === tileEl) {
        clearDropIndicators();
      }
    });

    tileEl.addEventListener('drop', (e) => {
      if (!draggedNode || draggedNode.id === node.id) return;
      if (searchQuery.trim().length > 0) return;
      if (isDescendant(draggedNode, node.id)) return;

      e.preventDefault();
      e.stopPropagation();

      const action = activeDropAction;
      const source = draggedNode;
      resetDragState();

      if (action === 'into' && isFolder) {
        if (source.parentId === node.id) return;
        moveBookmark(source.id, { parentId: node.id });
        return;
      }

      const targetParentId = node.parentId;
      if (!targetParentId || targetParentId === '0') return;
      const targetIndex = typeof node.index === 'number' ? node.index : 0;
      const rawSlot = action === 'after' ? targetIndex + 1 : targetIndex;

      if (source.parentId === targetParentId) {
        const sourceIndex = typeof source.index === 'number' ? source.index : 0;
        if (rawSlot === sourceIndex || rawSlot === sourceIndex + 1) return;
      }
      moveBookmark(source.id, { parentId: targetParentId, index: rawSlot });
    });
  }

  function attachDropOutHandler(el, targetFolderId) {
    el.addEventListener('dragover', (e) => {
      if (!draggedNode) return;
      if (draggedNode.id === targetFolderId || isDescendant(draggedNode, targetFolderId)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (activeDropEl !== el) {
        clearDropIndicators();
        activeDropEl = el;
        el.classList.add('drop-out-active');
      }
    });

    el.addEventListener('dragleave', (e) => {
      if (!el.contains(e.relatedTarget) && activeDropEl === el) {
        clearDropIndicators();
      }
    });

    el.addEventListener('drop', (e) => {
      if (!draggedNode) return;
      if (draggedNode.id === targetFolderId || isDescendant(draggedNode, targetFolderId)) return;
      e.preventDefault();
      e.stopPropagation();
      const source = draggedNode;
      resetDragState();
      if (source.parentId === targetFolderId) return;
      moveBookmark(source.id, { parentId: targetFolderId });
    });
  }

  // --- Fast Persistent Favicon Cache, Batched DB Writes & Pre-Decode Engine ---
  function getFaviconCacheKey(pageUrl) {
    try {
      const parsed = new URL(pageUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
    return pageUrl;
  }

  function isCacheEntryFresh(entry) {
    if (!entry || !entry.updatedAt) return false;
    const ttl = entry.status === 'ok' ? FAVICON_OK_TTL_MS : FAVICON_NONE_TTL_MS;
    return (Date.now() - entry.updatedAt) < ttl;
  }

  function queueFaviconDbWrite(entry) {
    pendingDbWrites.set(entry.key, entry);
    if (!dbFlushTimer) {
      dbFlushTimer = setTimeout(() => {
        dbFlushTimer = null;
        const batch = Array.from(pendingDbWrites.values());
        pendingDbWrites.clear();
        WallpaperDB.putFaviconsBatch(batch).catch(() => {});
      }, 250);
    }
  }

  // Pre-decode an image into Blink's memory cache so entering folders renders on frame 1
  function predecodeImageSrc(src) {
    if (!src || predecodedSrcs.has(src)) return;
    predecodedSrcs.add(src);
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  }

  function getChromeFaviconUrl(pageUrl, size = 64) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      const url = new URL(chrome.runtime.getURL('/_favicon/'));
      url.searchParams.set('pageUrl', pageUrl);
      url.searchParams.set('size', String(size));
      return url.toString();
    }
    return null;
  }

  function getImageSignature(img) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 16, 16);
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  function tryImageToDataUrl(img) {
    try {
      const size = Math.min(64, Math.max(img.naturalWidth || 32, img.naturalHeight || 32));
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  function ensureGlobeSignature() {
    if (defaultChromeGlobeSignature) return Promise.resolve(defaultChromeGlobeSignature);
    const probeUrl = getChromeFaviconUrl('https://__nonexistent_safari_startpage_probe__.invalid/', 64);
    if (!probeUrl) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const sig = getImageSignature(img);
        if (sig) {
          defaultChromeGlobeSignature = sig;
          try {
            localStorage.setItem(GLOBE_SIG_STORAGE_KEY, sig);
          } catch {
            // ignore
          }
        }
        resolve(sig);
      };
      img.onerror = () => resolve(null);
      img.src = probeUrl;
    });
  }

  function probeImage(src, type) {
    return new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };
      const timer = setTimeout(() => finish(null), 4000);

      img.onload = () => {
        if (img.naturalWidth === 0 || img.naturalHeight === 0) {
          finish(null);
          return;
        }
        if (type === 'chrome' && defaultChromeGlobeSignature) {
          const sig = getImageSignature(img);
          if (sig && sig === defaultChromeGlobeSignature) {
            finish(null);
            return;
          }
        }
        if (type === 'google' && img.naturalWidth <= 16 && img.naturalHeight <= 16) {
          finish(null);
          return;
        }
        const dataUrl = type === 'chrome' ? tryImageToDataUrl(img) : null;
        finish(dataUrl || src);
      };
      img.onerror = () => finish(null);
      img.src = src;
    });
  }

  function buildFaviconCandidates(pageUrl) {
    const list = [];
    const chromeUrl = getChromeFaviconUrl(pageUrl, 64);
    if (chromeUrl) {
      list.push({ src: chromeUrl, type: 'chrome' });
    }
    try {
      const parsed = new URL(pageUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        list.push({ src: `${parsed.origin}/favicon.ico`, type: 'direct' });
        list.push({
          src: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`,
          type: 'google'
        });
      }
    } catch {
      // non-http URL
    }
    return list;
  }

  function applyCacheEntryToTarget(target, entry) {
    const { container, imgClassName, node, createFallbackEl } = target;
    if (!container.isConnected) return;

    if (entry && entry.status === 'ok' && entry.src) {
      const existingImg = container.querySelector('img');
      if (existingImg && existingImg.src === entry.src) return;

      container.innerHTML = '';
      const img = document.createElement('img');
      img.className = imgClassName;
      img.alt = '';
      img.src = entry.src;
      img.addEventListener('error', () => {
        container.innerHTML = '';
        container.appendChild(createFallbackEl(node));
      });
      container.appendChild(img);
    } else {
      container.innerHTML = '';
      container.appendChild(createFallbackEl(node));
    }
  }

  function notifyTargets(key, entry) {
    const targets = activeDomTargets.get(key);
    if (!targets) return;
    for (const target of targets) {
      applyCacheEntryToTarget(target, entry);
    }
  }

  function resolveFaviconForBookmark(pageUrl) {
    const key = getFaviconCacheKey(pageUrl);
    const existing = faviconCache.get(key);
    if (isCacheEntryFresh(existing)) {
      if (existing.status === 'ok' && existing.src) {
        predecodeImageSrc(existing.src);
      }
      return Promise.resolve(existing);
    }
    if (inflightFavicons.has(key)) {
      return inflightFavicons.get(key);
    }

    const promise = (async () => {
      await ensureGlobeSignature();
      const candidates = buildFaviconCandidates(pageUrl);
      let resolvedSrc = null;
      for (const candidate of candidates) {
        const result = await probeImage(candidate.src, candidate.type);
        if (result) {
          resolvedSrc = result;
          break;
        }
      }

      const entry = {
        key,
        status: resolvedSrc ? 'ok' : 'none',
        src: resolvedSrc,
        updatedAt: Date.now()
      };
      faviconCache.set(key, entry);
      if (resolvedSrc) predecodeImageSrc(resolvedSrc);
      notifyTargets(key, entry);
      queueFaviconDbWrite(entry);
      return entry;
    })().finally(() => {
      inflightFavicons.delete(key);
    });

    inflightFavicons.set(key, promise);
    return promise;
  }

  // Eagerly preload & pre-decode ALL bookmark icons across the entire tree (including deep folders)
  async function warmAllBookmarksFavicons(tree) {
    const allBookmarks = collectAllBookmarks(tree);
    const seenKeys = new Set();
    const fetchQueue = [];

    for (const bm of allBookmarks) {
      const key = getFaviconCacheKey(bm.url);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const cached = faviconCache.get(key);
      if (isCacheEntryFresh(cached)) {
        // Pre-decode cached icons in memory so entering any folder is 0ms instant
        if (cached.status === 'ok' && cached.src) {
          predecodeImageSrc(cached.src);
        }
      } else {
        fetchQueue.push(bm.url);
      }
    }

    if (fetchQueue.length === 0) return;

    const concurrency = 12;
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, fetchQueue.length) }, async () => {
      while (cursor < fetchQueue.length) {
        const url = fetchQueue[cursor++];
        await resolveFaviconForBookmark(url);
      }
    });
    await Promise.all(workers);
  }

  // --- Icon Rendering ---
  function getDisplayLabel(node) {
    if (node.title && node.title.trim()) return node.title.trim();
    if (node.url) {
      try {
        return new URL(node.url).hostname.replace(/^www\./, '');
      } catch {
        return node.url;
      }
    }
    return t().untitled;
  }

  function getMonogramChar(node) {
    const label = getDisplayLabel(node);
    return Array.from(label)[0]?.toUpperCase() || '·';
  }

  function createMonogramEl(node) {
    const el = document.createElement('div');
    el.className = 'tile-monogram';
    el.textContent = getMonogramChar(node);
    return el;
  }

  function createMiniMonogramEl(node) {
    const el = document.createElement('span');
    el.className = 'folder-mini-monogram';
    el.textContent = getMonogramChar(node);
    return el;
  }

  function mountCachedFavicon(container, node, imgClassName, createFallbackEl) {
    const key = getFaviconCacheKey(node.url);
    const target = { container, imgClassName, node, createFallbackEl };

    if (!activeDomTargets.has(key)) {
      activeDomTargets.set(key, new Set());
    }
    activeDomTargets.get(key).add(target);

    const cached = faviconCache.get(key);
    if (cached) {
      if (cached.status === 'ok' && cached.src) {
        const img = document.createElement('img');
        img.className = imgClassName;
        img.alt = '';
        img.src = cached.src;
        img.addEventListener('error', () => {
          container.innerHTML = '';
          container.appendChild(createFallbackEl(node));
        });
        container.appendChild(img);
      } else {
        container.appendChild(createFallbackEl(node));
      }
      if (!isCacheEntryFresh(cached)) {
        resolveFaviconForBookmark(node.url);
      }
    } else {
      container.appendChild(createFallbackEl(node));
      resolveFaviconForBookmark(node.url);
    }
  }

  function createEmptyFolderSVG() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 32 26');
    svg.setAttribute('class', 'folder-empty-svg');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', 'M3 6.5A2.5 2.5 0 015.5 4h5.8a2.5 2.5 0 011.9.88l1.2 1.44a2.5 2.5 0 001.9.88H26.5A2.5 2.5 0 0129 9.7V20.5A2.5 2.5 0 0126.5 23h-21A2.5 2.5 0 013 20.5v-14z');
    svg.appendChild(path);
    return svg;
  }

  function createFolderMiniGrid(folderNode) {
    const previews = collectFolderPreviewBookmarks(folderNode, 4);
    if (previews.length === 0) {
      return createEmptyFolderSVG();
    }

    const miniGrid = document.createElement('div');
    miniGrid.className = 'folder-mini-grid';

    for (const bm of previews) {
      const cell = document.createElement('div');
      cell.className = 'folder-mini-cell';
      mountCachedFavicon(cell, bm, 'folder-mini-favicon', createMiniMonogramEl);
      miniGrid.appendChild(cell);
    }

    return miniGrid;
  }

  function createBookmarkTile(node) {
    const a = document.createElement('a');
    a.className = 'tile bookmark-tile';
    a.href = node.url;
    a.title = `${getDisplayLabel(node)}\n${node.url}`;

    const iconBox = document.createElement('div');
    iconBox.className = 'tile-icon';
    mountCachedFavicon(iconBox, node, 'tile-favicon', createMonogramEl);

    const label = document.createElement('span');
    label.className = 'tile-label';
    label.textContent = getDisplayLabel(node);

    a.append(iconBox, label);
    attachTileDragHandlers(a, node, false);
    return a;
  }

  function createFolderTile(node) {
    const btn = document.createElement('button');
    btn.className = 'tile folder-tile';
    btn.type = 'button';
    btn.title = getDisplayLabel(node);

    const iconBox = document.createElement('div');
    iconBox.className = 'tile-icon folder-icon';
    iconBox.appendChild(createFolderMiniGrid(node));

    const label = document.createElement('span');
    label.className = 'tile-label';
    label.textContent = getDisplayLabel(node);

    btn.append(iconBox, label);
    btn.addEventListener('click', () => {
      if (searchQuery.trim().length > 0) {
        searchQuery = '';
        searchInput.value = '';
        updateSearchClearBtn();
      }
      navStack.push({ id: node.id, title: getDisplayLabel(node) });
      renderView();
    });
    attachTileDragHandlers(btn, node, true);
    return btn;
  }

  function renderBreadcrumbs() {
    if (searchQuery.trim().length > 0 || navStack.length === 0) {
      folderNav.classList.add('hidden');
      return;
    }

    folderNav.classList.remove('hidden');
    breadcrumbsEl.innerHTML = '';

    const rootLi = document.createElement('li');
    const rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.className = 'crumb-btn';
    rootBtn.textContent = settings.bookmarkScope === 'bar' ? t().bookmarksBar : t().allBookmarks;
    rootBtn.addEventListener('click', () => {
      navStack = [];
      renderView();
    });
    attachDropOutHandler(rootBtn, getParentFolderIdForLevel(-1));
    rootLi.appendChild(rootBtn);
    breadcrumbsEl.appendChild(rootLi);

    navStack.forEach((crumb, idx) => {
      const li = document.createElement('li');
      const sep = document.createElement('span');
      sep.className = 'crumb-sep';
      sep.textContent = '›';
      li.appendChild(sep);

      if (idx === navStack.length - 1) {
        const current = document.createElement('span');
        current.className = 'crumb-current';
        current.textContent = crumb.title;
        li.appendChild(current);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'crumb-btn';
        btn.textContent = crumb.title;
        btn.addEventListener('click', () => {
          navStack = navStack.slice(0, idx + 1);
          renderView();
        });
        attachDropOutHandler(btn, crumb.id);
        li.appendChild(btn);
      }
      breadcrumbsEl.appendChild(li);
    });
  }

  function renderView() {
    activeDomTargets.clear();
    renderBreadcrumbs();
    const isSearching = searchQuery.trim().length > 0;
    const items = getCurrentItems();

    if (isSearching) {
      searchStatusEl.classList.remove('hidden');
      searchStatusEl.textContent = t().searchResults(searchQuery.trim(), items.length);
    } else {
      searchStatusEl.classList.add('hidden');
    }

    gridEl.innerHTML = '';

    if (!items || items.length === 0) {
      gridEl.classList.add('hidden');
      emptyStateEl.classList.remove('hidden');
      if (isSearching) {
        emptyTextEl.textContent = t().emptySearch;
      } else {
        emptyTextEl.textContent = navStack.length > 0 ? t().emptyFolder : t().emptyRoot;
      }
      return;
    }

    gridEl.classList.remove('hidden');
    emptyStateEl.classList.add('hidden');

    const frag = document.createDocumentFragment();
    for (const item of items) {
      if (item.url) {
        frag.appendChild(createBookmarkTile(item));
      } else if (Array.isArray(item.children)) {
        frag.appendChild(createFolderTile(item));
      }
    }
    gridEl.appendChild(frag);
  }

  async function refreshBookmarks() {
    bookmarkTree = await fetchBookmarkTree();
    renderView();
    warmAllBookmarksFavicons(bookmarkTree);
  }

  // --- Wallpaper Upload (stored as Blob for instant ObjectURL loading) ---
  async function handleWallpaperFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    revokeWallpaperUrl();
    const tempUrl = URL.createObjectURL(file);
    const luminance = await computeImageLuminanceFromSrc(tempUrl);
    wallpaperObjectUrl = tempUrl;
    wallpaperRecord = { blob: file, luminance, name: file.name, updatedAt: Date.now() };
    try {
      await WallpaperDB.saveWallpaper(wallpaperRecord);
    } catch (err) {
      console.error('Failed to save wallpaper to IndexedDB:', err);
    }
    settings.bgMode = 'wallpaper';
    await saveSettings();
    syncSettingsUI();
    applyBackgroundAndTheme();
  }

  // --- Event Listeners ---
  backBtn.addEventListener('dragover', (e) => {
    if (!draggedNode || navStack.length === 0) return;
    const targetParentId = getParentFolderIdForLevel(navStack.length - 2);
    if (draggedNode.id === targetParentId || isDescendant(draggedNode, targetParentId)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (activeDropEl !== backBtn) {
      clearDropIndicators();
      activeDropEl = backBtn;
      backBtn.classList.add('drop-out-active');
    }
  });

  backBtn.addEventListener('dragleave', (e) => {
    if (!backBtn.contains(e.relatedTarget) && activeDropEl === backBtn) {
      clearDropIndicators();
    }
  });

  backBtn.addEventListener('drop', (e) => {
    if (!draggedNode || navStack.length === 0) return;
    const targetParentId = getParentFolderIdForLevel(navStack.length - 2);
    if (draggedNode.id === targetParentId || isDescendant(draggedNode, targetParentId)) return;
    e.preventDefault();
    e.stopPropagation();
    const source = draggedNode;
    resetDragState();
    if (source.parentId === targetParentId) return;
    moveBookmark(source.id, { parentId: targetParentId });
  });

  const handleSystemThemeChange = () => {
    applyBackgroundAndTheme();
  };
  if (typeof systemDarkQuery.addEventListener === 'function') {
    systemDarkQuery.addEventListener('change', handleSystemThemeChange);
  } else if (typeof systemDarkQuery.addListener === 'function') {
    systemDarkQuery.addListener(handleSystemThemeChange);
  }

  stageEl.addEventListener('scroll', () => {
    if (stageEl.scrollTop > 12) {
      setSearchBarVisible(true);
    }
  }, { passive: true });

  window.addEventListener('wheel', (e) => {
    if (customizePanel.contains(e.target)) return;
    if (e.deltaY > 10) {
      setSearchBarVisible(true);
    } else if (e.deltaY < -10 && stageEl.scrollTop === 0 && searchQuery.trim().length === 0 && document.activeElement !== searchInput) {
      setSearchBarVisible(false);
    }
  }, { passive: true });

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    updateSearchClearBtn();
    renderView();
  });

  searchClearBtn.addEventListener('click', () => {
    searchQuery = '';
    searchInput.value = '';
    updateSearchClearBtn();
    renderView();
    searchInput.focus();
  });

  function togglePanel(forceOpen) {
    const isHidden = customizePanel.classList.contains('hidden');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : isHidden;
    customizePanel.classList.toggle('hidden', !shouldOpen);
    customizeBtn.setAttribute('aria-expanded', String(shouldOpen));
  }

  customizeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePanel();
  });

  closePanelBtn.addEventListener('click', () => togglePanel(false));

  document.addEventListener('click', (e) => {
    if (!customizePanel.classList.contains('hidden') &&
        !customizePanel.contains(e.target) &&
        !customizeBtn.contains(e.target)) {
      togglePanel(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!customizePanel.classList.contains('hidden')) {
        togglePanel(false);
      } else if (searchQuery.length > 0) {
        searchQuery = '';
        searchInput.value = '';
        updateSearchClearBtn();
        renderView();
      } else if (navStack.length > 0) {
        navStack.pop();
        renderView();
      } else if (searchBarVisible) {
        setSearchBarVisible(false);
      }
    }
  });

  backBtn.addEventListener('click', () => {
    if (navStack.length > 0) {
      navStack.pop();
      renderView();
    }
  });

  modeSolidBtn.addEventListener('click', async () => {
    settings.bgMode = 'solid';
    await saveSettings();
    syncSettingsUI();
    applyBackgroundAndTheme();
  });

  modeWallpaperBtn.addEventListener('click', async () => {
    settings.bgMode = 'wallpaper';
    await saveSettings();
    syncSettingsUI();
    applyBackgroundAndTheme();
  });

  swatchGrid.addEventListener('click', async (e) => {
    const btn = e.target.closest('.swatch[data-color]');
    if (!btn) return;
    settings.bgColor = btn.dataset.color;
    settings.bgMode = 'solid';
    await saveSettings();
    syncSettingsUI();
    applyBackgroundAndTheme();
  });

  customColorInput.addEventListener('input', async (e) => {
    settings.bgColor = e.target.value;
    settings.bgMode = 'solid';
    syncSettingsUI();
    applyBackgroundAndTheme();
    await saveSettings();
  });

  dropzone.addEventListener('click', (e) => {
    if (e.target.closest('.mini-btn')) return;
    fileInput.click();
  });

  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('drag-over');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleWallpaperFile(file);
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleWallpaperFile(file);
    fileInput.value = '';
  });

  changeWallpaperBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  removeWallpaperBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    revokeWallpaperUrl();
    wallpaperRecord = null;
    try {
      await WallpaperDB.deleteWallpaper();
    } catch {
      // ignore
    }
    settings.bgMode = 'solid';
    await saveSettings();
    syncSettingsUI();
    applyBackgroundAndTheme();
  });

  dimSlider.addEventListener('input', async (e) => {
    settings.wallpaperDim = Number(e.target.value);
    dimValue.textContent = `${settings.wallpaperDim}%`;
    applyBackgroundAndTheme();
    await saveSettings();
  });

  fitBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      settings.wallpaperFit = btn.dataset.fit;
      await saveSettings();
      syncSettingsUI();
      applyBackgroundAndTheme();
    });
  });

  scopeSelect.addEventListener('change', async (e) => {
    settings.bookmarkScope = e.target.value;
    navStack = [];
    await saveSettings();
    renderView();
  });

  themeBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      settings.themePref = btn.dataset.themePref;
      await saveSettings();
      syncSettingsUI();
      applyBackgroundAndTheme();
    });
  });

  langBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      settings.lang = btn.dataset.lang;
      await saveSettings();
      syncSettingsUI();
      renderView();
    });
  });

  function registerBookmarkListeners() {
    if (!hasChromeBookmarks()) return;
    const onChange = () => refreshBookmarks();
    chrome.bookmarks.onCreated.addListener(onChange);
    chrome.bookmarks.onRemoved.addListener(onChange);
    chrome.bookmarks.onChanged.addListener(onChange);
    chrome.bookmarks.onMoved.addListener(onChange);
    if (chrome.bookmarks.onImportEnded) {
      chrome.bookmarks.onImportEnded.addListener(onChange);
    }
  }

  // --- High-Speed Parallel Bootstrap ---
  async function init() {
    // Apply cached UI language immediately (0ms)
    applyLanguage();

    // Launch ALL startup I/O concurrently at t=0ms
    const [loadedSettings, dbBundle, tree] = await Promise.all([
      loadSettings(),
      WallpaperDB.getInitialBundle().catch(() => ({ wallpaper: null, favicons: [] })),
      fetchBookmarkTree()
    ]);

    settings = loadedSettings;
    wallpaperRecord = dbBundle.wallpaper;
    for (const entry of dbBundle.favicons) {
      if (entry && entry.key) {
        faviconCache.set(entry.key, entry);
      }
    }
    bookmarkTree = tree;

    // Render background & bookmark grid immediately in one synchronized frame
    syncSettingsUI();
    applyBackgroundAndTheme();
    renderView();
    requestAnimationFrame(() => htmlEl.classList.add('ready'));

    // Eagerly pre-decode and prefetch ALL folder & subfolder icons in the background
    warmAllBookmarksFavicons(bookmarkTree);
    registerBookmarkListeners();
  }

  init();
})();
