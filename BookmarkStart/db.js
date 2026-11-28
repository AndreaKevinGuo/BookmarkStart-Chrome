// Optimized IndexedDB helper with single-transaction startup bundle and batched favicon writes
const WallpaperDB = (() => {
  const DB_NAME = 'SafariStartPageDB';
  const DB_VERSION = 2;
  const ASSETS_STORE = 'assets';
  const FAVICONS_STORE = 'favicons';
  const WALLPAPER_KEY = 'custom_wallpaper';

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(ASSETS_STORE)) {
          db.createObjectStore(ASSETS_STORE);
        }
        if (!db.objectStoreNames.contains(FAVICONS_STORE)) {
          db.createObjectStore(FAVICONS_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
    return dbPromise;
  }

  // Read wallpaper + all cached favicons in ONE single IndexedDB transaction for fast startup
  async function getInitialBundle() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([ASSETS_STORE, FAVICONS_STORE], 'readonly');
      const wpReq = tx.objectStore(ASSETS_STORE).get(WALLPAPER_KEY);
      const favReq = tx.objectStore(FAVICONS_STORE).getAll();
      tx.oncomplete = () => resolve({
        wallpaper: wpReq.result || null,
        favicons: favReq.result || []
      });
      tx.onerror = () => reject(tx.error);
    });
  }

  async function saveWallpaper(record) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readwrite');
      tx.objectStore(ASSETS_STORE).put(record, WALLPAPER_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function deleteWallpaper() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE, 'readwrite');
      tx.objectStore(ASSETS_STORE).delete(WALLPAPER_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function putFaviconsBatch(entries) {
    if (!entries || entries.length === 0) return;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(FAVICONS_STORE, 'readwrite');
      const store = tx.objectStore(FAVICONS_STORE);
      for (const entry of entries) {
        store.put(entry);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    getInitialBundle,
    saveWallpaper,
    deleteWallpaper,
    putFaviconsBatch
  };
})();
