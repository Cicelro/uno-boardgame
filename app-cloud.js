/* ==========================================================================
   UNO ONLINE CLOUD MODULE — Firebase v11 ES Module (Spark 100% Free)
   Bridges with Classic UI scripts via window.__cloud & window.__app
   - Private hands subcollection (/uno_rooms/{roomId}/hands/{uid})
   - Host-only private deck (/uno_rooms/{roomId}/private/deck)
   - Guest action queue (/uno_rooms/{roomId}/actions/{actionId})
   - Tamper-proof Stale-Host Migration + AFK Auto-Bot Takeover & Reclaim
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  runTransaction,
  writeBatch,
  query,
  orderBy,
  limit,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAGUTMviq0jpmlmPCZA35FJu5iaim2fxqo',
  authDomain: 'iron-cycle-341904.firebaseapp.com',
  databaseURL: 'https://iron-cycle-341904-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'iron-cycle-341904',
  storageBucket: 'iron-cycle-341904.firebasestorage.app',
  messagingSenderId: '518653031218',
  appId: '1:518653031218:web:55045a49a786b947815d2b',
  measurementId: 'G-K8C85KHKJG',
};

// Keep Firestore's six-character document IDs. A digit is a short-lived lobby
// lookup, while invitations and saved sessions always identify the exact room.
const WINDOW_MS = 30 * 60 * 1000;
const codeWindow = () => Math.floor(Date.now() / WINDOW_MS);
function roomKeys(digit, slot = codeWindow()) {
  return [slot, slot - 1].map(n => '0' + n.toString(36).toUpperCase().padStart(4, '0') + digit);
}
function displayCode(id) {
  return /^0[A-Z0-9]{4}[0-9]$/.test(id) ? id.slice(-1) : id;
}
const BOT_FALLBACK_NAMES = ['Mèo Ngơ', 'Cáo Tinh Ranh', 'Cú Thần Tốc', 'Corgi Ngáo', 'Husky Bom'];
const BOT_FALLBACK_AVATARS = ['bot-meo-ngo', 'bot-cao-tinh-ranh', 'bot-cu-than-toc', 'dog-ngao-corgi-tennis', 'dog-ngao-husky-bom'];

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUid = null;
let authResolve = null;
const authReady = new Promise((res) => { authResolve = res; });

let syncStatus = navigator.onLine ? 'syncing' : 'offline';
let activeRoomId = null;
let lastRoomDoc = null;
let lastPublicState = null;
let myPrivateHand = [];
let hostFullState = null; // Full UnoEngine state maintained by current Host
let unsubRoom = null;
let unsubHand = null;
let unsubActions = null;
let hostHeartbeatTimer = null;
let guestWatchdogTimer = null;
let hostTickTimer = null;
let hostAutoDoubleTimer = null;
let clientSeq = 0;
let intentChain = Promise.resolve();
let roomEpoch = 0;
let updateFrame = null;
let renderedRoom = null;
let renderedHand = null;
let hostWriteChain = Promise.resolve();
const processedActionIds = new Set();
const pendingBeforeAuth = [];

function notifyLed(status) {
  syncStatus = navigator.onLine === false ? 'offline' : status;
  if (window.__app && typeof window.__app.onSyncStatus === 'function') {
    window.__app.onSyncStatus(syncStatus);
  }
}

window.addEventListener('online', () => notifyLed(activeRoomId ? 'synced' : 'synced'));
window.addEventListener('offline', () => notifyLed('offline'));

// Sign in anonymously immediately
onAuthStateChanged(auth, (user) => {
  if (user) {
    currentUid = user.uid;
    if (authResolve) {
      authResolve(user.uid);
      authResolve = null;
    }
    notifyLed('synced');
    flushPendingQueue();
  }
});

signInAnonymously(auth).catch((err) => {
  console.error('[UNO Cloud] Anonymous Auth failed:', err);
  notifyLed('offline');
});

async function flushPendingQueue() {
  while (pendingBeforeAuth.length > 0) {
    const task = pendingBeforeAuth.shift();
    try {
      const result = await task.fn();
      task.resolve(result);
    } catch (e) {
      task.reject(e);
    }
  }
}

function runAfterAuth(fn) {
  if (currentUid) return fn();
  return new Promise((resolve, reject) => {
    pendingBeforeAuth.push({ fn, resolve, reject });
    authReady.then(() => flushPendingQueue());
  });
}

function safeNow(prevTs) {
  return Math.max(Date.now(), (Number(prevTs) || 0) + 1);
}

function cleanName(name) {
  return String(name || 'Người chơi').trim().slice(0, 20) || 'Người chơi';
}

function cleanAvatar(av) {
  if (window.UnoAvatars && typeof window.UnoAvatars.normalizeAvatarId === 'function') {
    return window.UnoAvatars.normalizeAvatarId(av);
  }
  return String(av || 'av-01').trim().slice(0, 32) || 'av-01';
}

function clampInt(val, min, max, fallback) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

// Coalesce public room and private hand snapshots before touching the DOM.
function emitUpdate() {
  if (updateFrame !== null) return;
  updateFrame = requestAnimationFrame(() => {
    updateFrame = null;
    if (!lastRoomDoc) return;
    const prev = renderedRoom;
    const handKey = JSON.stringify(myPrivateHand.map(card => card.id));
    if (prev && prev.publicStateJson === lastRoomDoc.publicStateJson &&
        prev.hostUid === lastRoomDoc.hostUid && prev.maxPlayers === lastRoomDoc.maxPlayers &&
        prev.status === lastRoomDoc.status && renderedHand === handKey) return;
    renderedRoom = lastRoomDoc;
    renderedHand = handKey;
    publishRoom();
  });
}

function publishRoom() {
  if (!window.__app || typeof window.__app.onOnlineRoomUpdate !== 'function') return;
  window.__app.onOnlineRoomUpdate({
    roomId: activeRoomId,
    uid: currentUid,
    roomDoc: lastRoomDoc,
    publicState: lastPublicState,
    myHand: myPrivateHand,
    isHost: !!(lastRoomDoc && currentUid && lastRoomDoc.hostUid === currentUid),
  });
}

function stopRoomListeners() {
  roomEpoch++;
  intentChain = Promise.resolve();
  if (updateFrame !== null) cancelAnimationFrame(updateFrame);
  updateFrame = renderedRoom = renderedHand = null;
  if (unsubRoom) { unsubRoom(); unsubRoom = null; }
  if (unsubHand) { unsubHand(); unsubHand = null; }
  if (unsubActions) { unsubActions(); unsubActions = null; }
  clearInterval(hostHeartbeatTimer); hostHeartbeatTimer = null;
  clearInterval(guestWatchdogTimer); guestWatchdogTimer = null;
  clearTimeout(hostTickTimer); hostTickTimer = null;
  clearTimeout(hostAutoDoubleTimer); hostAutoDoubleTimer = null;
  activeRoomId = null;
  lastRoomDoc = null;
  lastPublicState = null;
  myPrivateHand = [];
  hostFullState = null;
  processedActionIds.clear();
}

/* --------------------------------------------------------------------------
   Build Public Projection (strips hands & drawPile completely!)
   -------------------------------------------------------------------------- */
