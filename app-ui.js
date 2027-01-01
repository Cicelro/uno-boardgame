/* ==========================================================================
   UNO MAIN APPLICATION CONTROLLER v2
   - Circular Ring Seating (2–6 players orbiting the tabletop)
   - Bigger Tactile Cards + Real Pointer Drag-and-Throw Physics
   - 1-Tap Instant Jump-In (Cướp lượt nhanh khi trùng y hệt màu & số/ký hiệu)
   - Nối Từ Comic Avatars, Direct Avatar Sticker Emotions & Below-Avatar Chat Bubbles
   ========================================================================== */

(function () {
  'use strict';

  // Responsive Circular Table Coordinates (Clockwise around the oval ring!)
  const RING_LAYOUT_MOBILE = {
    1: [{ x: 50, y: 12 }],
    2: [{ x: 22, y: 14 }, { x: 78, y: 14 }],
    3: [{ x: 14, y: 24 }, { x: 50, y: 10 }, { x: 86, y: 24 }],
    4: [{ x: 12, y: 31 }, { x: 32, y: 11 }, { x: 68, y: 11 }, { x: 88, y: 31 }],
    5: [{ x: 12, y: 35 }, { x: 25, y: 12 }, { x: 50, y: 9 }, { x: 75, y: 12 }, { x: 88, y: 35 }],
  };

  const RING_LAYOUT_DESKTOP = {
    1: [{ x: 50, y: 12 }],
    2: [{ x: 20, y: 20 }, { x: 80, y: 20 }],
    3: [{ x: 11, y: 50 }, { x: 50, y: 11 }, { x: 89, y: 50 }],
    4: [{ x: 11, y: 56 }, { x: 28, y: 13 }, { x: 72, y: 13 }, { x: 89, y: 56 }],
    5: [{ x: 10, y: 58 }, { x: 22, y: 16 }, { x: 50, y: 10 }, { x: 78, y: 16 }, { x: 90, y: 58 }],
  };

  const UI = {
    screen: 'home',
    mode: 'solo',
    offlineState: null,
    onlineData: null,
    selectedCardId: null,
    pendingWildCardId: null,
    pendingWildFirst: false,
    stickerDrawerOpen: false,
    chatPanelOpen: false,
    localChatLog: [],
    qrOpen: false,
    botTimer: null,
    botJumpTimer: null,
    autoDoubleTimer: null,
    countdownTimer: null,
    seenEventIds: new Set(),
    seenEmoteId: null,
    previewTimer: null,
    resultShownKey: null,
    confirmAction: null,
    openModals: new Set(),
    scrollLockY: 0,
    modalTouchLock: null,
    setupDraft: null,
    profileDraftAvatar: 'av-01',
    dragActive: false,
  };

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2500);
  }

  function renderIcon(name, size) {
    const s = size || 19;
    return `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSeatAnchor(playerId) {
    if (UI.screen === 'lobby') {
      return document.querySelector(`[data-lobby-av="${CSS.escape(String(playerId))}"]`)
        || document.getElementById('lobby-seats');
    }
    const view = getActiveGameView();
    if (view && playerId === view.myUid) {
      return document.getElementById('my-seat-anchor');
    }
    return document.querySelector(`[data-seat-av="${CSS.escape(String(playerId))}"]`)
      || document.querySelector(`[data-opp-id="${CSS.escape(String(playerId))}"]`)
      || document.getElementById('arena-ring');
  }

  function initIOSZoomLock() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    });
    document.addEventListener('wheel', (e) => {
      if (e.ctrlKey) e.preventDefault();
    }, { passive: false });
    document.addEventListener('dblclick', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
    });

    let pinchBlocker = null;
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length >= 2 && !pinchBlocker) {
        pinchBlocker = (ev) => ev.preventDefault();
        document.addEventListener('touchmove', pinchBlocker, { passive: false });
      }
    }, { passive: true });
    const releasePinch = () => {
      if (pinchBlocker) {
        document.removeEventListener('touchmove', pinchBlocker);
        pinchBlocker = null;
      }
    };
    document.addEventListener('touchend', releasePinch, { passive: true });
    document.addEventListener('touchcancel', releasePinch, { passive: true });
  }

  function lockBodyScroll(lock) {
    if (lock) {
      UI.scrollLockY = window.scrollY;
      const sbw = window.innerWidth - document.documentElement.clientWidth;
      document.documentElement.classList.add('modal-open');
      document.body.classList.add('modal-open');
      document.body.style.position = 'fixed';
      document.body.style.top = `-${UI.scrollLockY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
      document.body.style.overflow = 'hidden';
      if (sbw > 0) document.body.style.paddingRight = `${sbw}px`;
      UI.modalTouchLock = (e) => {
        if (!e.target.closest('.modal-scroll')) e.preventDefault();
      };
      document.addEventListener('touchmove', UI.modalTouchLock, { passive: false });
    } else {
      const restoreY = UI.scrollLockY;
      document.documentElement.classList.remove('modal-open');
      document.body.classList.remove('modal-open');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      if (UI.modalTouchLock) {
        document.removeEventListener('touchmove', UI.modalTouchLock);
        UI.modalTouchLock = null;
      }
      window.scrollTo(0, restoreY);
    }
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const wasEmpty = UI.openModals.size === 0;
    UI.openModals.add(id);
    el.classList.add('is-open');
    if (wasEmpty) lockBodyScroll(true);
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('is-open');
    UI.openModals.delete(id);
    if (UI.openModals.size === 0) lockBodyScroll(false);
  }

  function openConfirm(title, desc, okLabel, onOk) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-desc').textContent = desc;
    document.getElementById('btn-confirm-ok').textContent = okLabel || 'Xác nhận';
    UI.confirmAction = onOk;
    openModal('modal-confirm');
  }

  function updateLedStatus(status) {
    const cls = status === 'synced' ? 'led-synced' : status === 'offline' ? 'led-offline' : 'led-syncing';
    ['home-sync-led', 'lobby-sync-led', 'game-sync-led'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('led-synced', 'led-syncing', 'led-offline');
      el.classList.add(cls);
      el.title = status === 'synced' ? 'Đã kết nối' : status === 'offline' ? 'Ngoại tuyến' : 'Đang kết nối';
      el.setAttribute('aria-label', el.title);
    });
  }

  function syncAudioVfxButtons() {
    const prof = window.UnoStorage.get().profile;
    window.UnoVFX.setConfig({
      soundEnabled: prof.soundEnabled,
      intensity: prof.vfxIntensity,
      shakeTargetSelector: null,
    });
    const icon = renderIcon(prof.soundEnabled ? 'vol-on' : 'vol-off', 19);
    const sound = document.getElementById('btn-game-sound');
    sound.innerHTML = icon + ' Âm thanh · ' + (prof.soundEnabled ? 'Bật' : 'Tắt');
    sound.setAttribute('aria-pressed', String(prof.soundEnabled));
    const full = prof.vfxIntensity === 'full';
    const vfx = document.getElementById('btn-game-vfx');
    vfx.innerHTML = renderIcon('spark', 19) + ' Hiệu ứng · ' + (full ? 'Đầy đủ' : 'Nhẹ');
    vfx.setAttribute('aria-pressed', String(full));
  }

  // The full ID stays in invite links and saved games, even across code rotation.
  function roomDigit(id) {
    return /^0[A-Z0-9]{4}[0-9]$/.test(id) ? id.slice(-1) : id;
  }

  function switchScreen(name) {
    if (name !== 'game') cancelThrow();
    if (UI.screen !== name) {
      clearTimeout(UI.previewTimer);
      document.querySelectorAll('.avatar-chat-bubble').forEach(el => el.remove());
      document.getElementById('chat-preview').classList.add('hidden');
    }
    UI.screen = name;
    document.getElementById('view-home').classList.toggle('hidden', name !== 'home');
    document.getElementById('view-lobby').classList.toggle('hidden', name !== 'lobby');
    document.getElementById('view-game').classList.toggle('hidden', name !== 'game');
    if (name !== 'game') {
      clearTimeout(UI.botTimer);
      clearTimeout(UI.botJumpTimer);
      clearTimeout(UI.autoDoubleTimer);
      clearInterval(UI.countdownTimer);
      UI.stickerDrawerOpen = false;
      UI.chatPanelOpen = false;
    }
    if (window.UnoVoice && window.UnoVoice.isListening()) {
      window.UnoVoice.stop();
    }
    if (name === 'home') renderHome();
  }

  /* ------------------------------------------------------------------------
     HOME SCREEN
     ------------------------------------------------------------------------ */
  function renderHome() {
    const store = window.UnoStorage.get();
    const avMeta = window.UnoAvatars.getAvatarMeta(store.profile.avatar);
    const homeAv = document.getElementById('home-avatar');
    homeAv.style.background = avMeta.bg;
    homeAv.innerHTML = window.UnoAvatars.renderAvatarImg(avMeta.id);
    document.getElementById('home-name').textContent = store.profile.name;

    const s = store.stats;
    document.getElementById('stat-games').textContent = String(s.gamesPlayed);
    document.getElementById('stat-wins').textContent = String(s.wins);
    document.getElementById('stat-rate').textContent = s.gamesPlayed
      ? `${Math.round((s.wins / s.gamesPlayed) * 100)}%`
      : '0%';
    document.getElementById('stat-streak').textContent = String(s.bestStreak);

    const saved = store.savedOfflineGame;
    const resBox = document.getElementById('resume-offline-box');
    if (saved?.mode === 'solo' && (saved.phase === 'playing' || saved.phase === 'round_over')) {
      resBox.classList.remove('hidden');
      const modeName = 'Solo AI';
      document.getElementById('resume-offline-sub').textContent =
        `${modeName} · ${saved.players.length} người · Ván ${saved.roundNumber}`;
    } else {
      resBox.classList.add('hidden');
    }

    const onl = store.onlineSession;
    const onlBox = document.getElementById('resume-online-box');
    if (onl && onl.roomId && Date.now() - (onl.joinedAt || 0) < 2 * 3600 * 1000) {
      onlBox.classList.remove('hidden');
      document.getElementById('resume-online-sub').textContent = `Mã phòng ${roomDigit(onl.roomId)}`;
    } else {
      onlBox.classList.add('hidden');
    }
  }

  /* ------------------------------------------------------------------------
     SETUP MODAL (Solo AI / Online)
     ------------------------------------------------------------------------ */
  function openSetupModal(mode) {
    if (mode !== 'online' && mode !== 'solo') return;
    UI.setupDraft = {
      mode,
      playerCount: 4,
      botLevel: 'easy',
      stacking: true,
      jumpIn: true,
      matchType: 'single',
      targetScore: 500,
      turnTimerSec: mode === 'online' ? 30 : 0,
    };

    const titles = {
      solo: 'Solo AI',
      online: 'Tạo phòng Online',
    };
    document.getElementById('modal-setup').dataset.mode = mode;
    document.getElementById('setup-title').textContent = titles[mode] || 'Cấu hình UNO';
    document.getElementById('btn-confirm-setup').textContent = mode === 'online' ? 'Tạo phòng Online' : 'Bắt đầu ván đấu';
    renderSetupBody();
    openModal('modal-setup');
  }

  function renderSetupBody() {
    const d = UI.setupDraft;
    const body = document.getElementById('setup-body');
    const A = window.UnoAvatars;

    const countBtns = [2, 3, 4, 5, 6].map((n) =>
      `<button type="button" class="seg-item ${d.playerCount === n ? 'is-active' : ''}" data-set-count="${n}">${n}</button>`
    ).join('');

    let modeSpecificHTML = '';
    if (d.mode === 'solo') {
      modeSpecificHTML = `
        <div>
          <span class="field-label">Độ khó của máy</span>
          <div class="seg-bar no-zoom-tap">
            <button type="button" class="seg-item ${d.botLevel === 'easy' ? 'is-active' : ''}" data-set-bot="easy">Dễ (Mèo Ngơ)</button>
            <button type="button" class="seg-item ${d.botLevel === 'hard' ? 'is-active' : ''}" data-set-bot="hard">Khó (Cáo / Cú)</button>
          </div>
        </div>
      `;
    } else if (d.mode === 'online') {
      const timers = [
        { val: 0, lbl: 'Tắt' },
        { val: 15, lbl: '15s' },
        { val: 30, lbl: '30s' },
        { val: 45, lbl: '45s' },
      ];
      modeSpecificHTML = `
        <div>
          <span class="field-label">Đồng hồ mỗi lượt</span>
          <div class="seg-bar no-zoom-tap">
            ${timers.map((t) => `<button type="button" class="seg-item ${d.turnTimerSec === t.val ? 'is-active' : ''}" data-set-timer="${t.val}">${t.lbl}</button>`).join('')}
          </div>
        </div>
      `;
    }

    const matchSel = d.matchType === 'single' ? 'single' : String(d.targetScore);

    body.innerHTML = `
      <div>
        <span class="field-label">Số người (2–6)</span>
        <div class="seg-bar no-zoom-tap tabular-nums">${countBtns}</div>
      </div>

      ${modeSpecificHTML}
      <details class="extra-rules" ${d.rulesOpen ? 'open' : ''}>
        <summary>Luật và thể thức</summary>

      <div class="toggle-row">
        <div style="font-size:13.5px;font-weight:800;">⚡ Cướp lượt &amp; Tự xả đôi</div>
        <button type="button" class="switch-btn ${d.jumpIn ? 'is-on' : ''}" id="toggle-setup-jumpin" aria-label="Cướp lượt và tự xả đôi" aria-pressed="${d.jumpIn}"></button>
      </div>

      <div class="toggle-row">
        <div style="font-size:13.5px;font-weight:800;">🔥 Cộng dồn +2 / +4</div>
        <button type="button" class="switch-btn ${d.stacking ? 'is-on' : ''}" id="toggle-setup-stacking" aria-label="Cộng dồn" aria-pressed="${d.stacking}"></button>
      </div>

      <div>
        <span class="field-label">Thể thức</span>
        <div class="seg-bar no-zoom-tap">
          <button type="button" class="seg-item ${matchSel === 'single' ? 'is-active' : ''}" data-set-match="single">Ván đơn</button>
          <button type="button" class="seg-item ${matchSel === '200' ? 'is-active' : ''}" data-set-match="200">Giải 200đ</button>
          <button type="button" class="seg-item ${matchSel === '500' ? 'is-active' : ''}" data-set-match="500">Giải 500đ</button>
        </div>
      </div>

      <div class="rule-item" style="background:#FFFBEB;border-color:#FDE68A;padding:8px 12px;">
        <strong>🔒 Luật mặc định: Cấm đánh +4 làm lá cuối</strong>
      </div>
      </details>
    `;
    const rules = body.querySelector('.extra-rules');
    rules.ontoggle = () => { d.rulesOpen = rules.open; };

    body.querySelectorAll('[data-set-count]').forEach((b) => {
      b.onclick = () => { d.playerCount = Number(b.dataset.setCount); renderSetupBody(); };
    });
    body.querySelectorAll('[data-set-bot]').forEach((b) => {
      b.onclick = () => { d.botLevel = b.dataset.setBot; renderSetupBody(); };
    });
    body.querySelectorAll('[data-set-timer]').forEach((b) => {
      b.onclick = () => { d.turnTimerSec = Number(b.dataset.setTimer); renderSetupBody(); };
    });
    body.querySelectorAll('[data-set-match]').forEach((b) => {
      b.onclick = () => {
        const v = b.dataset.setMatch;
        if (v === 'single') d.matchType = 'single';
        else { d.matchType = 'points'; d.targetScore = Number(v); }
        renderSetupBody();
      };
    });
    const swStack = document.getElementById('toggle-setup-stacking');
    if (swStack) swStack.onclick = () => { d.stacking = !d.stacking; renderSetupBody(); };
    const swJump = document.getElementById('toggle-setup-jumpin');
    if (swJump) swJump.onclick = () => { d.jumpIn = !d.jumpIn; renderSetupBody(); };

  }

  async function confirmSetupAndLaunch() {
    const d = UI.setupDraft;
    if (!d) return;
    const prof = window.UnoStorage.get().profile;
    const settings = {
      stacking: d.stacking,
      jumpIn: d.jumpIn,
      matchType: d.matchType,
      targetScore: d.targetScore,
      botLevel: d.botLevel,
      turnTimerSec: d.turnTimerSec,
    };

    if (d.mode === 'online') {
      const btn = document.getElementById('btn-confirm-setup');
      btn.disabled = true;
      btn.textContent = 'Đang tạo phòng...';
      try {
        if (!window.__cloud || !navigator.onLine) throw new Error('Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
        await window.__cloud.createRoom({ profile: prof, settings, maxPlayers: d.playerCount });
        closeModal('modal-setup');
        UI.mode = 'online';
        UI.qrOpen = false;
        switchScreen('lobby');
        showToast('Đã tạo phòng Online! Chia sẻ mã hoặc link mời bạn bè.');
      } catch (err) {
        showToast(err.message || 'Không thể tạo phòng Online. Kiểm tra kết nối mạng.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Tạo phòng Online';
      }
      return;
    }

    let players = [];
    if (d.mode === 'solo') {
      players.push({ id: 'human-1', name: prof.name, avatar: prof.avatar, isBot: false });
      for (let i = 0; i < d.playerCount - 1; i++) {
        const preset = window.UnoAvatars.getBotPreset(i, d.botLevel);
        players.push({
          id: `bot-${i + 1}`,
          name: preset.name,
          avatar: preset.id,
          isBot: true,
          botLevel: d.botLevel,
        });
      }
    }

    closeModal('modal-setup');
    startOfflineMatch(d.mode, players, settings);
  }

  /* ------------------------------------------------------------------------
     OFFLINE ENGINE LOOP (Solo AI)
     ------------------------------------------------------------------------ */
  function startOfflineMatch(mode, players, settings, resumedState) {
    UI.mode = mode;
    UI.onlineData = null;
    UI.selectedCardId = null;
    UI.pendingWildCardId = null;
    UI.pendingWildFirst = false;
    UI.seenEventIds.clear();
    UI.resultShownKey = null;
    UI.localChatLog = [];

    const st = resumedState || window.UnoEngine.createMatch({ mode, players, settings });
    // Normalize legacy avatars on resumed old saves
    for (const p of st.players) {
      p.avatar = window.UnoAvatars.normalizeAvatarId(p.avatar);
    }
    if (st.settings && st.settings.jumpIn == null) st.settings.jumpIn = true;
    UI.offlineState = st;

    persistOfflineIfPlaying();
    switchScreen('game');
    renderGame();
    processNewEvents(UI.offlineState.events || []);
    maybeScheduleOfflineBot();
  }

  function persistOfflineIfPlaying() {
    if (UI.mode === 'online' || !UI.offlineState) return;
    if (UI.offlineState.phase === 'match_over') {
      window.UnoStorage.saveOfflineGame(null);
    } else {
      window.UnoStorage.saveOfflineGame(UI.offlineState);
    }
  }

  function getActiveGameView() {
    if (UI.mode === 'online') {
      const o = UI.onlineData;
      if (!o || !o.publicState) return null;
      const pub = o.publicState;
      const myIdx = pub.players.findIndex((p) => p.id === o.uid);
      return {
        isOnline: true,
        myUid: o.uid,
        myIndex: myIdx,
        myHand: window.UnoCards.sortHand(o.myHand || []),
        isHost: o.isHost,
        roomId: o.roomId,
        recentChats: pub.recentChats || [],
        ...pub,
      };
    }

    const st = UI.offlineState;
    if (!st) return null;

    const myIdx = 0;
    const me = st.players[myIdx];
    const topDiscard = st.discardPile[st.discardPile.length - 1] || null;
    return {
      isOnline: false,
      myUid: me.id,
      myIndex: myIdx,
      myHand: window.UnoCards.sortHand(me.hand || []),
      isHost: true,
      roomId: null,
      id: st.id,
      mode: st.mode,
      phase: st.phase,
      roundNumber: st.roundNumber,
      settings: st.settings,
      players: st.players.map((p) => ({
        ...p,
        cardCount: p.hand.length,
      })),
      topDiscard,
      discardCount: st.discardPile.length,
      drawCount: st.drawPile.length,
      activeColor: st.activeColor,
      direction: st.direction,
      currentTurn: st.currentTurn,
      pendingDraw: st.pendingDraw,
      pendingDrawType: st.pendingDrawType,
      pendingFirstWild: st.pendingFirstWild,
      drawnCardPrompt: st.drawnCardPrompt,
      roundWinnerId: st.roundWinnerId,
      matchWinnerId: st.matchWinnerId,
      lastRoundSummary: st.lastRoundSummary,
      turnStartedAt: st.turnStartedAt,
      lastEvents: st.events || [],
      recentChats: UI.localChatLog,
    };
  }

  function maybeScheduleOfflineBot() {
    clearTimeout(UI.botTimer);
    clearTimeout(UI.botJumpTimer);
    if (UI.mode === 'online' || !UI.offlineState || UI.offlineState.phase !== 'playing') return;

    const st = UI.offlineState;
    const cur = st.players[st.currentTurn];
    if (!cur) return;

    // Check if any Hard Bot can excitedly Jump-In during another bot's delay!
    if (st.settings.jumpIn && UI.mode === 'solo') {
      const jumpCandidate = st.players.findIndex((p, idx) =>
        p.isBot && p.botLevel === 'hard' && idx !== st.currentTurn && window.UnoEngine.getJumpInCards(st, idx).length > 0
      );
      if (jumpCandidate !== -1 && Math.random() < 0.28) {
        UI.botJumpTimer = setTimeout(() => {
          if (!UI.offlineState || UI.offlineState.phase !== 'playing') return;
          const cards = window.UnoEngine.getJumpInCards(UI.offlineState, jumpCandidate);
          if (!cards.length) return;
          const res = window.UnoEngine.jumpInCard(UI.offlineState, jumpCandidate, cards[0].id);
          if (res.ok) applyOfflineState(res.state, res.events);
        }, 720);
      }
    }

    if (cur.isBot) {
      // Give human player a fair ~1.25s reaction window to spot Jump-In cards!
      const delayMs = st.settings.jumpIn ? 1220 : 920;
      UI.botTimer = setTimeout(() => {
        if (!UI.offlineState || UI.offlineState.phase !== 'playing') return;
        const idx = UI.offlineState.currentTurn;
        const bot = UI.offlineState.players[idx];
        if (!bot || !bot.isBot) return;

        const vulnIdx = UI.offlineState.players.findIndex((p) => p.unoVulnerable && p.id !== bot.id);
        if (vulnIdx !== -1) {
          const vulnTarget = UI.offlineState.players[vulnIdx];
          // Give humans first crack at catching forgetting bots; catch forgetting humans reliably!
          const catchProb = vulnTarget.isBot ? 0.12 : (bot.botLevel === 'hard' ? 0.58 : 0.28);
          if (Math.random() < catchProb) {
            const catchRes = window.UnoEngine.catchUno(UI.offlineState, idx, vulnIdx);
            if (catchRes.ok) {
              applyOfflineState(catchRes.state, catchRes.events);
              return;
            }
          }
        }

        const res = window.UnoEngine.runBotStep(UI.offlineState, idx);
        if (res && res.ok) {
          applyOfflineState(res.state, res.events);
        }
      }, delayMs);
    }
  }

  function applyOfflineState(nextState, events, allowAutoDouble) {
    UI.offlineState = nextState;
    UI.selectedCardId = null;
    persistOfflineIfPlaying();

    // Check if the actor who just played a colored card STILL holds its exact twin -> Auto Double-Drop!
    let scheduledDouble = false;
    if (allowAutoDouble !== false && nextState.phase === 'playing') {
      const playedEv = (events || nextState.events || []).find(
        (e) => (e.type === 'card_played' || e.type === 'jump_in') && e.card && !e.isDoubleCombo
      );
      if (playedEv && playedEv.playerIndex != null) {
        const dup = window.UnoEngine.findIdenticalDuplicate(nextState, playedEv.playerIndex, playedEv.card);
        if (dup) {
          scheduledDouble = true;
          clearTimeout(UI.botTimer);
          clearTimeout(UI.botJumpTimer);
          clearTimeout(UI.autoDoubleTimer);
          UI.autoDoubleTimer = setTimeout(() => {
            if (!UI.offlineState || UI.offlineState.phase !== 'playing') return;
            const chainRes = window.UnoEngine.autoChainIdenticalCard(UI.offlineState, playedEv.playerIndex, dup.id);
            if (chainRes && chainRes.ok) {
              applyOfflineState(chainRes.state, chainRes.events, false);
            } else {
              maybeScheduleOfflineBot();
            }
          }, 390);
        }
      }
    }

    renderGame();
    processNewEvents(events || nextState.events || []);

    if (nextState.phase !== 'playing') {
      handleRoundOrMatchEnd(getActiveGameView());
    } else if (!scheduledDouble) {
      maybeScheduleOfflineBot();
    }
  }

  /* ------------------------------------------------------------------------
     VFX, AVATAR EMOTION & AUTO-REACTION DISPATCHER
     ------------------------------------------------------------------------ */
  function triggerStickerOnAvatar(playerId, stickerId, silent) {
    const stk = window.UnoAvatars.getStickerMeta(stickerId);
    const anchor = getSeatAnchor(playerId);
    window.UnoVFX.avatarEmotion({
      playerId,
      anchor,
      stickerPath: stk.path,
      phrase: stk.phrase,
      silent,
    });
  }

  function maybeBotQuip(playerId, category) {
    if (UI.mode !== 'solo') return;
    const view = getActiveGameView();
    const p = view && view.players.find((x) => x.id === playerId);
    if (!p || !p.isBot || Math.random() > 0.55) return;
    const text = window.UnoAvatars.pickQuip(category);
    if (!text) return;
    setTimeout(() => {
      const anchor = getSeatAnchor(playerId);
      window.UnoVFX.avatarChatBubble({ playerId, anchor, text, silent: true });
      UI.localChatLog.push({ id: `${Date.now()}`, uid: playerId, name: p.name, avatar: p.avatar, text, at: Date.now() });
      UI.localChatLog = UI.localChatLog.slice(-20);
      renderChatLog();
    }, 320);
  }

  function processNewEvents(events) {
    if (!Array.isArray(events)) return;
    const V = window.UnoVFX;
    const U = window.UnoCards;
    const discardEl = document.getElementById('discard-pile-slot');
    const drawEl = document.getElementById('draw-pile-slot');

    for (const ev of events) {
      if (!ev || !ev.id || UI.seenEventIds.has(ev.id)) continue;
      UI.seenEventIds.add(ev.id);

      if (ev.type === 'jump_in' && ev.card) {
        animatePlayedCard(ev, discardEl);
        V.jumpIn({
          color: ev.activeColor || ev.card.color,
          playerName: ev.playerName,
          isDoubleCombo: !!ev.isDoubleCombo,
          center: discardEl,
        });
        triggerStickerOnAvatar(ev.playerId, ev.isDoubleCombo ? 'stk-combo-x5' : 'stk-gai-bay-dinh-cao', true);
        maybeBotQuip(ev.playerId, 'jump_in');
      } else if (ev.type === 'card_played' && ev.card) {
        animatePlayedCard(ev, discardEl);
      } else if (ev.type === 'card_drawn' || ev.type === 'penalty_drawn') {
        const target = getSeatAnchor(ev.playerId);
        V.drawCards({ from: drawEl, to: target, count: ev.count || 1 });
        if (ev.type === 'penalty_drawn') {
          showToast(`${ev.playerName} nhận phạt rút +${ev.count} lá!`);
          triggerStickerOnAvatar(ev.playerId, ev.count >= 4 ? 'stk-dog-pug' : 'stk-cang-nha', true);
          maybeBotQuip(ev.playerId, 'hit_penalty');
        }
      } else if (ev.type === 'skip') {
        const victimEl = getSeatAnchor(ev.victimId);
        V.skip({ color: ev.color, center: discardEl, victim: victimEl, victimName: ev.victimName });
        triggerStickerOnAvatar(ev.victimId, 'stk-gai-bay-ha', true);
        maybeBotQuip(ev.victimId, 'got_skipped');
      } else if (ev.type === 'reverse') {
        V.reverse({ color: ev.color, direction: ev.direction, isTwoPlayer: ev.isTwoPlayer, center: discardEl });
      } else if (ev.type === 'draw_stack') {
        V.drawStack({ color: ev.color, total: ev.total, center: discardEl });
      } else if (ev.type === 'wild_color') {
        V.wildColor({ color: ev.color, center: discardEl });
      } else if (ev.type === 'wild4') {
        V.wild4({ color: ev.color, total: ev.total, center: discardEl });
        if (ev.playerId) {
          triggerStickerOnAvatar(ev.playerId, 'stk-dog-husky', true);
          maybeBotQuip(ev.playerId, 'played_wild4');
        }
      } else if (ev.type === 'uno_shout') {
        V.unoShout({ center: discardEl, playerName: ev.playerName });
        if (ev.playerId) {
          triggerStickerOnAvatar(ev.playerId, 'stk-dinh-noc', true);
          maybeBotQuip(ev.playerId, 'uno_shout');
        }
      } else if (ev.type === 'uno_caught') {
        const victimEl = getSeatAnchor(ev.victimId);
        V.unoCatch({ victim: victimEl, victimName: ev.victimName, drawPile: drawEl });
        triggerStickerOnAvatar(ev.victimId, 'stk-bo-tay', true);
        maybeBotQuip(ev.victimId, 'caught_uno');
      } else if (ev.type === 'afk_takeover') {
        showToast(`Hết giờ: AI tạm đánh thay cho ${ev.playerName}.`);
      } else if (ev.type === 'player_reclaimed') {
        showToast(`${ev.playerName} đã quay lại bàn chơi!`);
      }
    }
  }

  /* ------------------------------------------------------------------------
     RENDER CIRCULAR TABLETOP, SEATS & HAND
     ------------------------------------------------------------------------ */
  function renderGame() {
    const view = getActiveGameView();
    if (!view) return;
    const U = window.UnoCards;
    const A = window.UnoAvatars;

    const modeLabel = view.mode === 'online'
      ? `Phòng ${roomDigit(view.roomId)}`
      : 'UNO Solo AI';
    document.getElementById('game-header-title').textContent =
      view.settings.matchType === 'points'
        ? `${modeLabel} · Ván ${view.roundNumber}`
        : modeLabel;
    document.getElementById('game-sync-led').classList.toggle('hidden', !view.isOnline);

    const me = view.players[view.myIndex];
    const isMyTurn = view.phase === 'playing' && view.currentTurn === view.myIndex;

    // 1. Render Opponents in Circular Ring around the Oval Table (Clockwise order!)
    const ringEl = document.getElementById('ring-seats');
    const orderedOpps = [];
    for (let offset = 1; offset < view.players.length; offset++) {
      const idx = (view.myIndex + offset) % view.players.length;
      orderedOpps.push({ p: view.players[idx], idx });
    }
    const isDesktop = window.innerWidth >= 640;
    const layoutMap = isDesktop ? RING_LAYOUT_DESKTOP : RING_LAYOUT_MOBILE;
    const coords = layoutMap[orderedOpps.length] || layoutMap[5];

    ringEl.innerHTML = orderedOpps.map(({ p, idx }, posIdx) => {
      const pt = coords[posIdx] || { x: 50, y: 12 };
      const isTurn = view.phase === 'playing' && idx === view.currentTurn;
      const canCatch = view.phase === 'playing' && p.unoVulnerable && p.cardCount === 1;
      const avMeta = A.getAvatarMeta(p.avatar);
      const timerPct = isTurn && view.settings.turnTimerSec > 0
        ? Math.max(0, Math.min(100, 100 - ((Date.now() - (view.turnStartedAt || Date.now())) / (view.settings.turnTimerSec * 1000)) * 100))
        : 0;
      const scoreBadge = view.settings.matchType === 'points' ? ` · ${p.score}đ` : '';
      return `
        <div class="ring-seat ${isTurn ? 'is-turn' : ''}" data-opp-id="${esc(p.id)}" style="--sx:${pt.x}%;--sy:${pt.y}%;">
          <div class="ring-av-wrap" data-seat-av="${esc(p.id)}" style="--av-bg:${avMeta.bg};">
            ${isTurn ? '<span class="ring-turn-arrow">▼</span>' : ''}
            ${p.unoCalled && p.cardCount === 1 ? '<span class="ring-uno-chip">UNO!</span>' : ''}
            ${A.renderAvatarImg(avMeta.id)}
            <span class="ring-count-pill tabular-nums ${p.cardCount === 1 ? 'is-one' : ''}">${p.cardCount}</span>
          </div>
          <div class="ring-name-tag tabular-nums">${esc(p.name)}${p.afkBot ? ' 🤖' : ''}${scoreBadge}</div>
          ${canCatch ? `<button type="button" class="opp-catch-btn no-zoom-tap" data-catch-id="${esc(p.id)}">🚨 BẮT UNO!</button>` : ''}
          ${isTurn && view.settings.turnTimerSec > 0
            ? `<div class="ring-timer-track"><div class="ring-timer-fill" data-timer-bar="1" style="width:${timerPct.toFixed(0)}%;"></div></div>`
            : ''}
        </div>
      `;
    }).join('');

    ringEl.querySelectorAll('[data-catch-id]').forEach((btn) => {
      btn.onclick = () => handleCatchUno(btn.dataset.catchId);
    });

    // 2. Active colour
    const colorMeta = U.COLOR_META[view.activeColor] || U.COLOR_META.red;
    const oval = document.getElementById('arena-ring');
    oval.style.setProperty('--ring-border', colorMeta.main);
    oval.classList.toggle('reverse-order', view.direction === -1);

    // 3. Evaluate Playable Cards & Jump-In Cards
    const dummyState = buildClientValidationState(view);
    const myPlayableIds = new Set();
    const myJumpInIds = new Set();
    if (view.phase === 'playing' && !view.pendingFirstWild) {
      for (const c of view.myHand) {
        if (isMyTurn) {
          if (window.UnoEngine.canPlayCard(dummyState, view.myIndex, c).ok) {
            myPlayableIds.add(c.id);
          }
        } else {
          // Jump-In allowed out-of-turn in Solo & Online!
          if (window.UnoEngine.canJumpIn(dummyState, view.myIndex, c).ok) {
            myJumpInIds.add(c.id);
          }
        }
      }
    }

    // 4. Center Draw & Discard Piles
    const shouldPulseDraw = isMyTurn && !view.pendingFirstWild && !view.drawnCardPrompt && myPlayableIds.size === 0;
    const drawSlot = document.getElementById('draw-pile-slot');
    if (!drawSlot.firstElementChild) {
      drawSlot.innerHTML = U.renderCardHTML(
        { id: 'draw-pile', color: 'wild', value: 'back', name: 'Xấp rút bài' },
        { size: 'md', faceDown: true }
      );
      drawSlot.firstElementChild.onclick = handleDrawClick;
    }
    drawSlot.firstElementChild.classList.toggle('uno-vfx-beacon', shouldPulseDraw);
    drawSlot.querySelector('.uno-card').setAttribute('aria-label', 'Rút bài, còn ' + view.drawCount);
    oval.setAttribute('aria-label', colorMeta.name + (view.direction === 1 ? ', thuận chiều' : ', ngược chiều'));
    if (flight && view.topDiscard?.id !== flight.id && view.topDiscard?.id !== flight.previous) {
      cancelThrow();
    }
    if (!flight || flight.id !== view.topDiscard?.id) {
      if (flight?.confirmed) cancelThrow();
      paintDiscard(view);
    } else if (flight.landed) {
      paintDiscard(view);
    }

    // 5. My Bottom Seat Avatar, Own Card Count & Turn Status
    const myCount = view.myHand.length;
    const myAvEl = document.getElementById('my-seat-anchor');
    const myAvMeta = A.getAvatarMeta(me ? me.avatar : 'av-01');
    myAvEl.style.background = myAvMeta.bg;
    myAvEl.innerHTML = `${A.renderAvatarImg(myAvMeta.id)}<span class="my-count-pill tabular-nums ${myCount === 1 ? 'is-one' : ''}">${myCount}</span>`;
    myAvEl.classList.toggle('is-my-turn', isMyTurn);

    updateTurnStatusText(view, myJumpInIds.size > 0);

    document.getElementById('btn-reclaim-afk').classList.toggle(
      'hidden',
      !(view.isOnline && me && me.afkBot && view.phase === 'playing')
    );

    const canCallUno = view.phase === 'playing' && me && (
      (isMyTurn && myCount === 2 && !me.unoArmed) ||
      (myCount === 1 && me.unoVulnerable)
    );
    const unoBtn = document.getElementById('btn-call-uno');
    if (canCallUno) {
      unoBtn.classList.remove('hidden');
      unoBtn.disabled = false;
      unoBtn.textContent = (myCount === 1 && me.unoVulnerable) ? '⚠️ HÔ UNO!' : 'UNO!';
    } else if (me && (me.unoArmed || (me.unoCalled && myCount === 1))) {
      unoBtn.classList.remove('hidden');
      unoBtn.disabled = true;
      unoBtn.textContent = 'UNO ✓';
    } else {
      unoBtn.classList.add('hidden');
    }

    // Global Prominent Catch-UNO Alert Banner (any opponent at 1 card who forgot UNO!)
    const catchBanner = document.getElementById('catch-uno-banner');
    const vulnerableOpps = view.phase === 'playing'
      ? view.players.filter((p) => p.id !== view.myUid && p.unoVulnerable && p.cardCount === 1)
      : [];
    if (catchBanner) {
      if (vulnerableOpps.length > 0) {
        const target = vulnerableOpps[0];
        catchBanner.classList.remove('hidden');
        document.getElementById('catch-uno-text').textContent = `🚨 ${target.name} quên hô UNO!`;
        const catchBtn = document.getElementById('btn-catch-uno-banner');
        catchBtn.onclick = () => handleCatchUno(target.id);
      } else {
        catchBanner.classList.add('hidden');
      }
    }

    // Drawn Playable Card Prompt
    const promptBar = document.getElementById('drawn-prompt-bar');
    if (isMyTurn && view.drawnCardPrompt && view.drawnCardPrompt.playerId === me.id) {
      const drawnCard = view.myHand.find((c) => c.id === view.drawnCardPrompt.cardId);
      if (drawnCard) {
        promptBar.classList.remove('hidden');
        document.getElementById('drawn-prompt-text').textContent = `Vừa rút: ${drawnCard.name}`;
      } else {
        promptBar.classList.add('hidden');
      }
    } else {
      promptBar.classList.add('hidden');
    }

    document.getElementById('sticker-drawer').classList.toggle('hidden', !UI.stickerDrawerOpen);
    syncChatPanel();
    renderChatLog();

    // 6. Player Hand Tray (Bigger Cards + Drag-and-Throw + 1-Tap Jump-In!)
    const handTray = document.getElementById('player-hand-tray');
    {
      // Count colored identical pairs in hand to badge ⚡ ĐÔI ×2 on playable pairs!
      const pairCounts = new Map();
      if (view.settings.jumpIn !== false) {
        for (const c of view.myHand) {
          if (c.color === 'wild') continue;
          if (c.value === 'draw2' && !view.settings.stacking) continue;
          const k = `${c.color}:${c.value}`;
          pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
        }
      }

      // Retain each physical card and its listeners, including during split snapshots.
      const keep = new Set(view.myHand.map(c => c.id));
      const existing = new Map();
      for (const btn of [...handTray.children]) {
        if (keep.has(btn.dataset.cardId)) existing.set(btn.dataset.cardId, btn);
        else btn.remove();
      }
      view.myHand.forEach((card, index) => {
        const lockedLast = view.myHand.length === 1 && card.value === 'wild4';
        const jump = myJumpInIds.has(card.id);
        const playable = isMyTurn && myPlayableIds.has(card.id);
        const pair = (playable || jump) && pairCounts.get(card.color + ':' + card.value) >= 2;
        const dimmed = isMyTurn ? !playable && !lockedLast : !jump && myJumpInIds.size > 0;
        let btn = existing.get(card.id);
        if (!btn) {
          const tpl = document.createElement('template');
          tpl.innerHTML = U.renderCardHTML(card, { size: 'md' });
          btn = tpl.content.firstElementChild;
          bindCardDragAndTap(btn, card);
        }
        if (handTray.children[index] !== btn) handTray.insertBefore(btn, handTray.children[index] || null);
        btn.moveState = { isMyTurn, isPlayable: playable, isJumpIn: jump, isLockedLast4: lockedLast };
        btn.classList.toggle('is-playable', playable);
        btn.classList.toggle('is-jumpin', jump);
        btn.classList.toggle('is-pair-auto', !!pair);
        btn.classList.toggle('is-locked-last', lockedLast);
        btn.classList.toggle('is-dimmed', dimmed);
        btn.classList.toggle('is-selected', UI.selectedCardId === card.id);
        btn.classList.toggle('pending-throw', flight?.id === card.id);
        const badge = lockedLast ? 'lock' : jump ? 'jumpin' : pair ? 'pair' : '';
        if ((btn.dataset.badge || '') !== badge) {
          btn.dataset.badge = badge;
          btn.querySelector('span')?.remove();
          if (badge) {
            const pill = document.createElement('span');
            pill.className = 'uno-card-' + badge + '-pill';
            pill.textContent = lockedLast ? 'Cấm đánh cuối' : jump ? '⚡ CƯỚP LƯỢT' : '⚡ ĐÔI ×2';
            btn.appendChild(pill);
          }
        }
      });
      fitHand(handTray);
    }

    if (isMyTurn && view.pendingFirstWild && !UI.openModals.has('modal-wild')) {
      UI.pendingWildFirst = true;
      UI.pendingWildCardId = null;
      openModal('modal-wild');
    }

    clearInterval(UI.countdownTimer);
    if (view.phase === 'playing' && view.settings.turnTimerSec > 0) {
      UI.countdownTimer = setInterval(() => {
        const v = getActiveGameView();
        if (!v || v.phase !== 'playing') { clearInterval(UI.countdownTimer); return; }
        updateTurnStatusText(v, false);
        const fill = document.querySelector('[data-timer-bar="1"]');
        if (fill) {
          const pct = Math.max(0, Math.min(100, 100 - ((Date.now() - (v.turnStartedAt || Date.now())) / (v.settings.turnTimerSec * 1000)) * 100));
          fill.style.width = `${pct.toFixed(0)}%`;
        }
      }, 300);
    }

    if (view.phase !== 'playing') {
      handleRoundOrMatchEnd(view);
    }
  }

  function updateTurnStatusText(view, hasJumpIn) {
    const cur = view.players[view.currentTurn];
    const isMyTurn = view.phase === 'playing' && view.currentTurn === view.myIndex;
    const el = document.getElementById('turn-status-text');
    if (!cur || !el) return;

    let timerSuffix = '';
    if (view.phase === 'playing' && view.settings.turnTimerSec > 0) {
      const rem = Math.max(0, Math.ceil((view.settings.turnTimerSec * 1000 - (Date.now() - (view.turnStartedAt || Date.now()))) / 1000));
      timerSuffix = ` · ${rem}s`;
    }

    if (view.phase !== 'playing') {
      el.textContent = 'Hết ván!';
    } else if (isMyTurn) {
      el.textContent = view.pendingDraw > 0
        ? `${view.settings.stacking ? 'Chồng / rút' : 'Rút'} +${view.pendingDraw}${timerSuffix}`
        : `Lượt bạn!${timerSuffix}`;
    } else if (hasJumpIn) {
      el.textContent = '⚡ Cướp lượt';
    } else {
      el.textContent = `Lượt ${cur.name}${cur.afkBot ? ' 🤖' : ''}${timerSuffix}`;
    }
  }

  function buildClientValidationState(view) {
    return {
      phase: view.phase,
      pendingFirstWild: view.pendingFirstWild,
      currentTurn: view.currentTurn,
      drawnCardPrompt: view.drawnCardPrompt,
      settings: view.settings,
      pendingDraw: view.pendingDraw,
      pendingDrawType: view.pendingDrawType,
      activeColor: view.activeColor,
      discardPile: view.topDiscard ? [view.topDiscard] : [],
      players: view.players.map((p, idx) => ({
        ...p,
        hand: idx === view.myIndex ? view.myHand : new Array(p.cardCount || 0),
      })),
    };
  }

  /* ------------------------------------------------------------------------
     DRAG-AND-THROW PHYSICS (iOS Safari Native Touch Scroll-Lock + Desktop Mouse)
     + 1-TAP JUMP-IN + 2-TAP FALLBACK
     ------------------------------------------------------------------------ */
  let lastTouchEndAt = 0;

  function fitHand(tray) {
    const n = tray.querySelectorAll('.uno-card:not(.pending-throw)').length;
    const style = getComputedStyle(tray);
    const w = parseFloat(style.getPropertyValue('--hand-width'));
    const available = tray.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const desktop = window.innerWidth >= 640;
    const gap = n < 2 ? 0 : Math.max(desktop ? -62 : -58,
      Math.min(desktop ? -10 : -8, Math.floor((available - w) / (n - 1) - w)));
    tray.style.setProperty('--uno-hand-overlap', gap + 'px');
    tray.classList.toggle('is-no-scroll', w * n + gap * (n - 1) <= available + 4);
  }

  // Move neighbours at release, independently of the host acknowledgement.
  function closeGap(source) {
    const tray = source.parentElement;
    const siblings = [...tray.children].filter(el => el !== source);
    const old = siblings.map(el => el.getBoundingClientRect().left);
    source.classList.add('pending-throw');
    fitHand(tray);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shifts = siblings.map((el, i) => old[i] - el.getBoundingClientRect().left);
    siblings.forEach((el, i) => {
      if (Math.abs(shifts[i]) > 1) el.animate(
        [{ translate: shifts[i] + 'px' }, { translate: '0px' }],
        { duration: 210, easing: 'cubic-bezier(.22,.65,.32,1)' });
    });
  }

  // Keep the very same dragged node until both the flight and the move finish.
  let flight = null;
  function cancelThrow() {
    if (!flight) return;
    clearTimeout(flight.timeout);
    flight.ghost.remove();
    const source = document.querySelector('.pending-throw');
    if (source && !flight.confirmed) {
      source.classList.remove('pending-throw');
      fitHand(source.parentElement);
    }
    flight = null;
  }

  function paintDiscard(view) {
    if (!view?.topDiscard) return;
    const slot = document.getElementById('discard-pile-slot');
    const key = view.topDiscard.id + '/' + view.activeColor;
    if (slot.dataset.face === key) return;
    slot.previousFace = slot.firstElementChild;
    slot.innerHTML = window.UnoCards.renderCardHTML(view.topDiscard, {
      size: 'md', interactive: false,
      chosenColor: view.topDiscard.color === 'wild' ? view.activeColor : null,
    });
    slot.dataset.face = key;
  }

  function landThrow(ghost, btn, card, rect) {
    const pile = document.querySelector('#discard-pile-slot .uno-card');
    const target = pile.getBoundingClientRect();
    const dx = target.left + (target.width - rect.width) / 2;
    const dy = target.top + (target.height - rect.height) / 2;
    const transform = `translate3d(${dx}px,${dy}px,0) scale(${target.width / rect.width}) rotate(0deg)`;
    const f = flight = { ghost, id: card.id, previous: getActiveGameView().topDiscard?.id, landed: false, confirmed: false };
    closeGap(btn);
    ghost.style.zIndex = '79';
    const anim = ghost.animate([
      { transform: ghost.style.transform },
      { transform },
    ], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 215,
         easing: 'cubic-bezier(.24,.56,.32,1)', fill: 'forwards' });
    anim.onfinish = () => {
      if (flight !== f) return;
      f.landed = true;
      if (f.confirmed) {
        paintDiscard(getActiveGameView());
        cancelThrow();
      }
    };
    if (card.color !== 'wild') watchThrow(f);
  }

  function watchThrow(f) {
    f.timeout = setTimeout(() => {
      if (flight === f) {
        cancelThrow();
        paintDiscard(getActiveGameView());
      }
    }, 4500);
  }

  function animatePlayedCard(ev, discardEl) {
    const view = getActiveGameView();
    if (flight?.id === ev.card.id && ev.playerId === view?.myUid) {
      flight.confirmed = true;
      window.UnoVFX.sfx.cardPlay();
      if (flight.landed) {
        paintDiscard(view);
        cancelThrow();
      }
      return;
    }
    // Animate the final node itself. A newer snapshot can replace it safely.
    const face = discardEl.firstElementChild;
    if (face?.dataset.cardId !== ev.card.id) return;
    window.UnoVFX.sfx.cardPlay();
    const anchor = getSeatAnchor(ev.playerId);
    if (!anchor || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = anchor.getBoundingClientRect();
    const to = face.getBoundingClientRect();
    if (!to.width || !from.width) return;
    const previous = discardEl.previousFace;
    if (previous) {
      previous.getAnimations().forEach(a => a.cancel());
      previous.setAttribute('aria-hidden', 'true');
      previous.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
      discardEl.style.position = 'relative';
      discardEl.append(previous);
    }
    face.style.zIndex = '1';
    face.style.transformOrigin = 'center';
    const dx = from.left - to.left + (from.width - to.width) / 2;
    const dy = from.top - to.top + (from.height - to.height) / 2;
    const anim = face.animate([
      { transform: `translate3d(${dx}px,${dy}px,0) scale(.55)` },
      { transform: 'translate3d(0,0,0) scale(1)' },
    ], { duration: 235, easing: 'cubic-bezier(.24,.56,.32,1)' });
    anim.onfinish = anim.oncancel = () => previous?.remove();
  }

  function throwFromHand(btn, card) {
    const rect = btn.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'uno-drag-ghost';
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';
    ghost.style.transform = `translate3d(${rect.left}px,${rect.top}px,0) scale(1) rotate(0deg)`;
    ghost.append(btn.querySelector('svg').cloneNode(true));
    document.body.append(ghost);
    landThrow(ghost, btn, card, rect);
  }

  function bindCardDragAndTap(btn, card) {
    const canActOnCard = () => btn.moveState.isPlayable || btn.moveState.isJumpIn;

    const createDragSession = (startX, startY, isTouch) => {
      const { isMyTurn, isPlayable, isJumpIn, isLockedLast4 } = btn.moveState;
      const handTray = document.getElementById('player-hand-tray');
      const oval = document.getElementById('arena-ring');
      const dropHint = document.getElementById('drop-hint-badge');
      const rect = btn.getBoundingClientRect();
      const startTime = performance.now();
      let lastX = startX;
      let lastY = startY;
      let lastT = startTime;
      let vx = 0;
      let vy = 0;
      let mode = 'pending'; // 'pending' | 'dragging' | 'scroll'
      let ghost = null;

      const updateGhost = (curX, curY, tilt) => {
        if (!ghost) return;
        const gx = rect.left + curX - startX;
        const gy = rect.top + curY - startY;
        ghost.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(1.04) rotate(${tilt.toFixed(1)}deg)`;
      };

      const startDrag = (curX, curY) => {
        mode = 'dragging';
        UI.dragActive = true;
        if (handTray) handTray.classList.add('is-dragging-lock');
        btn.classList.add('is-dragging-source');
        ghost = document.createElement('div');
        ghost.className = 'uno-drag-ghost';
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        ghost.appendChild(btn.querySelector('svg').cloneNode(true));
        document.body.appendChild(ghost);
        oval.classList.add(isJumpIn ? 'is-drop-jumpin' : 'is-drop-active');
        if (dropHint) {
          dropHint.textContent = isJumpIn ? '⚡ Thả Cướp lượt!' : 'Thả để đánh!';
          dropHint.classList.remove('hidden');
        }
        updateGhost(curX, curY, 0);
      };

      const cleanup = () => {
        UI.dragActive = false;
        if (handTray) handTray.classList.remove('is-dragging-lock');
        btn.classList.remove('is-dragging-source');
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        ghost = null;
        oval.classList.remove('is-drop-active', 'is-drop-jumpin');
        if (dropHint) dropHint.classList.add('hidden');
      };

      const handleMove = (curX, curY, ev) => {
        const now = performance.now();
        const dt = Math.max(8, now - lastT);
        const dx = curX - startX;
        const dy = curY - startY;
        vx = (curX - lastX) / dt;
        vy = (curY - lastY) / dt;
        lastX = curX;
        lastY = curY;
        lastT = now;

        if (mode === 'pending') {
          if (Math.hypot(dx, dy) < 6) return 'continue';
          const trayCanScroll = handTray && !handTray.classList.contains('is-no-scroll')
            && handTray.scrollWidth > handTray.clientWidth + 4;
          // Only allow horizontal hand tray scroll if tray overflows AND finger moves clearly sideways
          if (isTouch && trayCanScroll && Math.abs(dx) > Math.abs(dy) * 1.75 && dy > -5) {
            mode = 'scroll';
            return 'abort';
          }
          if (ev && ev.cancelable) ev.preventDefault();
          startDrag(curX, curY);
        }

        if (mode === 'dragging') {
          if (ev && ev.cancelable) ev.preventDefault();
          const tilt = Math.max(-7, Math.min(7, vx * 5));
          updateGhost(curX, curY, tilt);
        }
        return 'continue';
      };

      const handleEnd = (endX, endY) => {
        const wasDragging = mode === 'dragging';
        if (!wasDragging) { cleanup(); return; }

        // On short landscape screens the hand sits to the right of the table.
        const arenaRect = oval.getBoundingClientRect();
        const sideDock = handTray.getBoundingClientRect().left > arenaRect.right;
        const travel = sideDock ? startX - endX : startY - endY;
        const overArena = sideDock ? endX <= arenaRect.right + 40 : endY <= arenaRect.bottom + 40;
        const flick = (sideDock ? vx : vy) < -0.42 && travel > 24;
        const droppedOnTable = travel > 52 || overArena || flick;

        btn.dataset.justDragged = '1';
        setTimeout(() => { delete btn.dataset.justDragged; }, 120);

        if (!droppedOnTable || !btn.isConnected || flight || !canActOnCard() || isJumpIn !== btn.moveState.isJumpIn) { cleanup(); return; }
        if (ghost) {
          landThrow(ghost, btn, card, rect);
          ghost = null;
        }
        cleanup();
        if (isJumpIn) commitJumpIn(card.id);
        else attemptPlayCard(card, btn, isMyTurn, isPlayable, isLockedLast4);
      };

      return { handleMove, handleEnd, cleanup };
    };

    // 1. NATIVE TOUCH HANDLERS (guarantees passive:false preventDefault works on iOS Safari!)
    btn.addEventListener('touchstart', (e) => {
      if (flight || UI.dragActive || !canActOnCard() || e.touches.length !== 1) return;
      const t = e.touches[0];
      const touchId = t.identifier;
      const sess = createDragSession(t.clientX, t.clientY, true);

      const unbind = () => {
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchCancel);
      };

      const onTouchMove = (ev) => {
        const cur = Array.from(ev.touches).find((x) => x.identifier === touchId) || ev.touches[0];
        if (!cur) return;
        const res = sess.handleMove(cur.clientX, cur.clientY, ev);
        if (res === 'abort') unbind();
      };

      const onTouchEnd = (ev) => {
        lastTouchEndAt = performance.now();
        const cur = Array.from(ev.changedTouches).find((x) => x.identifier === touchId) || ev.changedTouches[0];
        unbind();
        sess.handleEnd((cur || t).clientX, (cur || t).clientY);
      };

      const onTouchCancel = () => {
        unbind();
        sess.cleanup();
      };

      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd, { passive: true });
      window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    }, { passive: true });

    // 2. DESKTOP MOUSE HANDLERS (skipped right after touch to prevent synthetic double-fire)
    btn.addEventListener('mousedown', (e) => {
      if (flight || UI.dragActive || e.button !== 0 || !canActOnCard()) return;
      if (performance.now() - lastTouchEndAt < 600) return;
      const sess = createDragSession(e.clientX, e.clientY, false);

      const unbind = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      const onMouseMove = (ev) => {
        sess.handleMove(ev.clientX, ev.clientY, ev);
      };

      const onMouseUp = (ev) => {
        unbind();
        sess.handleEnd(ev.clientX, ev.clientY);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });

    btn.onclick = () => {
      if (flight || btn.dataset.justDragged === '1') return;

      const { isMyTurn, isPlayable, isJumpIn, isLockedLast4 } = btn.moveState;
      // 1-TAP INSTANT JUMP-IN
      if (isJumpIn) {
        throwFromHand(btn, card);
        commitJumpIn(card.id);
        return;
      }

      if (!isMyTurn) {
        showToast('Chưa tới lượt bạn.');
        return;
      }
      if (isLockedLast4) {
        window.UnoVFX.lockedLast4({ card: btn, drawPile: '#draw-pile-slot' });
        showToast('Cấm đánh +4 làm lá cuối — hãy bấm Xấp rút!');
        return;
      }
      if (!isPlayable) {
        const view = getActiveGameView();
        if (view && view.pendingDraw > 0) {
          const need = view.pendingDrawType === 'wild4' ? '+4' : '+2';
          showToast(view.settings.stacking
            ? `Đang phạt +${view.pendingDraw}: chồng ${need} hoặc rút bài.`
            : `Bấm Xấp rút để nhận +${view.pendingDraw} lá.`);
        } else {
          showToast('Lá này chưa khớp màu/số.');
        }
        return;
      }

      if (UI.selectedCardId === card.id) {
        throwFromHand(btn, card);
        attemptPlayCard(card, btn, isMyTurn, isPlayable, isLockedLast4);
      } else {
        UI.selectedCardId = card.id;
        btn.parentElement.querySelector('.is-selected')?.classList.remove('is-selected');
        btn.classList.add('is-selected');
      }
    };
  }

  function attemptPlayCard(card, btn, isMyTurn, isPlayable, isLockedLast4) {
    if (!isMyTurn) return;
    if (isLockedLast4) {
      window.UnoVFX.lockedLast4({ card: btn, drawPile: '#draw-pile-slot' });
      showToast('Cấm đánh +4 làm lá cuối — hãy bấm Xấp rút!');
      return;
    }
    if (!isPlayable) {
      showToast('Lá này hiện không đánh được.');
      return;
    }
    if (card.color === 'wild') {
      UI.pendingWildCardId = card.id;
      UI.pendingWildFirst = false;
      openModal('modal-wild');
      return;
    }
    commitPlayCard(card.id, undefined);
  }

  async function commitPlayCard(cardId, chosenColor) {
    UI.selectedCardId = null;
    if (UI.mode === 'online') {
      try {
        await window.__cloud.sendAction('play', { cardId, color: chosenColor });
      } catch (err) {
        if (flight?.id === cardId) cancelThrow();
        showToast('Không gửi được lượt đánh.');
      }
      return;
    }
    const view = getActiveGameView();
    const res = window.UnoEngine.playCard(UI.offlineState, view.myIndex, cardId, chosenColor);
    if (res.ok) {
      applyOfflineState(res.state, res.events);
    } else {
      cancelThrow();
      if (res.reason !== 'locked_last4') return;
      showToast('Cấm đánh +4 làm lá cuối — bắt buộc rút thêm 1 lá!');
    }
  }

  async function commitJumpIn(cardId) {
    UI.selectedCardId = null;
    if (UI.mode === 'online') {
      try {
        await window.__cloud.sendAction('jump_in', { cardId });
      } catch (err) {
        if (flight?.id === cardId) cancelThrow();
        showToast('Không gửi được lượt đánh.');
      }
      return;
    }
    const view = getActiveGameView();
    const res = window.UnoEngine.jumpInCard(UI.offlineState, view.myIndex, cardId);
    if (res.ok) {
      clearTimeout(UI.botTimer);
      clearTimeout(UI.botJumpTimer);
      applyOfflineState(res.state, res.events);
    } else cancelThrow();
  }

  async function handleDrawClick() {
    if (flight) return;
    const view = getActiveGameView();
    if (!view || view.phase !== 'playing') return;
    if (view.currentTurn !== view.myIndex) {
      showToast('Chưa đến lượt của bạn.');
      return;
    }
    if (view.pendingFirstWild) {
      openModal('modal-wild');
      return;
    }
    if (view.drawnCardPrompt && view.drawnCardPrompt.playerId === view.myUid) {
      showToast('Bạn vừa rút lá đánh được — hãy chọn Đánh ngay hoặc Giữ lại.');
      return;
    }
    UI.selectedCardId = null;

    if (UI.mode === 'online') {
      await window.__cloud.sendAction('draw', {});
      return;
    }
    const res = window.UnoEngine.drawCardAction(UI.offlineState, view.myIndex);
    if (res.ok) applyOfflineState(res.state, res.events);
  }

  async function handleKeepDrawn() {
    if (UI.mode === 'online') {
      await window.__cloud.sendAction('keep_drawn', {});
      return;
    }
    const view = getActiveGameView();
    const res = window.UnoEngine.keepDrawnCard(UI.offlineState, view.myIndex);
    if (res.ok) applyOfflineState(res.state, res.events);
  }

  async function handlePlayDrawn() {
    const view = getActiveGameView();
    if (!view || !view.drawnCardPrompt) return;
    const card = view.myHand.find((c) => c.id === view.drawnCardPrompt.cardId);
    if (!card) return;
    if (card.color === 'wild') {
      UI.pendingWildCardId = card.id;
      UI.pendingWildFirst = false;
      openModal('modal-wild');
    } else {
      await commitPlayCard(card.id, undefined);
    }
  }

  async function handleCallUno() {
    if (UI.mode === 'online') {
      await window.__cloud.sendAction('call_uno', {});
      return;
    }
    const view = getActiveGameView();
    const res = window.UnoEngine.callUno(UI.offlineState, view.myIndex);
    if (res.ok) {
      applyOfflineState(res.state, res.events);
      showToast('Đã hô UNO!');
    }
  }

  async function handleCatchUno(targetId) {
    if (UI.mode === 'online') {
      await window.__cloud.sendAction('catch_uno', { targetId });
      return;
    }
    const view = getActiveGameView();
    const targetIdx = UI.offlineState.players.findIndex((p) => p.id === targetId);
    if (targetIdx === -1) return;
    const res = window.UnoEngine.catchUno(UI.offlineState, view.myIndex, targetIdx);
    if (res.ok) applyOfflineState(res.state, res.events);
  }

  /* ------------------------------------------------------------------------
     STICKER EMOTIONS & BELOW-AVATAR CHAT
     ------------------------------------------------------------------------ */
  async function handleSendSticker(stickerId) {
    UI.stickerDrawerOpen = false;
    const sd = document.getElementById('sticker-drawer');
    if (sd) sd.classList.add('hidden');
    if (UI.screen === 'lobby' && UI.mode === 'online') {
      await window.__cloud.sendAction('emote', { stickerId });
      return;
    }
    const view = getActiveGameView();
    if (!view) return;
    if (UI.mode === 'online') {
      await window.__cloud.sendAction('emote', { stickerId });
      return;
    }
    triggerStickerOnAvatar(view.myUid, stickerId, false);
  }

  async function handleSendChat(rawText) {
    const text = String(rawText || '').trim().slice(0, 100);
    if (!text) return;

    if (UI.mode === 'online') {
      try {
        await window.__cloud.sendAction('chat', { text });
      } catch (err) {
        const field = document.getElementById(UI.screen === 'lobby' ? 'lobby-chat-input' : 'chat-input');
        if (field && !field.value) field.value = text;
        showToast('Chưa gửi được tin nhắn. Hãy thử lại.');
      }
      return;
    }

    const view = getActiveGameView();
    if (!view) return;
    const me = view.players[view.myIndex];

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      uid: view.myUid,
      name: me ? me.name : 'Bạn',
      avatar: me ? me.avatar : 'av-01',
      text,
      at: Date.now(),
    };
    UI.localChatLog.push(msg);
    UI.localChatLog = UI.localChatLog.slice(-20);
    window.UnoVFX.avatarChatBubble({
      playerId: view.myUid,
      anchor: getSeatAnchor(view.myUid),
      text,
    });
    renderChatLog();
  }

  function renderLobbyChatLog() {
    const el = document.getElementById('lobby-chat-log');
    if (!el || !UI.onlineData?.publicState) return;
    const msgs = UI.onlineData.publicState.recentChats || [];
    el.classList.toggle('hidden', msgs.length === 0);
    if (!msgs.length) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = msgs.slice(-6).map((m) =>
      `<div><b>${esc(m.name)}:</b> ${esc(m.text)}</div>`
    ).join('');
    el.scrollTop = el.scrollHeight;
  }

  function syncChatPanel() {
    document.getElementById('chat-panel').classList.toggle('hidden', !UI.chatPanelOpen);
    document.getElementById('btn-toggle-chat').setAttribute('aria-expanded', String(UI.chatPanelOpen));
  }

  function renderChatLog() {
    const view = getActiveGameView();
    const el = document.getElementById('chat-log-mini');
    if (!el || !view) return;
    const msgs = view.recentChats || [];
    const latest = msgs.at(-1);
    const preview = document.getElementById('chat-preview');
    if (el.dataset.latest !== (latest?.id || 'empty')) {
      el.dataset.latest = latest?.id || 'empty';
      el.innerHTML = msgs.map(m =>
        `<div><b>${esc(m.name)}</b> ${esc(m.text)}</div>`
      ).join('') || '<div>Chưa có tin nhắn</div>';
      el.scrollTop = el.scrollHeight;
      clearTimeout(UI.previewTimer);
      preview.classList.add('hidden');
      if (latest && latest.uid !== view.myUid && !UI.chatPanelOpen && !UI.stickerDrawerOpen) {
        preview.textContent = latest.name + ' · ' + latest.text;
        preview.classList.remove('hidden');
        UI.previewTimer = setTimeout(() => preview.classList.add('hidden'), 5200);
      }
    }
    if (UI.chatPanelOpen || UI.stickerDrawerOpen) preview.classList.add('hidden');
  }

  /* ------------------------------------------------------------------------
     ROUND OVER / MATCH VICTORY MODAL & STATS
     ------------------------------------------------------------------------ */
  function handleRoundOrMatchEnd(view) {
    if (!view || !view.lastRoundSummary) return;
    const key = `${view.id}-${view.roundNumber}-${view.phase}`;
    if (UI.resultShownKey === key) return;
    UI.resultShownKey = key;

    const sum = view.lastRoundSummary;
    const iWon = sum.winnerId === view.myUid;
    const A = window.UnoAvatars;

    if (view.phase === 'match_over') {
      window.UnoStorage.recordMatchResult({
        won: iWon,
        mode: view.mode,
        winnerName: sum.winnerName,
        points: sum.roundPoints,
        playersCount: view.players.length,
        maxStack: view.maxStackThisMatch,
        catches: view.unoCatchesThisMatch,
      });
    }

    if (iWon) {
      window.UnoVFX.victory({ winnerName: sum.winnerName, center: '#game-arena' });
    } else {
      window.UnoVFX.sfx.unoShout();
    }

    document.getElementById('result-title').textContent = sum.wonMatch
      ? `🏆 ${sum.winnerName} vô địch!`
      : `🎉 ${sum.winnerName} thắng Ván ${sum.roundNumber}`;

    const rows = [...sum.breakdown]
      .sort((a, b) => (view.settings.matchType === 'points' ? b.totalScore - a.totalScore : a.cardsLeft - b.cardsLeft))
      .map((row, idx) => {
        const meta = A.getAvatarMeta(row.avatar);
        return `
          <div class="seat-row">
            <div class="seat-left">
              <span class="tabular-nums" style="font-weight:900;width:20px;">#${idx + 1}</span>
              <span class="seat-av" style="background:${meta.bg};">${A.renderAvatarImg(meta.id)}</span>
              <div>
                <div style="font-size:13.5px;font-weight:800;">${esc(row.name)} ${row.id === sum.winnerId ? '👑' : ''}</div>
                <div class="tabular-nums" style="font-size:11.5px;color:var(--muted);">
                  ${row.cardsLeft === 0 ? 'Hết bài' : `Còn ${row.cardsLeft} lá (${row.handPoints}đ)`}
                </div>
              </div>
            </div>
            <div class="tabular-nums" style="font-size:15px;font-weight:900;">
              ${view.settings.matchType === 'points' ? `${row.totalScore}đ` : (row.id === sum.winnerId ? `+${sum.roundPoints}đ` : `${row.cardsLeft} lá`)}
            </div>
          </div>
        `;
      }).join('');

    const winAv = A.getAvatarMeta(sum.winnerAvatar);
    document.getElementById('result-body').innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:4px 0 8px;">
        <div style="width:74px;height:74px;border-radius:9999px;border:3px solid #111827;background:${winAv.bg};padding:6px;box-shadow:0 0 0 4px #FFD000;">${A.renderAvatarImg(winAv.id)}</div>
        <div style="font-size:18px;font-weight:900;margin-top:10px;">${esc(sum.winnerName)} thắng ván!</div>
        <div class="tabular-nums" style="font-size:13px;color:var(--muted);margin-top:3px;">
          +${sum.roundPoints} điểm từ bài còn lại của đối thủ
          ${view.settings.matchType === 'points' ? ` · Mục tiêu ${view.settings.targetScore}đ` : ''}
        </div>
      </div>
      <div class="seat-list">${rows}</div>
    `;

    const footer = document.getElementById('result-footer');
    if (view.isOnline && !view.isHost) {
      footer.innerHTML = `
        <button type="button" class="btn" id="res-btn-home">Rời phòng</button>
        <button type="button" class="btn btn-primary" disabled>Chờ Chủ phòng...</button>
      `;
    } else {
      const nextLabel = sum.wonMatch ? 'Chơi ván mới' : `Sang Ván ${sum.roundNumber + 1}`;
      footer.innerHTML = `
        <button type="button" class="btn" id="res-btn-home">Về sảnh</button>
        <button type="button" class="btn btn-primary" id="res-btn-next">${nextLabel}</button>
      `;
    }

    const homeBtn = document.getElementById('res-btn-home');
    if (homeBtn) homeBtn.onclick = () => exitToHomeImmediate();
    const nextBtn = document.getElementById('res-btn-next');
    if (nextBtn) {
      nextBtn.onclick = async () => {
        closeModal('modal-result');
        UI.resultShownKey = null;
        if (view.isOnline) {
          await window.__cloud.hostStartMatch(!sum.wonMatch);
        } else if (sum.wonMatch) {
          const freshPlayers = UI.offlineState.players.map((p) => ({ ...p, score: 0 }));
          startOfflineMatch(UI.mode, freshPlayers, UI.offlineState.settings);
        } else {
          const nextRoundState = window.UnoEngine.startNextRound(UI.offlineState);
          startOfflineMatch(UI.mode, null, null, nextRoundState);
        }
      };
    }

    openModal('modal-result');
  }

  /* ------------------------------------------------------------------------
     ONLINE LOBBY & CLOUD BRIDGE
     ------------------------------------------------------------------------ */
  let addingBot = false;
  async function addBot(level) {
    if (addingBot) return;
    addingBot = true;
    const start = document.getElementById('btn-lobby-start');
    start.disabled = true;
    try {
      await window.__cloud.hostAddBot(level);
    } catch (err) {
      showToast(err.message || 'Chưa thêm được bot.');
    } finally {
      addingBot = false;
      if (UI.screen === 'lobby') renderOnlineLobby();
    }
  }

  function renderOnlineLobby() {
    const o = UI.onlineData;
    if (!o || !o.roomDoc || !o.publicState) return;
    const { roomId, roomDoc, publicState, isHost, uid } = o;
    const A = window.UnoAvatars;

    clearTimeout(UI.codeTimer);
    const expires = window.__cloud?.codeExpiresAt?.(roomId) ?? Infinity;
    const refreshCode = () => {
      if (UI.screen !== 'lobby' || UI.onlineData?.roomId !== roomId) return;
      const expired = Date.now() >= expires;
      document.getElementById('lobby-code-text').textContent = expired ? '–' : roomDigit(roomId);
      document.getElementById('btn-copy-code').classList.toggle('hidden', expired);
      document.getElementById('code-label').textContent = expired ? 'Dùng link mời' : 'MÃ PHÒNG';
    };
    refreshCode();
    if (Number.isFinite(expires) && expires > Date.now()) {
      UI.codeTimer = setTimeout(refreshCode, expires - Date.now() + 100);
    }
    document.getElementById('lobby-role-sub').textContent =
      `${publicState.players.length}/${roomDoc.maxPlayers} · ${isHost ? 'Chủ phòng' : 'Khách'}`;
    document.getElementById('lobby-count').textContent = `${publicState.players.length}/${roomDoc.maxPlayers}`;

    const fullSeats = publicState.players.length >= roomDoc.maxPlayers;
    document.getElementById('lobby-bot-actions').classList.toggle('hidden', !isHost || fullSeats);

    const qrBox = document.getElementById('lobby-qr-box');
    if (UI.qrOpen && window.UnoQR) {
      const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${roomId}&at=${roomDoc.createdAt}`;
      qrBox.innerHTML = window.UnoQR.renderSVG(inviteUrl, 168);
      qrBox.classList.remove('hidden');
    } else {
      qrBox.classList.add('hidden');
    }

    const seatsEl = document.getElementById('lobby-seats');
    const occupiedHTML = publicState.players.map((p, idx) => {
      const isRoomHost = p.id === roomDoc.hostUid;
      const isMe = p.id === uid;
      const subLabel = isRoomHost
        ? 'Chủ phòng'
        : p.isBot ? (p.botLevel === 'hard' ? 'Bot Khó' : 'Bot Dễ') : (isMe ? 'Bạn' : 'Khách');
      const canKick = isHost && !isMe;
      const meta = A.getAvatarMeta(p.avatar);
      return `
        <div class="lobby-char-card ${isMe ? 'is-me' : ''}" ${isMe ? 'data-edit-my-profile="1"' : ''} style="--char-bg:${meta.bg};">
          <div class="lobby-av-stage" data-lobby-av="${esc(p.id)}" style="animation-delay:${(idx * 0.3).toFixed(2)}s;">
            ${isRoomHost ? '<span class="lobby-crown">👑</span>' : ''}
            ${A.renderAvatarImg(meta.id)}
          </div>
          <div class="lobby-char-info">
            <div class="lobby-char-name">${esc(p.name)}</div>
            <div class="lobby-char-sub">${subLabel}</div>
          </div>
          ${canKick ? `<button type="button" class="lobby-kick-x" data-kick-id="${esc(p.id)}" aria-label="Xoá">${renderIcon('close', 13)}</button>` : ''}
        </div>
      `;
    }).join('');

    const emptyCount = Math.max(0, roomDoc.maxPlayers - publicState.players.length);
    const emptyHTML = Array.from({ length: emptyCount }, () => isHost
      ? '<button type="button" class="lobby-empty-slot add-bot" data-add-bot>＋ Thêm bot</button>'
      : '<div class="lobby-empty-slot">Chờ bạn bè</div>').join('');

    seatsEl.innerHTML = occupiedHTML + emptyHTML;
    seatsEl.querySelectorAll('[data-add-bot]').forEach(button => {
      button.onclick = () => addBot(publicState.players.some(p => p.isBot && p.botLevel === 'easy') ? 'hard' : 'easy');
    });

    seatsEl.querySelectorAll('[data-kick-id]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); window.__cloud.hostRemoveSeat(b.dataset.kickId); };
    });
    seatsEl.querySelectorAll('[data-edit-my-profile]').forEach((card) => {
      card.onclick = () => openProfileModal();
    });

    // Compact Interactive Host Rule Chips (read-only for guests)
    const cfg = publicState.settings || {};
    const chipsEl = document.getElementById('lobby-rule-chips');
    chipsEl.innerHTML = `
      <button type="button" class="rule-chip-btn ${cfg.jumpIn !== false ? 'is-on' : ''}" data-lobby-toggle="jumpIn" ${isHost ? '' : 'disabled'}>⚡ Cướp lượt${cfg.jumpIn !== false ? '' : ': Tắt'}</button>
      <button type="button" class="rule-chip-btn ${cfg.stacking ? 'is-on' : ''}" data-lobby-toggle="stacking" ${isHost ? '' : 'disabled'}>🔥 Cộng dồn${cfg.stacking ? '' : ': Tắt'}</button>
      <button type="button" class="rule-chip-btn ${cfg.turnTimerSec > 0 ? 'is-on' : ''}" data-lobby-toggle="timer" ${isHost ? '' : 'disabled'}>⏱️ ${cfg.turnTimerSec > 0 ? `${cfg.turnTimerSec}s` : 'Tắt giờ'}</button>
      <span class="rule-chip-btn is-on" style="cursor:default;">🔒 Cấm +4 cuối</span>
    `;
    if (isHost) {
      chipsEl.querySelectorAll('[data-lobby-toggle]').forEach((btn) => {
        btn.onclick = () => {
          const t = btn.dataset.lobbyToggle;
          if (t === 'jumpIn') window.__cloud.hostUpdateSettings({ jumpIn: cfg.jumpIn === false });
          else if (t === 'stacking') window.__cloud.hostUpdateSettings({ stacking: !cfg.stacking });
          else if (t === 'timer') {
            const cycle = [0, 15, 30, 45];
            const next = cycle[(cycle.indexOf(Number(cfg.turnTimerSec) || 0) + 1) % cycle.length];
            window.__cloud.hostUpdateSettings({ turnTimerSec: next });
          }
        };
      });
    }

    renderLobbyChatLog();

    const startBtn = document.getElementById('btn-lobby-start');
    const waitNote = document.getElementById('lobby-wait-note');
    if (isHost) {
      startBtn.classList.remove('hidden');
      waitNote.classList.add('hidden');
      startBtn.disabled = addingBot || publicState.players.length < 2;
      startBtn.textContent = publicState.players.length < 2
        ? 'Thêm bạn hoặc Bot để bắt đầu'
        : `Bắt đầu (${publicState.players.length} người)`;
    } else {
      startBtn.classList.add('hidden');
      waitNote.classList.remove('hidden');
    }
  }

  function handleOnlineUpdate(data) {
    const oldData = UI.onlineData;
    UI.onlineData = data;
    UI.mode = 'online';
    const pub = data.publicState;
    if (!pub) return;

    if (pub.phase === 'lobby') {
      closeModal('modal-result');
      if (UI.screen !== 'lobby') switchScreen('lobby');
      renderOnlineLobby();
    } else {
      const entering = UI.screen !== 'game';
      if (entering) {
        UI.resultShownKey = null;
        switchScreen('game');
      }
      if (pub.phase === 'playing') {
        closeModal('modal-result');
        UI.resultShownKey = null;
      }
      const stateKey = snapshot => {
        const { recentChats, lastChat, lastEmote, ...game } = snapshot.publicState;
        return JSON.stringify([game, snapshot.myHand.map(c => c.id), snapshot.isHost]);
      };
      if (entering || !oldData?.publicState || oldData.roomId !== data.roomId ||
          stateKey(oldData) !== stateKey(data)) {
        renderGame();
        processNewEvents(pub.lastEvents || []);
      }
    }

    // Trigger remote comic sticker emotion on sender's avatar (works in BOTH Lobby & Game!)
    if (pub.lastEmote && pub.lastEmote.id && pub.lastEmote.id !== UI.seenEmoteId) {
      UI.seenEmoteId = pub.lastEmote.id;
      if (pub.lastEmote.stickerId) {
        triggerStickerOnAvatar(pub.lastEmote.senderUid, pub.lastEmote.stickerId, false);
      } else {
        window.UnoVFX.emote({
          emoji: pub.lastEmote.emoji,
          anchor: getSeatAnchor(pub.lastEmote.senderUid),
          sender: pub.lastEmote.senderName,
        });
      }
    }

    // One frame can include messages from several players.
    const chats = pub.recentChats || [];
    const previous = oldData?.roomId === data.roomId ? oldData.publicState?.recentChats || [] : [];
    const known = new Set(previous.map(m => m.id));
    const incoming = chats.filter(m => !known.has(m.id));
    if (incoming.length) {
      if (UI.screen === 'lobby') renderLobbyChatLog();
      else renderChatLog();
      for (const msg of incoming) {
        if (oldData?.roomId !== data.roomId) continue;
        window.UnoVFX.avatarChatBubble({
          playerId: msg.uid, anchor: getSeatAnchor(msg.uid), text: msg.text,
        });
      }
    }
  }

  async function exitToHomeImmediate() {
    closeModal('modal-result');
    closeModal('modal-confirm');
    closeModal('modal-wild');
    if (UI.mode === 'online') {
      await window.__cloud.leaveRoom();
      UI.onlineData = null;
    }
    switchScreen('home');
  }

  /* ------------------------------------------------------------------------
     PROFILE & HISTORY MODALS
     ------------------------------------------------------------------------ */
  function openProfileModal() {
    const prof = window.UnoStorage.get().profile;
    UI.profileDraftAvatar = window.UnoAvatars.normalizeAvatarId(prof.avatar);
    document.getElementById('input-profile-name').value = prof.name;
    renderAvatarPicker();
    openModal('modal-profile');
  }

  function renderAvatarPicker() {
    const A = window.UnoAvatars;
    const grid = document.getElementById('profile-avatar-grid');
    grid.innerHTML = A.AVATARS.map((av) => `
      <button type="button" class="av-pick ${UI.profileDraftAvatar === av.id ? 'is-active' : ''}" data-av="${av.id}">
        <span class="av-pick-thumb" style="background:${av.bg};">${A.renderAvatarImg(av.id)}</span>
        <span class="av-pick-name">${esc(av.name)}</span>
      </button>
    `).join('');
    grid.querySelectorAll('.av-pick').forEach((b) => {
      b.onclick = () => { UI.profileDraftAvatar = b.dataset.av; renderAvatarPicker(); };
    });
  }

  function openHistoryModal() {
    const list = window.UnoStorage.get().stats.recentMatches || [];
    const box = document.getElementById('history-list');
    if (list.length === 0) {
      box.innerHTML = `<div style="text-align:center;color:var(--muted);padding:20px;font-size:13px;">Chưa có trận đấu nào hoàn tất. Hãy bắt đầu ván đầu tiên!</div>`;
    } else {
      box.innerHTML = list.map((m) => {
        const dt = new Date(m.at);
        const dateStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        const mLbl = m.mode === 'online' ? 'Online' : m.mode === 'pass_play' ? 'Pass & Play' : 'Solo AI';
        return `
          <div class="seat-row">
            <div>
              <div style="font-size:13.5px;font-weight:800;">${m.won ? '🏆 Thắng' : '🎮 Thua'} · ${mLbl} (${m.playersCount} người)</div>
              <div class="tabular-nums" style="font-size:11.5px;color:var(--muted);margin-top:2px;">Thắng ván: ${esc(m.winnerName)} · ${dateStr}</div>
            </div>
            <div class="tabular-nums" style="font-size:13px;font-weight:900;">+${m.points}đ</div>
          </div>
        `;
      }).join('');
    }
    openModal('modal-history');
  }

  /* ------------------------------------------------------------------------
     INITIALIZE & EVENT BINDINGS
     ------------------------------------------------------------------------ */
  function bindStaticEvents() {
    document.querySelectorAll('[data-close-modal]').forEach((b) => {
      b.onclick = () => closeModal(b.dataset.closeModal);
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd && bd.id !== 'modal-wild' && bd.id !== 'modal-result') closeModal(bd.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        for (const id of [...UI.openModals]) {
          if (id !== 'modal-wild' && id !== 'modal-result') closeModal(id);
        }
      }
    });

    // Re-layout ring seats cleanly on viewport rotation/resize
    window.addEventListener('resize', () => {
      if (UI.screen === 'game') renderGame();
    }, { passive: true });

    document.querySelectorAll('[data-open-setup]').forEach((card) => {
      card.onclick = () => openSetupModal(card.dataset.openSetup);
    });
    document.getElementById('btn-confirm-setup').onclick = confirmSetupAndLaunch;

    const toggleSound = () => {
      const cur = window.UnoStorage.get().profile.soundEnabled;
      window.UnoStorage.updateProfile({ soundEnabled: !cur });
      syncAudioVfxButtons();
    };
    document.querySelectorAll('[data-options]').forEach(button => {
      button.onclick = () => {
        document.getElementById('lobby-rule-chips').classList.toggle('hidden', UI.screen !== 'lobby');
        document.getElementById('btn-lobby-edit-avatar').classList.toggle('hidden', UI.screen !== 'lobby');
        openModal('modal-options');
      };
    });
    document.getElementById('btn-game-sound').onclick = toggleSound;

    document.getElementById('btn-game-vfx').onclick = () => {
      const cur = window.UnoStorage.get().profile.vfxIntensity;
      const next = cur === 'full' ? 'lite' : 'full';
      window.UnoStorage.updateProfile({ vfxIntensity: next });
      syncAudioVfxButtons();
    };

    document.getElementById('btn-game-rules').onclick = () => { closeModal('modal-options'); openModal('modal-rules'); };
    document.getElementById('btn-open-profile').onclick = openProfileModal;
    document.getElementById('btn-open-history').onclick = openHistoryModal;
    document.getElementById('btn-save-profile').onclick = async () => {
      const name = document.getElementById('input-profile-name').value.trim().slice(0, 20) || 'Bạn';
      window.UnoStorage.updateProfile({ name, avatar: UI.profileDraftAvatar });
      closeModal('modal-profile');
      renderHome();
      if (UI.mode === 'online' && window.__cloud && window.__cloud.getActiveRoomId()) {
        await window.__cloud.sendAction('profile', { name, avatar: UI.profileDraftAvatar });
      }
      showToast('Đã lưu hồ sơ nhân vật!');
    };

    document.getElementById('btn-resume-offline').onclick = () => {
      const saved = window.UnoStorage.get().savedOfflineGame;
      if (saved?.mode === 'solo') startOfflineMatch(saved.mode, null, null, saved);
    };
    document.getElementById('btn-discard-offline').onclick = () => {
      window.UnoStorage.saveOfflineGame(null);
      renderHome();
      showToast('Đã xoá ván chơi dở.');
    };

    // Join Online Room
    const joinInp = document.getElementById('input-join-code');
    joinInp.addEventListener('input', () => {
      const clean = joinInp.value.replace(/[^0-9]/g, '').slice(0, 1);
      if (joinInp.value !== clean) joinInp.value = clean;
    });
    const doJoin = async (code, createdAt) => {
      const btn = document.getElementById('btn-join-room');
      btn.disabled = true;
      try {
        if (!window.__cloud || !navigator.onLine) throw new Error('Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
        await window.__cloud.joinRoom({ roomId: code, createdAt, profile: window.UnoStorage.get().profile });
        joinInp.value = '';
        showToast(`Đã vào phòng ${roomDigit(code)}!`);
      } catch (err) {
        showToast(err.message || 'Không thể vào phòng này.');
      } finally {
        btn.disabled = false;
      }
    };
    document.getElementById('join-form').onsubmit = (event) => {
      event.preventDefault();
      if (!/^[0-9]$/.test(joinInp.value)) {
        joinInp.focus();
        showToast('Nhập một số từ 0 đến 9.');
        return;
      }
      doJoin(joinInp.value);
    };
    document.getElementById('btn-resume-online').onclick = () => {
      const s = window.UnoStorage.get().onlineSession;
      if (s && s.roomId) doJoin(s.roomId, s.createdAt);
    };

    // Lobby controls + Lobby Stickers + Lobby Voice/Text Chat
    document.getElementById('btn-lobby-leave').onclick = () => {
      openConfirm('Rời phòng chờ?', 'Bạn sẽ thoát khỏi phòng Online hiện tại.', 'Rời phòng', exitToHomeImmediate);
    };
    document.getElementById('btn-lobby-edit-avatar').onclick = () => { closeModal('modal-options'); openProfileModal(); };
    document.getElementById('btn-copy-code').onclick = async () => {
      const code = roomDigit(UI.onlineData?.roomId);
      if (!code) return;
      try { await navigator.clipboard.writeText(code); showToast(`Đã copy mã phòng: ${code}`); }
      catch (_) { showToast(`Mã phòng: ${code}`); }
    };
    document.getElementById('btn-copy-link').onclick = async () => {
      const code = UI.onlineData?.roomId;
      if (!code) return;
      const url = `${window.location.origin}${window.location.pathname}?room=${code}&at=${UI.onlineData.roomDoc.createdAt}`;
      try { await navigator.clipboard.writeText(url); showToast('Đã copy link mời! Gửi cho bạn bè để vào thẳng phòng.'); }
      catch (_) { showToast(url); }
    };
    document.getElementById('btn-toggle-qr').onclick = () => {
      UI.qrOpen = !UI.qrOpen;
      renderOnlineLobby();
    };
    for (const level of ['easy', 'med', 'hard']) {
      document.getElementById('btn-lobby-add-bot-' + level).onclick = () =>
        addBot(level === 'med' ? 'medium' : level);
    }
    document.getElementById('btn-lobby-start').onclick = async () => {
      try {
        await window.__cloud.hostStartMatch(false);
      } catch (err) {
        showToast(err.message || 'Không thể bắt đầu trận đấu.');
      }
    };

    // Populate Lobby Sticker Strip & Quick Chat
    const lobbyStk = document.getElementById('lobby-sticker-strip');
    lobbyStk.innerHTML = window.UnoAvatars.STICKERS.map((s) => `
      <button type="button" class="sticker-pick" data-lobby-sticker="${s.id}">
        <img src="${s.path}" alt="${esc(s.phrase)}" loading="lazy" />
        <span>${esc(s.phrase)}</span>
      </button>
    `).join('');
    lobbyStk.querySelectorAll('[data-lobby-sticker]').forEach((b) => {
      b.onclick = () => handleSendSticker(b.dataset.lobbySticker);
    });

    const lobbyQuick = document.getElementById('lobby-chat-quick');
    const lobbyQuickPhrases = ['Nhanh vào bạn ơi! 🚀', 'Sẵn sàng chưa?', 'Thêm Bot đi 🤖', 'Đừng +4 tui nha 😭', 'Cướp lượt gắt lên ⚡'];
    lobbyQuick.innerHTML = lobbyQuickPhrases.map((q) =>
      `<button type="button" class="chat-quick-chip" data-lobby-q="${esc(q)}">${esc(q)}</button>`
    ).join('');
    lobbyQuick.querySelectorAll('[data-lobby-q]').forEach((b) => {
      b.onclick = () => handleSendChat(b.dataset.lobbyQ);
    });

    document.getElementById('lobby-chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('lobby-chat-input');
      const txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      handleSendChat(txt);
    });

    // Voice-to-Chat Microphones (Lobby + Game Quick + Game Chat Input)
    const startMicFor = (target) => {
      if (!window.UnoVoice) return;
      const inputEl = target === 'lobby'
        ? document.getElementById('lobby-chat-input')
        : document.getElementById('chat-input');
      window.UnoVoice.start(target, {
        onInterim: (txt) => {
          if (inputEl && (target === 'lobby' || UI.chatPanelOpen)) inputEl.value = txt;
        },
        onFinal: (txt) => {
          if (inputEl) inputEl.value = '';
          handleSendChat(txt);
        },
        onError: (msg) => showToast(msg),
      });
    };

    document.getElementById('btn-lobby-mic').onclick = () => startMicFor('lobby');
    document.getElementById('btn-lobby-voice-stop').onclick = () => window.UnoVoice && window.UnoVoice.stop({ commit: true });
    document.getElementById('btn-game-mic-quick').onclick = () => startMicFor('game');
    document.getElementById('btn-game-mic').onclick = () => startMicFor('game');
    document.getElementById('btn-game-voice-stop').onclick = () => window.UnoVoice && window.UnoVoice.stop({ commit: true });

    if (window.UnoVoice) {
      window.UnoVoice.onStateChange((target, listening, statusText) => {
        document.getElementById('btn-lobby-mic')?.classList.toggle('is-recording', listening && target === 'lobby');
        document.getElementById('btn-game-mic-quick')?.classList.toggle('is-recording', listening && target === 'game');
        document.getElementById('btn-game-mic')?.classList.toggle('is-recording', listening && target === 'game');

        const lb = document.getElementById('lobby-voice-banner');
        const gb = document.getElementById('game-voice-banner');
        if (lb) {
          lb.classList.toggle('hidden', !(listening && target === 'lobby'));
          const lt = document.getElementById('lobby-voice-text');
          if (lt && statusText) lt.textContent = statusText;
        }
        if (gb) {
          gb.classList.toggle('hidden', !(listening && target === 'game'));
          const gt = document.getElementById('game-voice-text');
          if (gt && statusText) gt.textContent = statusText;
        }
      });
    }

    // Game controls
    document.getElementById('btn-game-exit').onclick = () => {
      const msg = UI.mode === 'online'
        ? 'Nếu bạn rời giữa trận Online, AI Bot sẽ tạm đánh thay chỗ của bạn.'
        : 'Ván đấu offline được tự động lưu — bạn có thể quay lại chơi tiếp bất cứ lúc nào.';
      openConfirm('Quay về sảnh chính?', msg, 'Về sảnh', exitToHomeImmediate);
    };
    document.getElementById('btn-confirm-ok').onclick = () => {
      const fn = UI.confirmAction;
      UI.confirmAction = null;
      closeModal('modal-confirm');
      if (typeof fn === 'function') fn();
    };
    document.getElementById('btn-result-home-x').onclick = exitToHomeImmediate;

    document.getElementById('btn-call-uno').onclick = handleCallUno;
    document.getElementById('btn-play-drawn').onclick = handlePlayDrawn;
    document.getElementById('btn-keep-drawn').onclick = handleKeepDrawn;
    document.getElementById('btn-reclaim-afk').onclick = () => window.__cloud.sendAction('reclaim', {});

    // Populate Nối Từ Comic Stickers Drawer
    const stkDrawer = document.getElementById('sticker-drawer');
    stkDrawer.innerHTML = window.UnoAvatars.STICKERS.map((s) => `
      <button type="button" class="sticker-pick" data-send-sticker="${s.id}">
        <img src="${s.path}" alt="${esc(s.phrase)}" loading="lazy" />
        <span>${esc(s.phrase)}</span>
      </button>
    `).join('');
    stkDrawer.querySelectorAll('[data-send-sticker]').forEach((b) => {
      b.onclick = () => handleSendSticker(b.dataset.sendSticker);
    });
    document.getElementById('btn-toggle-stickers').onclick = () => {
      UI.stickerDrawerOpen = !UI.stickerDrawerOpen;
      if (UI.stickerDrawerOpen) {
        UI.chatPanelOpen = false;
        document.getElementById('chat-preview').classList.add('hidden');
      }
      document.getElementById('sticker-drawer').classList.toggle('hidden', !UI.stickerDrawerOpen);
      syncChatPanel();
    };

    // Populate Quick Chat Chips & Chat Form
    const qRow = document.getElementById('chat-quick-row');
    qRow.innerHTML = window.UnoAvatars.QUICK_CHATS.map((q) =>
      `<button type="button" class="chat-quick-chip" data-quick-chat="${esc(q)}">${esc(q)}</button>`
    ).join('');
    qRow.querySelectorAll('[data-quick-chat]').forEach((b) => {
      b.onclick = () => {
        const text = b.dataset.quickChat;
        requestAnimationFrame(() => handleSendChat(text));
      };
    });
    document.getElementById('chat-preview').onclick = () => document.getElementById('btn-toggle-chat').click();
    document.getElementById('btn-toggle-chat').onclick = () => {
      UI.chatPanelOpen = !UI.chatPanelOpen;
      document.querySelectorAll('.avatar-chat-bubble').forEach(el => el.remove());
      if (UI.chatPanelOpen) UI.stickerDrawerOpen = false;
      document.getElementById('sticker-drawer').classList.toggle('hidden', !UI.stickerDrawerOpen);
      syncChatPanel();
      if (!UI.chatPanelOpen && window.matchMedia('(max-height: 780px) and (orientation: portrait)').matches) {
        renderGame();
      }
      if (UI.chatPanelOpen) {
        renderChatLog();
        const log = document.getElementById('chat-log-mini');
        log.scrollTop = log.scrollHeight;
        document.getElementById('chat-input').focus({ preventScroll: true });
      }
    };
    document.getElementById('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('chat-input');
      const txt = inp.value.trim();
      if (!txt) return;
      inp.value = '';
      requestAnimationFrame(() => handleSendChat(txt));
    });

    // Wild Color Picker
    document.getElementById('btn-wild-cancel').onclick = () => {
      if (UI.pendingWildFirst) {
        showToast('Hãy chọn 1 màu để mở đầu ván đấu.');
        return;
      }
      UI.pendingWildCardId = null;
      cancelThrow();
      closeModal('modal-wild');
    };
    document.querySelectorAll('[data-pick-color]').forEach((btn) => {
      btn.onclick = async () => {
        const col = btn.dataset.pickColor;
        closeModal('modal-wild');
        if (UI.pendingWildFirst) {
          UI.pendingWildFirst = false;
          if (UI.mode === 'online') {
            await window.__cloud.sendAction('first_wild', { color: col });
          } else {
            const view = getActiveGameView();
            const res = window.UnoEngine.chooseFirstWildColor(UI.offlineState, view.myIndex, col);
            if (res.ok) applyOfflineState(res.state, res.events);
          }
          return;
        }
        const cid = UI.pendingWildCardId;
        UI.pendingWildCardId = null;
        if (cid && flight?.id === cid) watchThrow(flight);
        if (cid) await commitPlayCard(cid, col);
      };
    });

  }

  window.__app = {
    onSyncStatus: updateLedStatus,
    onOnlineRoomUpdate: handleOnlineUpdate,
    onOnlineRoomClosed: () => {
      UI.onlineData = null;
      window.UnoStorage.saveOnlineSession(null);
      showToast('Phòng chơi Online đã đóng.');
      switchScreen('home');
    },
  };

  document.addEventListener('DOMContentLoaded', async () => {
    window.UnoCards.ensureDefs();
    initIOSZoomLock();
    bindStaticEvents();
    if (window.__cloud) updateLedStatus(window.__cloud.getSyncStatus());
    else window.addEventListener('load', () => {
      if (!window.__cloud) updateLedStatus('offline');
    }, { once: true });
    syncAudioVfxButtons();
    renderHome();

    window.UnoStorage.hydrateFromIDBIfNeeded(() => {
      syncAudioVfxButtons();
      if (UI.screen === 'home') renderHome();
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get('room') || '').trim().toUpperCase();
    if (/^(?:[0-9]|[A-Z0-9]{6})$/.test(roomParam)) {
      const joinInvitation = async () => {
        if (!window.__cloud) {
          showToast('Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
          return;
        }
        try {
          await window.__cloud.joinRoom({ roomId: roomParam, createdAt: params.get('at'), profile: window.UnoStorage.get().profile });
          window.history.replaceState({}, '', window.location.pathname);
        } catch (err) {
          showToast(err.message || `Không thể vào phòng ${roomParam}.`);
        }
      };
      if (window.__cloud) joinInvitation();
      else window.addEventListener('load', joinInvitation, { once: true });
    }
  });
})();

