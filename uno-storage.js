/* ==========================================================================
   UNO 2-LAYER PERSISTENCE (localStorage + IndexedDB Mirror)
   Protects against iOS Safari 7-day storage eviction & preserves drafts/games
   Exposes window.UnoStorage
   ========================================================================== */

(function (global) {
  'use strict';

  const LS_KEY = 'uno_boardgame_state_v1';
  const IDB_NAME = 'uno_boardgame_idb_v1';
  const IDB_STORE = 'kv';
  const IDB_KEY = 'app_state';

  const AVATARS = [
    'av-01', 'av-02', 'av-03', 'av-04', 'av-05', 'av-06', 'av-07', 'av-08',
    'dog-ngao-husky-bom', 'dog-ngao-corgi-tennis', 'dog-ngao-pug-no-nao',
  ];

  function normalizeAv(val) {
    if (global.UnoAvatars && typeof global.UnoAvatars.normalizeAvatarId === 'function') {
      return global.UnoAvatars.normalizeAvatarId(val);
    }
    return AVATARS.includes(val) ? val : 'av-01';
  }

  function defaultState() {
    return {
      _savedAt: 0,
      profile: {
        name: 'Bạn',
        avatar: 'av-01',
        soundEnabled: true,
        vfxIntensity: 'full',
      },
      stats: {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        currentStreak: 0,
        bestStreak: 0,
        unoCatches: 0,
        maxStack: 0,
        recentMatches: [],
      },
      savedOfflineGame: null,
      onlineSession: null,
    };
  }

  function mergeDefaults(raw) {
    const def = defaultState();
    if (!raw || typeof raw !== 'object') return def;
    return {
      _savedAt: Number(raw._savedAt) || 0,
      profile: {
        name: String(raw.profile?.name || def.profile.name).trim().slice(0, 20) || 'Bạn',
        avatar: normalizeAv(raw.profile?.avatar),
        soundEnabled: raw.profile?.soundEnabled !== false,
        vfxIntensity: raw.profile?.vfxIntensity === 'lite' ? 'lite' : 'full',
      },
      stats: {
        gamesPlayed: Math.max(0, Number(raw.stats?.gamesPlayed) || 0),
        wins: Math.max(0, Number(raw.stats?.wins) || 0),
        losses: Math.max(0, Number(raw.stats?.losses) || 0),
        currentStreak: Math.max(0, Number(raw.stats?.currentStreak) || 0),
        bestStreak: Math.max(0, Number(raw.stats?.bestStreak) || 0),
        unoCatches: Math.max(0, Number(raw.stats?.unoCatches) || 0),
        maxStack: Math.max(0, Number(raw.stats?.maxStack) || 0),
        recentMatches: Array.isArray(raw.stats?.recentMatches)
          ? raw.stats.recentMatches.slice(0, 15)
          : [],
      },
      savedOfflineGame: raw.savedOfflineGame && typeof raw.savedOfflineGame === 'object'
        ? raw.savedOfflineGame
        : null,
      onlineSession: raw.onlineSession && typeof raw.onlineSession === 'object'
        ? raw.onlineSession
        : null,
    };
  }

  let cache = loadFromLocalStorage();

  function loadFromLocalStorage() {
    try {
      const txt = global.localStorage && global.localStorage.getItem(LS_KEY);
      if (!txt) return defaultState();
      return mergeDefaults(JSON.parse(txt));
    } catch (_) {
      return defaultState();
    }
  }

  function openIDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) return reject(new Error('No IndexedDB'));
      const req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function writeIDB(payload) {
    try {
      const db = await openIDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_) {
      // Silently ignore when private browsing blocks IDB
    }
  }

  async function readIDB() {
    try {
      const db = await openIDB();
      const val = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return val || null;
    } catch (_) {
      return null;
    }
  }

  function save(nextState) {
    cache = mergeDefaults(nextState);
    cache._savedAt = Date.now();
    try {
      global.localStorage && global.localStorage.setItem(LS_KEY, JSON.stringify(cache));
    } catch (_) {}
    writeIDB(cache);
    return cache;
  }

  function get() {
    return cache;
  }

  function updateProfile(partial) {
    return save({
      ...cache,
      profile: { ...cache.profile, ...(partial || {}) },
    });
  }

  function saveOfflineGame(gameState) {
    return save({
      ...cache,
      savedOfflineGame: gameState || null,
    });
  }

  function saveOnlineSession(session) {
    return save({
      ...cache,
      onlineSession: session || null,
    });
  }

  function recordMatchResult({ won, mode, winnerName, points, playersCount, maxStack, catches }) {
    const s = { ...cache.stats };
    s.gamesPlayed += 1;
    if (won) {
      s.wins += 1;
      s.currentStreak += 1;
      if (s.currentStreak > s.bestStreak) s.bestStreak = s.currentStreak;
    } else {
      s.losses += 1;
      s.currentStreak = 0;
    }
    if (catches) s.unoCatches += catches;
    if (maxStack && maxStack > s.maxStack) s.maxStack = maxStack;
    s.recentMatches = [
      {
        at: Date.now(),
        won: !!won,
        mode: mode || 'solo',
        winnerName: String(winnerName || '').slice(0, 20),
        points: Number(points) || 0,
        playersCount: Number(playersCount) || 2,
      },
      ...(s.recentMatches || []),
    ].slice(0, 15);
    return save({ ...cache, stats: s });
  }

  /**
   * Called on DOMContentLoaded: recovers newer state from IndexedDB if Safari cleared localStorage.
   */
  async function hydrateFromIDBIfNeeded(onHydrated) {
    const idbData = await readIDB();
    if (idbData && typeof idbData === 'object' && (Number(idbData._savedAt) || 0) > (cache._savedAt || 0)) {
      cache = mergeDefaults(idbData);
      try {
        global.localStorage && global.localStorage.setItem(LS_KEY, JSON.stringify(cache));
      } catch (_) {}
      if (typeof onHydrated === 'function') onHydrated(cache);
      return true;
    }
    return false;
  }

  global.UnoStorage = {
    AVATARS,
    get,
    save,
    updateProfile,
    saveOfflineGame,
    saveOnlineSession,
    recordMatchResult,
    hydrateFromIDBIfNeeded,
  };
})(window);