function buildPublicStateFromEngine(engineState, existingLastEmote, lobbyPlayers, existingLastChat, existingChats) {
  if (!engineState) {
    return {
      phase: 'lobby',
      players: lobbyPlayers || [],
      settings: window.UnoEngine.defaultSettings({ turnTimerSec: 30 }),
      lastEvents: [],
      lastEmote: existingLastEmote || null,
      lastChat: existingLastChat || null,
      recentChats: existingChats || [],
    };
  }
  const topDiscard = engineState.discardPile[engineState.discardPile.length - 1] || null;
  return {
    id: engineState.id,
    mode: 'online',
    phase: engineState.phase,
    roundNumber: engineState.roundNumber,
    settings: engineState.settings,
    players: engineState.players.map((p) => ({
      id: p.id,
      name: cleanName(p.name),
      avatar: cleanAvatar(p.avatar),
      isBot: !!p.isBot,
      botLevel: p.botLevel || 'easy',
      afkBot: !!p.afkBot,
      score: Number(p.score) || 0,
      cardCount: Array.isArray(p.hand) ? p.hand.length : 0,
      unoArmed: !!p.unoArmed,
      unoCalled: !!p.unoCalled,
      unoVulnerable: !!p.unoVulnerable,
      lastSeenAt: Number(p.lastSeenAt) || Date.now(),
    })),
    topDiscard,
    discardCount: engineState.discardPile.length,
    drawCount: engineState.drawPile.length,
    activeColor: engineState.activeColor,
    direction: engineState.direction,
    currentTurn: engineState.currentTurn,
    pendingDraw: engineState.pendingDraw,
    pendingDrawType: engineState.pendingDrawType,
    pendingFirstWild: !!engineState.pendingFirstWild,
    drawnCardPrompt: engineState.drawnCardPrompt || null,
    roundWinnerId: engineState.roundWinnerId || null,
    matchWinnerId: engineState.matchWinnerId || null,
    lastRoundSummary: engineState.lastRoundSummary || null,
    maxStackThisMatch: engineState.maxStackThisMatch || 0,
    unoCatchesThisMatch: engineState.unoCatchesThisMatch || 0,
    turnStartedAt: engineState.turnStartedAt || Date.now(),
    lastEvents: (engineState.events || []).slice(-6),
    lastEmote: existingLastEmote || null,
    lastChat: existingLastChat || null,
    recentChats: existingChats || [],
  };
}

/* --------------------------------------------------------------------------
   Host Atomic Commit: Room Public Doc + Private Deck + All Human Hands
   -------------------------------------------------------------------------- */
async function hostCommitState(roomId, nextStatus, engineState, lobbyPublicOverride, nextParticipantsOverride, extraEmote, extraChat) {
  const run = async () => {
    if (!currentUid || activeRoomId !== roomId || lastRoomDoc?.hostUid !== currentUid) return;
    notifyLed('syncing');

    const now = safeNow(Math.max(Number(lastRoomDoc.updatedAt) || 0, Number(lastRoomDoc.hostHeartbeatAt) || 0));
    const nextVersion = (Number(lastRoomDoc.version) || 1) + 1;
    const participantUids = nextParticipantsOverride || lastRoomDoc.participantUids;
    const prevChats = Array.isArray(lastPublicState?.recentChats) ? lastPublicState.recentChats : [];
    const nextChats = extraChat ? [...prevChats, extraChat].slice(-20) : prevChats;
    const socialUpdate = extraChat || extraEmote ? {
      ...lastPublicState,
      lastChat: extraChat ?? lastPublicState.lastChat ?? null,
      lastEmote: extraEmote ?? lastPublicState.lastEmote ?? null,
      recentChats: nextChats,
    } : null;
    const pub = socialUpdate || lobbyPublicOverride || buildPublicStateFromEngine(
      engineState,
      extraEmote !== undefined ? extraEmote : (lastPublicState && lastPublicState.lastEmote),
      null,
      extraChat !== undefined ? extraChat : (lastPublicState && lastPublicState.lastChat),
      nextChats
    );
    const botCount = pub.players.filter((p) => p.isBot).length;
    const maxPlayers = clampInt(lastRoomDoc.maxPlayers, 2, 6, 4);
    const safeBotCount = clampInt(botCount, 0, Math.max(0, maxPlayers - participantUids.length), 0);
    const nextHeartbeat = Math.max(now, Number(lastRoomDoc.hostHeartbeatAt) || 0);

    const batch = writeBatch(db);
    const roomRef = doc(db, 'uno_rooms', roomId);
    const publicStateJson = JSON.stringify(pub).slice(0, 118000);

    batch.update(roomRef, {
      hostUid: currentUid,
      participantUids,
      status: nextStatus,
      maxPlayers,
      botCount: safeBotCount,
      version: nextVersion,
      updatedAt: now,
      hostHeartbeatAt: nextHeartbeat,
      lastActorUid: currentUid,
      publicStateJson,
    });

    if (engineState) {
      // Write host-only private deck & bot hands
      const deckRef = doc(db, 'uno_rooms', roomId, 'private', 'deck');
      const botHands = {};
      for (const p of engineState.players) {
        if (p.isBot) botHands[p.id] = p.hand;
      }
      batch.set(deckRef, {
        version: nextVersion,
        updatedAt: now,
        drawPileJson: JSON.stringify(engineState.drawPile).slice(0, 39000),
        secretStateJson: JSON.stringify({
          discardPile: engineState.discardPile,
          botHands,
        }).slice(0, 59000),
      });

      // Write each human player's private hand doc (locked to that uid + host)
      for (const p of engineState.players) {
        if (!p.isBot && participantUids.includes(p.id)) {
          const handRef = doc(db, 'uno_rooms', roomId, 'hands', p.id);
          batch.set(handRef, {
            uid: p.id,
            version: nextVersion,
            updatedAt: now,
            handJson: JSON.stringify(p.hand).slice(0, 29000),
          });
        }
      }
    }

    const epoch = roomEpoch;
    await batch.commit();
    if (epoch !== roomEpoch || lastRoomDoc?.hostUid !== currentUid || lastRoomDoc.version > nextVersion) return;

    // Advance local snapshot immediately so rapid back-to-back host commits never reuse version
    lastRoomDoc = {
      ...lastRoomDoc,
      hostUid: currentUid,
      participantUids,
      status: nextStatus,
      maxPlayers,
      botCount: safeBotCount,
      version: nextVersion,
      updatedAt: now,
      hostHeartbeatAt: nextHeartbeat,
      lastActorUid: currentUid,
      publicStateJson,
    };
    lastPublicState = pub;

    if (engineState) {
      hostFullState = engineState;
      const me = engineState.players.find((p) => p.id === currentUid);
      if (me) myPrivateHand = me.hand;
    }
    notifyLed('synced');
  };

  hostWriteChain = hostWriteChain.then(run, run);
  return hostWriteChain;
}

/* --------------------------------------------------------------------------
   Host Recovery after Host Migration (rebuilds full UnoEngine state from Firestore)
   -------------------------------------------------------------------------- */
async function hydrateHostFullState(roomId, pub) {
  if (!pub || pub.phase === 'lobby') {
    hostFullState = null;
    return null;
  }
  const deckSnap = await getDoc(doc(db, 'uno_rooms', roomId, 'private', 'deck'));
  if (!deckSnap.exists()) return null;
  const deckData = deckSnap.data();
  const drawPile = JSON.parse(deckData.drawPileJson || '[]');
  const secret = JSON.parse(deckData.secretStateJson || '{}');
  const handsSnap = await getDocs(collection(db, 'uno_rooms', roomId, 'hands'));
  const humanHands = {};
  handsSnap.forEach((d) => {
    const data = d.data();
    if (data && data.uid) humanHands[data.uid] = JSON.parse(data.handJson || '[]');
  });

  const players = pub.players.map((p) => ({
    ...p,
    hand: p.isBot ? (secret.botHands?.[p.id] || []) : (humanHands[p.id] || []),
  }));

  hostFullState = {
    id: pub.id || `uno-${roomId}`,
    mode: 'online',
    roundNumber: pub.roundNumber || 1,
    settings: pub.settings,
    players,
    drawPile,
    discardPile: secret.discardPile || (pub.topDiscard ? [pub.topDiscard] : []),
    activeColor: pub.activeColor,
    direction: pub.direction,
    currentTurn: pub.currentTurn,
    pendingDraw: pub.pendingDraw || 0,
    pendingDrawType: pub.pendingDrawType || null,
    pendingFirstWild: !!pub.pendingFirstWild,
    drawnCardPrompt: pub.drawnCardPrompt || null,
    phase: pub.phase,
    roundWinnerId: pub.roundWinnerId || null,
    matchWinnerId: pub.matchWinnerId || null,
    lastRoundSummary: pub.lastRoundSummary || null,
    maxStackThisMatch: pub.maxStackThisMatch || 0,
    unoCatchesThisMatch: pub.unoCatchesThisMatch || 0,
    turnStartedAt: pub.turnStartedAt || Date.now(),
    events: pub.lastEvents || [],
  };
  return hostFullState;
}

/* --------------------------------------------------------------------------
   Host Action Processor (processes guest intents from /actions subcollection)
   -------------------------------------------------------------------------- */
// Serialize intent evaluation as well as commits. Each intent sees the previous result.
function enqueueIntent(roomId, actor, kind, payload, actionId) {
  const epoch = roomEpoch;
  const run = async () => {
    if (epoch !== roomEpoch || roomId !== activeRoomId || lastRoomDoc?.hostUid !== currentUid) return;
    await applyOnlineIntent(roomId, actor, kind, payload);
    if (actionId) deleteDoc(doc(db, 'uno_rooms', roomId, 'actions', actionId)).catch(() => {});
  };
  const result = intentChain.then(run);
  intentChain = result.catch(err => {
    if (epoch === roomEpoch && actionId) processedActionIds.delete(actionId);
    console.error('[UNO Cloud] Intent failed:', err);
  });
  return result;
}

function processActionQueue(roomId, snap) {
  if (roomId !== activeRoomId || lastRoomDoc?.hostUid !== currentUid) return;
  for (const d of snap.docs) {
    if (processedActionIds.has(d.id)) continue;
    processedActionIds.add(d.id);
    const act = d.data();
    let payload = {};
    try { payload = JSON.parse(act.payloadJson || '{}') || {}; } catch (_) {}
    enqueueIntent(roomId, act.uid, act.kind, payload, d.id);
  }
}

async function applyOnlineIntent(roomId, actorUid, kind, payload) {
  if (!lastRoomDoc || lastRoomDoc.hostUid !== currentUid) return;

  // Profile update (name/avatar) works in lobby & in-game!
  if (kind === 'profile') {
    const nextName = cleanName(payload.name);
    const nextAv = cleanAvatar(payload.avatar);
    if (hostFullState) {
      const p = hostFullState.players.find((x) => x.id === actorUid);
      if (p) { p.name = nextName; p.avatar = nextAv; }
      await hostCommitState(roomId, lastRoomDoc.status, hostFullState);
    } else if (lastPublicState) {
      const nextPlayers = (lastPublicState.players || []).map((x) =>
        x.id === actorUid ? { ...x, name: nextName, avatar: nextAv } : x
      );
      await hostCommitState(roomId, lastRoomDoc.status, null, { ...lastPublicState, players: nextPlayers });
    }
    return;
  }

  // Emotes / Stickers work in any phase
  if (kind === 'emote') {
    const p = (lastPublicState?.players || []).find((x) => x.id === actorUid);
    const emoteObj = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      stickerId: payload.stickerId ? String(payload.stickerId).slice(0, 32) : null,
      emoji: String(payload.emoji || '🔥').slice(0, 6),
      senderUid: actorUid,
      senderName: p ? p.name : 'Người chơi',
      at: Date.now(),
    };
    // Social messages change only the public room. Keep deck and hands untouched.
    if (lastPublicState) {
      await hostCommitState(roomId, lastRoomDoc.status, null, null, null, emoteObj);
    }
    return;
  }

  // Chat messages work in any phase
  if (kind === 'chat') {
    const text = String(payload.text || '').trim().slice(0, 100);
    if (!text) return;
    const p = (lastPublicState?.players || []).find((x) => x.id === actorUid);
    const chatObj = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uid: actorUid,
      name: p ? p.name : 'Người chơi',
      avatar: p ? p.avatar : 'av-01',
      text,
      at: Date.now(),
    };
    // Social messages change only the public room. Keep deck and hands untouched.
    if (lastPublicState) {
      await hostCommitState(roomId, lastRoomDoc.status, null, null, null, undefined, chatObj);
    }
    return;
  }

  // Ensure full state is loaded if match is playing
  if (!hostFullState && lastPublicState && lastPublicState.phase === 'playing') {
    await hydrateHostFullState(roomId, lastPublicState);
  }
  if (!hostFullState || hostFullState.phase !== 'playing') return;

  const E = window.UnoEngine;
  const actorIdx = hostFullState.players.findIndex((p) => p.id === actorUid);
  if (actorIdx === -1) return;

  // Mark player active & reclaim from AFK bot automatically on any user intent!
  const actorObj = hostFullState.players[actorIdx];
  actorObj.lastSeenAt = Date.now();
  if (kind === 'heartbeat') {
    return;
  }
  if (kind === 'reclaim') {
    if (actorObj.afkBot) {
      actorObj.afkBot = false;
      hostFullState.events = [{
        id: `${Date.now()}-reclaim`,
        type: 'player_reclaimed',
        playerId: actorUid,
        playerName: actorObj.name,
        at: Date.now(),
      }];
      await hostCommitState(roomId, 'playing', hostFullState);
    }
    return;
  }
  if (kind === 'leave') {
    // Player left mid-game -> convert seamlessly to AFK bot so match continues smoothly!
    actorObj.afkBot = true;
    hostFullState.events = [{
      id: `${Date.now()}-afk`,
      type: 'afk_takeover',
      playerId: actorUid,
      playerName: actorObj.name,
      at: Date.now(),
    }];
    await hostCommitState(roomId, 'playing', hostFullState);
    scheduleHostAutomation(roomId);
    return;
  }

  // If player was AFK and just played/drew/called UNO, automatically reclaim control!
  actorObj.afkBot = false;

  let res = null;
  if (kind === 'play') {
    res = E.playCard(hostFullState, actorIdx, payload.cardId, payload.color);
  } else if (kind === 'jump_in') {
    res = E.jumpInCard(hostFullState, actorIdx, payload.cardId);
  } else if (kind === 'draw') {
    res = E.drawCardAction(hostFullState, actorIdx);
  } else if (kind === 'keep_drawn') {
    res = E.keepDrawnCard(hostFullState, actorIdx);
  } else if (kind === 'first_wild') {
    res = E.chooseFirstWildColor(hostFullState, actorIdx, payload.color);
  } else if (kind === 'call_uno') {
    res = E.callUno(hostFullState, actorIdx);
  } else if (kind === 'catch_uno') {
    const targetIdx = hostFullState.players.findIndex((p) => p.id === payload.targetId);
    if (targetIdx !== -1) {
      res = E.catchUno(hostFullState, actorIdx, targetIdx);
    }
  }

  if (res && res.ok) {
    const nextStatus = res.state.phase === 'playing' ? 'playing' : 'finished';
    await hostCommitState(roomId, nextStatus, res.state);

    // Auto Double-Drop: if player played/jumped-in a colored card and STILL holds its exact twin, auto-chain it!
    const playedEv = (res.events || []).find((e) => (e.type === 'card_played' || e.type === 'jump_in') && e.card);
    const dup = (playedEv && res.state.phase === 'playing')
      ? E.findIdenticalDuplicate(res.state, actorIdx, playedEv.card)
      : null;

    if (dup) {
      clearTimeout(hostTickTimer);
      clearTimeout(hostAutoDoubleTimer);
      hostAutoDoubleTimer = setTimeout(async () => {
        if (!hostFullState || hostFullState.phase !== 'playing') return;
        if (!lastRoomDoc || lastRoomDoc.hostUid !== currentUid) return;
        const chainRes = E.autoChainIdenticalCard(hostFullState, actorIdx, dup.id);
        if (chainRes && chainRes.ok) {
          const st2 = chainRes.state.phase === 'playing' ? 'playing' : 'finished';
          await hostCommitState(roomId, st2, chainRes.state);
        }
        scheduleHostAutomation(roomId);
      }, 420);
    } else {
      scheduleHostAutomation(roomId);
    }
  }
}

/* --------------------------------------------------------------------------
   Host Bot Turns + Turn Timer / AFK Auto-Play Scheduler
   -------------------------------------------------------------------------- */
function scheduleHostAutomation(roomId) {
  clearTimeout(hostTickTimer);
  hostTickTimer = null;
  if (!lastRoomDoc || lastRoomDoc.hostUid !== currentUid) return;
  if (!hostFullState || hostFullState.phase !== 'playing') return;

  const E = window.UnoEngine;
  const current = hostFullState.players[hostFullState.currentTurn];
  if (!current) return;

  // Bot turn or AFK-bot takeover turn -> play smoothly after short natural delay
  if (current.isBot || current.afkBot) {
    hostTickTimer = setTimeout(async () => {
      if (!hostFullState || hostFullState.phase !== 'playing') return;
      if (!lastRoomDoc || lastRoomDoc.hostUid !== currentUid) return;
      const curIdx = hostFullState.currentTurn;
      const p = hostFullState.players[curIdx];
      if (!p || (!p.isBot && !p.afkBot)) return;

      // Bots catch vulnerable humans reliably, but mostly leave forgetting bots for humans to catch!
      const vulnIdx = hostFullState.players.findIndex((x) => x.unoVulnerable && x.id !== p.id);
      if (vulnIdx !== -1) {
        const vulnTarget = hostFullState.players[vulnIdx];
        const catchProb = vulnTarget.isBot ? 0.12 : (p.botLevel === 'hard' ? 0.58 : 0.28);
        if (Math.random() < catchProb) {
          const catchRes = E.catchUno(hostFullState, curIdx, vulnIdx);
          if (catchRes.ok) {
            await hostCommitState(roomId, 'playing', catchRes.state);
            scheduleHostAutomation(roomId);
            return;
          }
        }
      }

      const stepRes = E.runBotStep(hostFullState, curIdx);
      if (stepRes && stepRes.ok) {
        const nextStatus = stepRes.state.phase === 'playing' ? 'playing' : 'finished';
        await hostCommitState(roomId, nextStatus, stepRes.state);
        const playedEv = (stepRes.events || []).find((e) => e.type === 'card_played' && e.card);
        const dup = (playedEv && stepRes.state.phase === 'playing')
          ? E.findIdenticalDuplicate(stepRes.state, curIdx, playedEv.card)
          : null;
        if (dup) {
          clearTimeout(hostAutoDoubleTimer);
          hostAutoDoubleTimer = setTimeout(async () => {
            if (!hostFullState || hostFullState.phase !== 'playing') return;
            const chainRes = E.autoChainIdenticalCard(hostFullState, curIdx, dup.id);
            if (chainRes && chainRes.ok) {
              await hostCommitState(roomId, chainRes.state.phase === 'playing' ? 'playing' : 'finished', chainRes.state);
            }
            scheduleHostAutomation(roomId);
          }, 420);
        } else {
          scheduleHostAutomation(roomId);
        }
      }
    }, 1050);
    return;
  }

  // Human player turn with Turn Timer enabled -> AFK takeover when time runs out!
  const timerSec = Number(hostFullState.settings?.turnTimerSec) || 0;
  if (timerSec > 0) {
    const elapsed = Date.now() - (hostFullState.turnStartedAt || Date.now());
    const remaining = Math.max(500, timerSec * 1000 - elapsed + 300);
    hostTickTimer = setTimeout(async () => {
      if (!hostFullState || hostFullState.phase !== 'playing') return;
      if (!lastRoomDoc || lastRoomDoc.hostUid !== currentUid) return;
      const curIdx = hostFullState.currentTurn;
      const curP = hostFullState.players[curIdx];
      if (!curP || curP.isBot) return;

      // Mark AFK and let AI play this turn so the table never freezes!
      curP.afkBot = true;
      const stepRes = E.runBotStep(hostFullState, curIdx);
      if (stepRes && stepRes.ok) {
        stepRes.state.events = [
          {
            id: `${Date.now()}-afk-timeout`,
            type: 'afk_takeover',
            playerId: curP.id,
            playerName: curP.name,
            at: Date.now(),
          },
          ...(stepRes.events || []),
        ];
        const nextStatus = stepRes.state.phase === 'playing' ? 'playing' : 'finished';
        await hostCommitState(roomId, nextStatus, stepRes.state);
        scheduleHostAutomation(roomId);
      }
    }, remaining);
  }
}

/* --------------------------------------------------------------------------
   Host Heartbeat & Guest Stale-Host Migration Watchdog
   -------------------------------------------------------------------------- */
function startWatchdogs(roomId) {
  clearInterval(hostHeartbeatTimer);
  clearInterval(guestWatchdogTimer);

  // A heartbeat must never race a start or turn commit for the same version.
  const epoch = roomEpoch;
  const sendHeartbeat = async () => {
    if (epoch !== roomEpoch || activeRoomId !== roomId) return;
    if (!lastRoomDoc || !currentUid || lastRoomDoc.hostUid !== currentUid) return;
    if (navigator.onLine === false || Date.now() - lastRoomDoc.hostHeartbeatAt < 4500) return;
    try {
      const ref = doc(db, 'uno_rooms', roomId);
      const heartbeat = room => {
        const now = safeNow(room.updatedAt);
        return {
          hostHeartbeatAt: Math.max(now, Number(room.hostHeartbeatAt) || 0),
          updatedAt: now,
          version: (Number(room.version) || 1) + 1,
          lastActorUid: currentUid,
        };
      };
      if (lastRoomDoc.status === 'lobby') {
        // Joining guests also change the room version. Retry against the latest lobby.
        const sent = await runTransaction(db, async tx => {
          const snap = await tx.get(ref);
          if (!snap.exists() || activeRoomId !== roomId) return;
          const room = snap.data();
          if (room.hostUid !== currentUid || room.status !== 'lobby') return;
          if (Date.now() - room.hostHeartbeatAt < 4500) return;
          const patch = heartbeat(room);
          tx.update(ref, patch);
          return patch;
        });
        if (sent && epoch === roomEpoch && lastRoomDoc?.version === sent.version - 1) {
          lastRoomDoc = { ...lastRoomDoc, ...sent };
        }
      } else {
        await updateDoc(ref, heartbeat(lastRoomDoc));
      }
    } catch (err) {
      console.warn('[UNO Cloud] Heartbeat failed', err.code);
    }
  };
  hostHeartbeatTimer = setInterval(() => {
    hostWriteChain = hostWriteChain.then(sendHeartbeat, sendHeartbeat);
  }, 5500);

  // Guests watch for stale host (>15s no heartbeat) -> trigger seamless Host Migration
  guestWatchdogTimer = setInterval(async () => {
    if (!lastRoomDoc || !currentUid || lastRoomDoc.hostUid === currentUid) return;
    if (!lastRoomDoc.participantUids?.includes(currentUid)) return;
    if (navigator.onLine === false) return;

    const staleMs = Date.now() - (Number(lastRoomDoc.hostHeartbeatAt) || 0);
    if (staleMs < 15500) return;

    // Deterministic candidate order to avoid contention (still transaction-safe!)
    const nonHost = lastRoomDoc.participantUids.filter((u) => u !== lastRoomDoc.hostUid);
    const myRank = nonHost.indexOf(currentUid);
    if (myRank > 0 && staleMs < 15500 + myRank * 3000) return;

    try {
      const roomRef = doc(db, 'uno_rooms', roomId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.hostUid === currentUid || Date.now() - data.hostHeartbeatAt < 15500) return;
        if (!data.participantUids.includes(currentUid)) return;
        const now = safeNow(data.updatedAt);
        tx.update(roomRef, {
          hostUid: currentUid,
          hostHeartbeatAt: Math.max(now, Number(data.hostHeartbeatAt) || 0),
          updatedAt: now,
          version: (Number(data.version) || 1) + 1,
          lastActorUid: currentUid,
        });
      });
    } catch (_) {
      // Expected if another guest migrated first or host heartbeated just in time
    }
  }, 4000);
}

/* --------------------------------------------------------------------------
   Attach Realtime Listeners for a Room
   -------------------------------------------------------------------------- */
function attachRoom(roomId) {
  stopRoomListeners();
  activeRoomId = roomId;
  notifyLed('syncing');

  // 1. Public room state listener
  unsubRoom = onSnapshot(
    doc(db, 'uno_rooms', roomId),
    async (snap) => {
      if (!snap.exists()) {
        stopRoomListeners();
        if (window.__app?.onOnlineRoomClosed) window.__app.onOnlineRoomClosed();
        return;
      }
      const data = snap.data();
      const wasHost = lastRoomDoc && lastRoomDoc.hostUid === currentUid;
      lastRoomDoc = data;
      try {
        lastPublicState = JSON.parse(data.publicStateJson || '{}');
      } catch (_) {
        lastPublicState = null;
      }

      const isNowHost = data.hostUid === currentUid;
      if (isNowHost && !wasHost) {
        // Attach host action processor & recover full state if we just inherited host!
        if (lastPublicState && lastPublicState.phase === 'playing' && !hostFullState) {
          await hydrateHostFullState(roomId, lastPublicState);
          scheduleHostAutomation(roomId);
        }
        if (roomId === activeRoomId && lastRoomDoc?.hostUid === currentUid) attachHostActionListener(roomId);
      } else if (!isNowHost && unsubActions) {
        unsubActions();
        unsubActions = null;
        hostFullState = null;
      }

      notifyLed('synced');
      emitUpdate();
    },
    (err) => {
      console.error('[UNO Cloud] Room snapshot error:', err);
      notifyLed('offline');
    }
  );

  // 2. Private hand listener (STRICTLY my own hand doc!)
  unsubHand = onSnapshot(
    doc(db, 'uno_rooms', roomId, 'hands', currentUid),
    (snap) => {
      if (snap.exists()) {
        try {
          myPrivateHand = JSON.parse(snap.data().handJson || '[]');
        } catch (_) {
          myPrivateHand = [];
        }
      } else {
        myPrivateHand = [];
      }
      emitUpdate();
    },
    () => {
      // Hand doc doesn't exist yet during lobby phase — normal!
    }
  );

  startWatchdogs(roomId);
}

function attachHostActionListener(roomId) {
  if (unsubActions) unsubActions();
  const q = query(collection(db, 'uno_rooms', roomId, 'actions'), orderBy('createdAt', 'asc'), limit(25));
  unsubActions = onSnapshot(q, (snap) => {
    processActionQueue(roomId, snap);
  });
}

/* --------------------------------------------------------------------------
   Public Bridge API (window.__cloud)
   -------------------------------------------------------------------------- */

async function createRoom({ profile, settings, maxPlayers }) {
  return runAfterAuth(async () => {
    notifyLed('syncing');
    const maxP = clampInt(maxPlayers, 2, 6, 4);
    const cfg = window.UnoEngine.defaultSettings({
      ...(settings || {}),
      turnTimerSec: settings?.turnTimerSec != null ? settings.turnTimerSec : 30,
    });
    const hostPlayer = {
      id: currentUid,
      name: cleanName(profile?.name),
      avatar: cleanAvatar(profile?.avatar),
      isBot: false,
      botLevel: cfg.botLevel,
      afkBot: false,
      score: 0,
      cardCount: 0,
      unoArmed: false,
      unoCalled: false,
      unoVulnerable: false,
      lastSeenAt: Date.now(),
    };

    // Read both sides of the half-hour boundary before claiming a number.
    // Transactions prevent simultaneous creators overwriting a lobby.
    const first = Math.floor(Math.random() * 10);
    const now = Date.now();
    let roomId;
    for (let k = 0; k < 10 && !roomId; k++) {
      const digit = String((first + k) % 10);
      roomId = await runTransaction(db, async tx => {
        const [key, prior] = roomKeys(digit);
        const ref = doc(db, 'uno_rooms', key);
        const [cur, prev] = await Promise.all([tx.get(ref), tx.get(doc(db, 'uno_rooms', prior))]);
        if (cur.exists() || prev.data()?.status === 'lobby') return null;
        const pubState = {
          id: 'uno-' + key, mode: 'online', phase: 'lobby', roundNumber: 1,
          settings: cfg, players: [hostPlayer], lastEvents: [], lastEmote: null,
        };
        tx.set(ref, {
          roomId: key, hostUid: currentUid, participantUids: [currentUid],
          status: 'lobby', maxPlayers: maxP, botCount: 0, version: 1,
          createdAt: now, updatedAt: now, hostHeartbeatAt: now,
          lastActorUid: currentUid, publicStateJson: JSON.stringify(pubState),
        });
        return key;
      });
    }
    if (!roomId) throw new Error('Cả 10 mã đều đã được dùng. Vui lòng thử lại sau.');

    attachRoom(roomId);
    window.UnoStorage?.saveOnlineSession({ roomId, uid: currentUid, createdAt: now, joinedAt: now });
    return { roomId, code: displayCode(roomId), uid: currentUid };
  });
}

async function joinRoom({ roomId, profile, createdAt }) {
  return runAfterAuth(async () => {
    const input = String(roomId ?? '').trim().toUpperCase();
    if (!/^(?:[0-9]|[A-Z0-9]{6})$/.test(input)) throw new Error('Nhập một số từ 0 đến 9.');
    notifyLed('syncing');
    let code, generation;
    await runTransaction(db, async (tx) => {
      const keys = input.length === 1 ? roomKeys(input) : [input];
      const snaps = await Promise.all(keys.map(key => tx.get(doc(db, 'uno_rooms', key))));
      const snap = snaps.find(s => s.data()?.status === 'lobby') ||
        snaps.find(s => s.data()?.participantUids.includes(currentUid)) || snaps.find(s => s.exists());
      if (!snap) throw new Error('Không tìm thấy phòng. Hãy thử link mời.');
      const data = snap.data();
      generation = data.createdAt;
      if (createdAt && Number(createdAt) !== generation) throw new Error('Phòng này đã đóng.');
      code = snap.id;
      const roomRef = snap.ref;

      // Already seated (e.g., page refresh / reconnect!) -> resume immediately!
      if (data.participantUids.includes(currentUid)) {
        return;
      }

      if (data.status !== 'lobby') {
        throw new Error('Phòng này đang trong trận, không thể tham gia lúc này.');
      }

      const pub = JSON.parse(data.publicStateJson || '{}');
      const totalSeated = data.participantUids.length + (Number(data.botCount) || 0);
      if (totalSeated >= data.maxPlayers) {
        throw new Error('Phòng đã đủ số người chơi.');
      }

      const newPlayer = {
        id: currentUid,
        name: cleanName(profile?.name),
        avatar: cleanAvatar(profile?.avatar),
        isBot: false,
        botLevel: pub.settings?.botLevel || 'easy',
        afkBot: false,
        score: 0,
        cardCount: 0,
        unoArmed: false,
        unoCalled: false,
        unoVulnerable: false,
        lastSeenAt: Date.now(),
      };
      const nextPlayers = [...(pub.players || []).filter((p) => p.id !== currentUid), newPlayer];
      const nextPub = { ...pub, players: nextPlayers };
      const now = safeNow(data.updatedAt);

      tx.update(roomRef, {
        participantUids: [...data.participantUids, currentUid],
        version: (Number(data.version) || 1) + 1,
        updatedAt: now,
        lastActorUid: currentUid,
        publicStateJson: JSON.stringify(nextPub).slice(0, 118000),
      });
    });

    attachRoom(code);
    window.UnoStorage?.saveOnlineSession({ roomId: code, uid: currentUid, createdAt: generation, joinedAt: Date.now() });

    // If reconnecting mid-match, notify host to reclaim control from AFK bot!
    setTimeout(() => {
      if (lastRoomDoc?.status === 'playing') {
        sendAction('reclaim', {});
      }
    }, 600);

    return { roomId: code, uid: currentUid };
  });
}

async function hostAddBot(botPresetKey) {
  if (!activeRoomId || !lastRoomDoc || lastRoomDoc.hostUid !== currentUid || lastRoomDoc.status !== 'lobby') return;
  const pub = lastPublicState;
  if (!pub || pub.players.length >= lastRoomDoc.maxPlayers) throw new Error('Phòng đã đủ người.');
  const botIdx = pub.players.filter((p) => p.isBot).length;
  const mascots = window.UnoAvatars?.BOT_MASCOTS || [];
  let preset = null;
  let aiLevel = 'easy';
  if (botPresetKey === 'easy') {
    preset = mascots[0] || window.UnoAvatars?.getBotPreset(botIdx, 'easy');
    aiLevel = 'easy';
  } else if (botPresetKey === 'medium') {
    preset = mascots[1] || window.UnoAvatars?.getBotPreset(botIdx, 'hard');
    aiLevel = 'hard';
  } else if (botPresetKey === 'hard') {
    preset = mascots[2] || window.UnoAvatars?.getBotPreset(botIdx, 'hard');
    aiLevel = 'hard';
  } else {
    preset = window.UnoAvatars?.getBotPreset(botIdx, botPresetKey);
    aiLevel = botPresetKey === 'hard' ? 'hard' : 'easy';
  }

  let botName = preset ? preset.name : BOT_FALLBACK_NAMES[botIdx % BOT_FALLBACK_NAMES.length];
  const base = botName;
  let suffix = 1;
  while (pub.players.some(p => p.name === botName)) botName = base + ' ' + (++suffix);

  const bot = {
    id: `bot-${Date.now().toString(36)}-${botIdx}`,
    name: botName.slice(0, 20),
    avatar: preset ? preset.id : BOT_FALLBACK_AVATARS[botIdx % BOT_FALLBACK_AVATARS.length],
    isBot: true,
    botLevel: aiLevel,
    afkBot: false,
    score: 0,
    cardCount: 0,
    unoArmed: false,
    unoCalled: false,
    unoVulnerable: false,
    lastSeenAt: Date.now(),
  };
  const nextPub = { ...pub, players: [...pub.players, bot] };
  await hostCommitState(activeRoomId, 'lobby', null, nextPub);
}

async function hostRemoveSeat(seatId) {
  if (!activeRoomId || !lastRoomDoc || lastRoomDoc.hostUid !== currentUid || lastRoomDoc.status !== 'lobby') return;
  if (seatId === currentUid) return;
  const pub = lastPublicState;
  if (!pub) return;
  const nextPlayers = pub.players.filter((p) => p.id !== seatId);
  const nextUids = lastRoomDoc.participantUids.filter((u) => u !== seatId);
  const nextPub = { ...pub, players: nextPlayers };
  await hostCommitState(activeRoomId, 'lobby', null, nextPub, nextUids);
}

async function hostUpdateSettings(partialSettings, nextMaxPlayers) {
  if (!activeRoomId || !lastRoomDoc || lastRoomDoc.hostUid !== currentUid || lastRoomDoc.status !== 'lobby') return;
  const pub = lastPublicState;
  if (!pub) return;
  const nextSettings = window.UnoEngine.defaultSettings({ ...(pub.settings || {}), ...(partialSettings || {}) });
  const nextPub = { ...pub, settings: nextSettings };
  if (nextMaxPlayers != null) {
    lastRoomDoc.maxPlayers = clampInt(nextMaxPlayers, Math.max(2, pub.players.length), 6, lastRoomDoc.maxPlayers);
  }
  await hostCommitState(activeRoomId, 'lobby', null, nextPub);
}

async function hostStartMatch(isNextRound) {
  if (!activeRoomId || !lastRoomDoc || lastRoomDoc.hostUid !== currentUid) return;
  const E = window.UnoEngine;
  let engineState;
  if (isNextRound && hostFullState && hostFullState.phase === 'round_over') {
    engineState = E.startNextRound(hostFullState);
  } else {
    const players = (lastPublicState?.players || []).map((p) => ({
      ...p,
      afkBot: false,
      score: 0,
    }));
    if (players.length < 2) {
      throw new Error('Cần ít nhất 2 người (hoặc thêm AI Bot) để bắt đầu.');
    }
    engineState = E.createMatch({
      mode: 'online',
      players,
      settings: lastPublicState?.settings,
    });
  }
  await hostCommitState(activeRoomId, 'playing', engineState);
  scheduleHostAutomation(activeRoomId);
}

async function sendAction(kind, payload) {
  if (!activeRoomId || !currentUid) return;

  // If we are the Host, execute locally & commit immediately for zero extra hop!
  if (lastRoomDoc && lastRoomDoc.hostUid === currentUid) {
    await enqueueIntent(activeRoomId, currentUid, kind, payload || {});
    return;
  }

  // Guest submits sanitized intent into /uno_rooms/{roomId}/actions/{actionId}
  notifyLed('syncing');
  const actionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, 'uno_rooms', activeRoomId, 'actions', actionId), {
    uid: currentUid,
    kind,
    payloadJson: JSON.stringify(payload || {}).slice(0, 950),
    createdAt: Date.now(),
    clientSeq: ++clientSeq,
  });
  notifyLed('synced');
}

async function leaveRoom() {
  const roomId = activeRoomId;
  const docSnap = lastRoomDoc;
  const pub = lastPublicState;
  window.UnoStorage?.saveOnlineSession(null);

  if (!roomId || !currentUid || !docSnap) {
    stopRoomListeners();
    return;
  }

  try {
    if (docSnap.status === 'lobby') {
      if (docSnap.hostUid === currentUid) {
        const others = docSnap.participantUids.filter((u) => u !== currentUid);
        if (others.length === 0) {
          await deleteDoc(doc(db, 'uno_rooms', roomId));
        } else {
          // Hand off host cleanly to the next seated human
          const nextHost = others[0];
          const nextPlayers = (pub?.players || []).filter((p) => p.id !== currentUid);
          const now = safeNow(docSnap.updatedAt);
          await updateDoc(doc(db, 'uno_rooms', roomId), {
            hostUid: nextHost,
            participantUids: others,
            version: (Number(docSnap.version) || 1) + 1,
            updatedAt: now,
            hostHeartbeatAt: Math.max(now, Number(docSnap.hostHeartbeatAt) || 0),
            lastActorUid: currentUid,
            publicStateJson: JSON.stringify({ ...pub, players: nextPlayers }).slice(0, 118000),
          });
        }
      } else {
        // Non-host guest removes self cleanly from lobby
        const nextUids = docSnap.participantUids.filter((u) => u !== currentUid);
        const nextPlayers = (pub?.players || []).filter((p) => p.id !== currentUid);
        const now = safeNow(docSnap.updatedAt);
        await updateDoc(doc(db, 'uno_rooms', roomId), {
          participantUids: nextUids,
          version: (Number(docSnap.version) || 1) + 1,
          updatedAt: now,
          lastActorUid: currentUid,
          publicStateJson: JSON.stringify({ ...pub, players: nextPlayers }).slice(0, 118000),
        });
      }
    } else if (docSnap.status === 'playing') {
      if (docSnap.hostUid === currentUid) {
        const others = docSnap.participantUids.filter((u) => u !== currentUid);
        if (others.length === 0) {
          await deleteDoc(doc(db, 'uno_rooms', roomId));
        } else if (hostFullState) {
          const me = hostFullState.players.find((p) => p.id === currentUid);
          if (me) me.afkBot = true;
          await hostCommitState(roomId, 'playing', hostFullState);
          // Hand off host to another connected human so game keeps running!
          const handoffNow = safeNow(Math.max(Number(lastRoomDoc?.updatedAt) || 0, Number(lastRoomDoc?.hostHeartbeatAt) || 0));
          const handoffVer = (Number(lastRoomDoc?.version) || Number(docSnap.version) || 1) + 1;
          await updateDoc(doc(db, 'uno_rooms', roomId), {
            hostUid: others[0],
            version: handoffVer,
            updatedAt: handoffNow,
            hostHeartbeatAt: handoffNow,
            lastActorUid: currentUid,
          });
        }
      } else {
        await sendAction('leave', {});
      }
    }
  } catch (err) {
    console.warn('[UNO Cloud] Leave room cleanup warning:', err);
  } finally {
    stopRoomListeners();
  }
}

window.__cloud = {
  displayCode,
  codeExpiresAt: id => displayCode(id) === id ? Infinity :
    (parseInt(id.slice(1, 5), 36) + 2) * WINDOW_MS,
  getUid: () => currentUid,
  getSyncStatus: () => syncStatus,
  getActiveRoomId: () => activeRoomId,
  waitAuth: () => authReady,
  createRoom,
  joinRoom,
  leaveRoom,
  hostAddBot,
  hostRemoveSeat,
  hostUpdateSettings,
  hostStartMatch,
  sendAction,
};

