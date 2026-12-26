/* ==========================================================================
   UNO CORE GAME RULES ENGINE & AI BOT BRAIN (2 Levels: Easy / Hard)
   100% Pure Serializable State Machine — shared identically across:
   Solo AI · Pass & Play · Online Firebase Host-Authoritative Engine
   Exposes window.UnoEngine
   ========================================================================== */

(function (global) {
  'use strict';

  const COLORS = ['red', 'yellow', 'green', 'blue'];

  function getCardsAPI() {
    if (global.UnoCards) return global.UnoCards;
    throw new Error('UnoCards must be loaded before UnoEngine');
  }

  function shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeEvent(type, payload) {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      at: Date.now(),
      ...(payload || {}),
    };
  }

  function defaultSettings(overrides) {
    const o = overrides || {};
    return {
      stacking: o.stacking !== false, // +2 on +2, +4 on +4
      jumpIn: o.jumpIn !== false,     // Cướp lượt nhanh nếu có lá giống y hệt màu & số/ký hiệu
      forbidWild4Last: true,          // Custom rule: cannot play +4 as final card
      matchType: o.matchType === 'points' ? 'points' : 'single',
      targetScore: Number(o.targetScore) === 200 ? 200 : 500,
      botLevel: o.botLevel === 'hard' ? 'hard' : 'easy',
      turnTimerSec: [0, 15, 30, 45].includes(Number(o.turnTimerSec)) ? Number(o.turnTimerSec) : 0,
    };
  }

  function nextIndex(current, direction, count, steps) {
    const s = steps == null ? 1 : steps;
    return (((current + direction * s) % count) + count) % count;
  }

  function drawFromDeck(state, count) {
    const drawn = [];
    for (let i = 0; i < count; i++) {
      if (state.drawPile.length === 0) {
        if (state.discardPile.length <= 1) break;
        const top = state.discardPile[state.discardPile.length - 1];
        const rest = state.discardPile.slice(0, -1);
        state.drawPile = shuffle(rest);
        state.discardPile = [top];
      }
      if (state.drawPile.length === 0) break;
      drawn.push(state.drawPile.pop());
    }
    return drawn;
  }

  function sumHandPoints(hand) {
    return (hand || []).reduce((acc, c) => acc + (Number(c.points) || 0), 0);
  }

  /**
   * Create a brand new game match (or next round in Points mode).
   */
  function createMatch({ mode, players, settings, roundNumber, existingScores }) {
    const U = getCardsAPI();
    const cfg = defaultSettings(settings);

    const normalizedPlayers = (players || []).slice(0, 6).map((p, idx) => ({
      id: String(p.id || `p${idx + 1}`),
      name: String(p.name || `Người chơi ${idx + 1}`).trim().slice(0, 20),
      avatar: p.avatar || '🦊',
      isBot: !!p.isBot,
      botLevel: p.botLevel || cfg.botLevel,
      afkBot: !!p.afkBot,
      score: existingScores && existingScores[p.id] != null ? existingScores[p.id] : (Number(p.score) || 0),
      hand: [],
      unoArmed: false,
      unoCalled: false,
      unoVulnerable: false,
    }));

    if (normalizedPlayers.length < 2) {
      throw new Error('UNO requires at least 2 players');
    }

    const deck = shuffle(U.createStandardDeck());

    // Deal 7 cards to each player
    for (let r = 0; r < 7; r++) {
      for (const p of normalizedPlayers) {
        p.hand.push(deck.pop());
      }
    }
    for (const p of normalizedPlayers) {
      p.hand = U.sortHand(p.hand);
    }

    // Flip opening card (never start on Wild +4 per official Uno rules)
    let firstCard = deck.pop();
    while (firstCard && firstCard.value === 'wild4') {
      deck.unshift(firstCard);
      const reshuffled = shuffle(deck);
      deck.length = 0;
      deck.push(...reshuffled);
      firstCard = deck.pop();
    }

    const state = {
      id: `uno-${Date.now().toString(36)}`,
      mode: mode || 'solo', // 'solo' | 'pass_play' | 'online'
      roundNumber: roundNumber || 1,
      settings: cfg,
      players: normalizedPlayers,
      drawPile: deck,
      discardPile: [firstCard],
      activeColor: firstCard.color === 'wild' ? 'red' : firstCard.color,
      direction: 1, // 1 = CW, -1 = CCW
      currentTurn: 0,
      pendingDraw: 0,
      pendingDrawType: null, // 'draw2' | 'wild4' | null
      pendingFirstWild: firstCard.color === 'wild',
      drawnCardPrompt: null, // { playerId, cardId }
      phase: 'playing', // 'playing' | 'round_over' | 'match_over'
      roundWinnerId: null,
      matchWinnerId: null,
      lastRoundSummary: null,
      maxStackThisMatch: 0,
      unoCatchesThisMatch: 0,
      turnStartedAt: Date.now(),
      events: [],
    };

    // Apply special opening card effects
    const count = state.players.length;
    if (firstCard.value === 'wild') {
      state.events.push(makeEvent('round_start', { firstCard, needsWildColor: true }));
    } else if (firstCard.value === 'skip') {
      const skipped = state.players[0];
      state.currentTurn = nextIndex(0, 1, count, 1);
      state.events.push(makeEvent('round_start', { firstCard, skippedName: skipped.name }));
    } else if (firstCard.value === 'reverse') {
      state.direction = -1;
      state.currentTurn = count === 2 ? 1 : count - 1;
      state.events.push(makeEvent('round_start', { firstCard, reversed: true }));
    } else if (firstCard.value === 'draw2') {
      state.pendingDraw = 2;
      state.pendingDrawType = 'draw2';
      state.maxStackThisMatch = 2;
      state.events.push(makeEvent('round_start', { firstCard, pendingDraw: 2 }));
    } else {
      state.events.push(makeEvent('round_start', { firstCard }));
    }

    return state;
  }

  function startNextRound(prevState) {
    const existingScores = {};
    for (const p of prevState.players) {
      existingScores[p.id] = p.score;
    }
    return createMatch({
      mode: prevState.mode,
      players: prevState.players,
      settings: prevState.settings,
      roundNumber: (prevState.roundNumber || 1) + 1,
      existingScores,
    });
  }

  function getTopDiscard(state) {
    return state.discardPile[state.discardPile.length - 1];
  }

  /**
   * Strict rule validation for playing a card.
   */
  function canPlayCard(state, playerIndex, card) {
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    if (state.pendingFirstWild) return { ok: false, reason: 'choose_first_wild_color' };
    if (playerIndex !== state.currentTurn) return { ok: false, reason: 'not_your_turn' };
    const player = state.players[playerIndex];
    if (!player || !card) return { ok: false, reason: 'invalid_card' };

    // If a drawn-card prompt is active, only that exact drawn card may be played
    if (state.drawnCardPrompt && state.drawnCardPrompt.playerId === player.id) {
      if (state.drawnCardPrompt.cardId !== card.id) {
        return { ok: false, reason: 'drawn_prompt_active' };
      }
    }

    // CUSTOM RULE: Never finish with Wild +4 (even during a +4 stack)
    if (state.settings.forbidWild4Last && player.hand.length === 1 && card.value === 'wild4') {
      return { ok: false, reason: 'locked_last4' };
    }

    // Pending penalty stack
    if (state.pendingDraw > 0) {
      if (!state.settings.stacking) {
        return { ok: false, reason: 'must_draw_penalty' };
      }
      if (state.pendingDrawType === 'draw2' && card.value === 'draw2') {
        return { ok: true };
      }
      if (state.pendingDrawType === 'wild4' && card.value === 'wild4') {
        return { ok: true };
      }
      return { ok: false, reason: 'must_stack_or_draw' };
    }

    // Standard play
    if (card.color === 'wild') return { ok: true };
    const top = getTopDiscard(state);
    if (card.color === state.activeColor) return { ok: true };
    if (top && card.value === top.value) return { ok: true };
    return { ok: false, reason: 'mismatch' };
  }

  function getPlayableCards(state, playerIndex) {
    const player = state.players[playerIndex];
    if (!player) return [];
    return player.hand.filter((c) => canPlayCard(state, playerIndex, c).ok);
  }

  /**
   * Jump-In (Cướp lượt nhanh) validator:
   * Allowed when NOT your turn, Jump-In enabled, card is colored (non-wild) and
   * matches BOTH exact color AND exact value of topDiscard!
   */
  function canJumpIn(state, playerIndex, card) {
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    if (!state.settings || state.settings.jumpIn === false) return { ok: false, reason: 'jumpin_disabled' };
    if (state.pendingFirstWild) return { ok: false, reason: 'choose_first_wild_color' };
    if (playerIndex === state.currentTurn) return { ok: false, reason: 'already_your_turn' };
    const player = state.players[playerIndex];
    if (!player || !card) return { ok: false, reason: 'invalid_card' };
    if (card.color === 'wild') return { ok: false, reason: 'no_wild_jumpin' };

    const top = getTopDiscard(state);
    if (!top || top.color === 'wild') return { ok: false, reason: 'top_is_wild' };
    if (card.color !== top.color || card.value !== top.value) {
      return { ok: false, reason: 'not_identical' };
    }

    if (state.pendingDraw > 0) {
      if (state.settings.stacking && state.pendingDrawType === 'draw2' && card.value === 'draw2') {
        return { ok: true };
      }
      return { ok: false, reason: 'pending_draw_mismatch' };
    }

    return { ok: true };
  }

  function getJumpInCards(state, playerIndex) {
    const player = state.players[playerIndex];
    if (!player) return [];
    return player.hand.filter((c) => canJumpIn(state, playerIndex, c).ok);
  }

  /**
   * Execute an instant Jump-In (Cướp lượt nhanh!) out of turn.
   */
  function jumpInCard(state, playerIndex, cardId) {
    const U = getCardsAPI();
    const player = state.players[playerIndex];
    if (!player) return { ok: false, reason: 'invalid_player' };
    const card = player.hand.find((c) => c.id === cardId);
    const check = canJumpIn(state, playerIndex, card);
    if (!check.ok) return check;

    const next = clone(state);
    const actor = next.players[playerIndex];
    const events = [];

    clearStaleVulnerabilities(next, actor.id);
    next.drawnCardPrompt = null;

    const idxInHand = actor.hand.findIndex((c) => c.id === cardId);
    const [played] = actor.hand.splice(idxInHand, 1);
    next.discardPile.push(played);
    next.activeColor = played.color;

    events.push(makeEvent('jump_in', {
      playerId: actor.id,
      playerIndex,
      playerName: actor.name,
      card: played,
      activeColor: played.color,
    }));

    // Handle UNO status when dropping from 2 -> 1 card
    if (actor.hand.length === 1) {
      if (actor.unoArmed) {
        actor.unoCalled = true;
        actor.unoVulnerable = false;
        actor.unoArmed = false;
        events.push(makeEvent('uno_shout', { playerId: actor.id, playerName: actor.name }));
      } else {
        actor.unoCalled = false;
        actor.unoVulnerable = true;
      }
    } else {
      actor.unoArmed = false;
      actor.unoCalled = false;
      actor.unoVulnerable = false;
    }

    // Immediate win if 0 cards left!
    if (actor.hand.length === 0) {
      const count = next.players.length;
      if (played.value === 'draw2') {
        const nextP = next.players[nextIndex(playerIndex, next.direction, count, 1)];
        const extra = drawFromDeck(next, next.pendingDraw + 2);
        nextP.hand = U.sortHand([...nextP.hand, ...extra]);
        next.pendingDraw = 0;
        next.pendingDrawType = null;
      }
      const breakdown = next.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        cardsLeft: p.hand.length,
        handPoints: p.id === actor.id ? 0 : sumHandPoints(p.hand),
        totalScore: p.score,
      }));
      const roundPoints = breakdown.reduce((sum, b) => sum + b.handPoints, 0);
      actor.score += roundPoints;
      const actorRow = breakdown.find((b) => b.id === actor.id);
      if (actorRow) actorRow.totalScore = actor.score;

      next.roundWinnerId = actor.id;
      const wonMatch = next.settings.matchType === 'single' || actor.score >= next.settings.targetScore;
      next.phase = wonMatch ? 'match_over' : 'round_over';
      if (wonMatch) next.matchWinnerId = actor.id;
      next.lastRoundSummary = {
        roundNumber: next.roundNumber,
        winnerId: actor.id,
        winnerName: actor.name,
        winnerAvatar: actor.avatar,
        roundPoints,
        wonMatch,
        breakdown,
      };
      events.push(makeEvent('round_won', {
        winnerId: actor.id,
        winnerName: actor.name,
        roundPoints,
        wonMatch,
      }));
      next.events = events;
      return { ok: true, state: next, events };
    }

    const count = next.players.length;
    let step = 1;
    if (played.value === 'skip') {
      const victimIdx = nextIndex(playerIndex, next.direction, count, 1);
      const victim = next.players[victimIdx];
      step = 2;
      events.push(makeEvent('skip', {
        color: played.color,
        victimId: victim.id,
        victimIndex: victimIdx,
        victimName: victim.name,
      }));
    } else if (played.value === 'reverse') {
      if (count === 2) {
        const victimIdx = nextIndex(playerIndex, next.direction, count, 1);
        step = 2;
        events.push(makeEvent('reverse', {
          color: played.color,
          direction: next.direction,
          isTwoPlayer: true,
          victimId: next.players[victimIdx].id,
        }));
      } else {
        next.direction *= -1;
        step = 1;
        events.push(makeEvent('reverse', {
          color: played.color,
          direction: next.direction,
          isTwoPlayer: false,
        }));
      }
    } else if (played.value === 'draw2') {
      next.pendingDraw += 2;
      next.pendingDrawType = 'draw2';
      if (next.pendingDraw > next.maxStackThisMatch) next.maxStackThisMatch = next.pendingDraw;
      events.push(makeEvent('draw_stack', {
        color: played.color,
        total: next.pendingDraw,
        stackType: 'draw2',
      }));
    }

    next.currentTurn = nextIndex(playerIndex, next.direction, count, step);
    next.turnStartedAt = Date.now();
    next.events = events;
    return { ok: true, state: next, events };
  }

  /**
   * Check whether playerIndex still holds an exact identical duplicate of `card`
   * eligible for Auto Double-Drop (tự đánh ra xong tự cướp nhanh!).
   */
  function findIdenticalDuplicate(state, playerIndex, card) {
    if (!state || state.phase !== 'playing') return null;
    if (!state.settings || state.settings.jumpIn === false) return null;
    if (!card || card.color === 'wild') return null;
    if (card.value === 'draw2' && !state.settings.stacking) return null;
    const player = state.players[playerIndex];
    if (!player || !Array.isArray(player.hand)) return null;
    return player.hand.find((c) => c.color === card.color && c.value === card.value) || null;
  }

  /**
   * Execute an automatic identical-pair follow-up drop (handles both out-of-turn
   * Jump-In AND 2-player Skip/Reverse where playerIndex retained currentTurn).
   */
  function autoChainIdenticalCard(state, playerIndex, cardId) {
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    const top = getTopDiscard(state);
    const player = state.players[playerIndex];
    if (!top || !player) return { ok: false, reason: 'invalid' };
    const card = player.hand.find((c) => c.id === cardId);
    if (!card || card.color === 'wild' || card.color !== top.color || card.value !== top.value) {
      return { ok: false, reason: 'not_identical' };
    }
    if (card.value === 'draw2' && !state.settings.stacking) {
      return { ok: false, reason: 'stacking_disabled' };
    }

    // If currentTurn moved to another player -> standard Jump-In hijack!
    if (state.currentTurn !== playerIndex) {
      const res = jumpInCard(state, playerIndex, cardId);
      if (res.ok && res.events && res.events[0] && res.events[0].type === 'jump_in') {
        res.events[0].isDoubleCombo = true;
        if (res.state.events && res.state.events[0]) res.state.events[0].isDoubleCombo = true;
      }
      return res;
    }

    // If 2-player Skip/Reverse kept turn on playerIndex -> chain play with Jump-In combo banner!
    const res = playCard(state, playerIndex, cardId);
    if (res.ok && res.events && res.events[0]) {
      res.events[0].type = 'jump_in';
      res.events[0].isDoubleCombo = true;
      if (res.state.events && res.state.events[0]) {
        res.state.events[0].type = 'jump_in';
        res.state.events[0].isDoubleCombo = true;
      }
    }
    return res;
  }

  // Clear UNO vulnerability only when the vulnerable player acts again on their own turn
  // (keeps a fair multi-turn window so opponents can actually catch someone who forgot UNO!)
  function clearStaleVulnerabilities(state, actingPlayerId) {
    for (const p of state.players) {
      if (p.id === actingPlayerId && p.unoVulnerable) {
        p.unoVulnerable = false;
      }
    }
  }

  /**
   * Choose color if the very first flipped card of the round was a Wild.
   */
  function chooseFirstWildColor(state, playerIndex, color) {
    if (!state.pendingFirstWild || playerIndex !== state.currentTurn) {
      return { ok: false, reason: 'not_waiting_wild' };
    }
    if (!COLORS.includes(color)) return { ok: false, reason: 'invalid_color' };
    const next = clone(state);
    next.activeColor = color;
    next.pendingFirstWild = false;
    next.turnStartedAt = Date.now();
    next.events = [makeEvent('wild_color', { color, playerId: next.players[playerIndex].id })];
    return { ok: true, state: next, events: next.events };
  }

  /**
   * Play a card from playerIndex's hand.
   */
  function playCard(state, playerIndex, cardId, chosenColor) {
    const U = getCardsAPI();
    const player = state.players[playerIndex];
    if (!player) return { ok: false, reason: 'invalid_player' };
    const card = player.hand.find((c) => c.id === cardId);
    const check = canPlayCard(state, playerIndex, card);
    if (!check.ok) return check;

    if (card.color === 'wild' && !COLORS.includes(chosenColor)) {
      return { ok: false, reason: 'color_required' };
    }

    const next = clone(state);
    const actor = next.players[playerIndex];
    const events = [];

    // Once next player acts, previous un-caught UNO vulnerabilities expire
    clearStaleVulnerabilities(next, actor.id);
    next.drawnCardPrompt = null;

    // Remove played card & push to discard
    const idxInHand = actor.hand.findIndex((c) => c.id === cardId);
    const [played] = actor.hand.splice(idxInHand, 1);
    next.discardPile.push(played);

    const effectiveColor = played.color === 'wild' ? chosenColor : played.color;
    next.activeColor = effectiveColor;

    events.push(makeEvent('card_played', {
      playerId: actor.id,
      playerIndex,
      playerName: actor.name,
      card: played,
      chosenColor: played.color === 'wild' ? chosenColor : null,
      activeColor: effectiveColor,
    }));

    // Check UNO status when dropping from 2 -> 1 card
    if (actor.hand.length === 1) {
      if (actor.unoArmed) {
        actor.unoCalled = true;
        actor.unoVulnerable = false;
        actor.unoArmed = false;
        events.push(makeEvent('uno_shout', { playerId: actor.id, playerName: actor.name }));
      } else {
        actor.unoCalled = false;
        actor.unoVulnerable = true;
      }
    } else {
      actor.unoArmed = false;
      actor.unoCalled = false;
      actor.unoVulnerable = false;
    }

    // Check immediate round/match win (0 cards left!)
    if (actor.hand.length === 0) {
      // If winner finished with +2, official Uno makes next player draw +2 before counting points
      const count = next.players.length;
      if (played.value === 'draw2') {
        const nextP = next.players[nextIndex(playerIndex, next.direction, count, 1)];
        const extra = drawFromDeck(next, next.pendingDraw + 2);
        nextP.hand = U.sortHand([...nextP.hand, ...extra]);
        next.pendingDraw = 0;
        next.pendingDrawType = null;
      }

      const breakdown = next.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        cardsLeft: p.hand.length,
        handPoints: p.id === actor.id ? 0 : sumHandPoints(p.hand),
        totalScore: p.score,
      }));
      const roundPoints = breakdown.reduce((sum, b) => sum + b.handPoints, 0);
      actor.score += roundPoints;
      const actorRow = breakdown.find((b) => b.id === actor.id);
      if (actorRow) actorRow.totalScore = actor.score;

      next.roundWinnerId = actor.id;
      const wonMatch = next.settings.matchType === 'single' || actor.score >= next.settings.targetScore;
      next.phase = wonMatch ? 'match_over' : 'round_over';
      if (wonMatch) next.matchWinnerId = actor.id;

      next.lastRoundSummary = {
        roundNumber: next.roundNumber,
        winnerId: actor.id,
        winnerName: actor.name,
        winnerAvatar: actor.avatar,
        roundPoints,
        wonMatch,
        breakdown,
      };

      events.push(makeEvent('round_won', {
        winnerId: actor.id,
        winnerName: actor.name,
        roundPoints,
        wonMatch,
      }));
      next.events = events;
      return { ok: true, state: next, events };
    }

    // Apply action card turn progression
    const count = next.players.length;
    let step = 1;

    if (played.value === 'skip') {
      const victimIdx = nextIndex(playerIndex, next.direction, count, 1);
      const victim = next.players[victimIdx];
      step = 2;
      events.push(makeEvent('skip', {
        color: effectiveColor,
        victimId: victim.id,
        victimIndex: victimIdx,
        victimName: victim.name,
      }));
    } else if (played.value === 'reverse') {
      if (count === 2) {
        // Official 2-player rule: Reverse acts as Skip
        const victimIdx = nextIndex(playerIndex, next.direction, count, 1);
        step = 2;
        events.push(makeEvent('reverse', {
          color: effectiveColor,
          direction: next.direction,
          isTwoPlayer: true,
          victimId: next.players[victimIdx].id,
        }));
      } else {
        next.direction *= -1;
        step = 1;
        events.push(makeEvent('reverse', {
          color: effectiveColor,
          direction: next.direction,
          isTwoPlayer: false,
        }));
      }
    } else if (played.value === 'draw2') {
      next.pendingDraw += 2;
      next.pendingDrawType = 'draw2';
      if (next.pendingDraw > next.maxStackThisMatch) next.maxStackThisMatch = next.pendingDraw;
      events.push(makeEvent('draw_stack', {
        color: effectiveColor,
        total: next.pendingDraw,
        stackType: 'draw2',
      }));
    } else if (played.value === 'wild') {
      events.push(makeEvent('wild_color', {
        color: chosenColor,
        playerId: actor.id,
      }));
    } else if (played.value === 'wild4') {
      next.pendingDraw += 4;
      next.pendingDrawType = 'wild4';
      if (next.pendingDraw > next.maxStackThisMatch) next.maxStackThisMatch = next.pendingDraw;
      events.push(makeEvent('wild4', {
        color: chosenColor,
        total: next.pendingDraw,
        playerId: actor.id,
      }));
    }

    next.currentTurn = nextIndex(playerIndex, next.direction, count, step);
    next.turnStartedAt = Date.now();
    next.events = events;
    return { ok: true, state: next, events };
  }

  /**
   * Draw card(s): either accept pending penalty (+2/+4/+6...) or draw 1 card normally.
   */
  function drawCardAction(state, playerIndex) {
    const U = getCardsAPI();
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    if (state.pendingFirstWild) return { ok: false, reason: 'choose_first_wild_color' };
    if (playerIndex !== state.currentTurn) return { ok: false, reason: 'not_your_turn' };
    const player = state.players[playerIndex];
    if (state.drawnCardPrompt && state.drawnCardPrompt.playerId === player.id) {
      return { ok: false, reason: 'already_drew' };
    }

    const next = clone(state);
    const actor = next.players[playerIndex];
    const events = [];
    clearStaleVulnerabilities(next, actor.id);

    actor.unoArmed = false;
    actor.unoCalled = false;
    actor.unoVulnerable = false;

    // Case A: Taking a stacked penalty draw
    if (next.pendingDraw > 0) {
      const countToDraw = next.pendingDraw;
      const cards = drawFromDeck(next, countToDraw);
      actor.hand = U.sortHand([...actor.hand, ...cards]);
      next.pendingDraw = 0;
      next.pendingDrawType = null;
      next.currentTurn = nextIndex(playerIndex, next.direction, next.players.length, 1);
      next.turnStartedAt = Date.now();
      events.push(makeEvent('penalty_drawn', {
        playerId: actor.id,
        playerIndex,
        playerName: actor.name,
        count: cards.length,
      }));
      next.events = events;
      return { ok: true, state: next, events, drawnCards: cards };
    }

    // Case B: Standard single card draw
    const cards = drawFromDeck(next, 1);
    if (cards.length === 0) {
      // Deck completely exhausted — pass turn safely
      next.currentTurn = nextIndex(playerIndex, next.direction, next.players.length, 1);
      next.turnStartedAt = Date.now();
      events.push(makeEvent('pass_empty_deck', { playerId: actor.id, playerName: actor.name }));
      next.events = events;
      return { ok: true, state: next, events, drawnCards: [] };
    }

    const drawn = cards[0];
    actor.hand = U.sortHand([...actor.hand, drawn]);
    events.push(makeEvent('card_drawn', {
      playerId: actor.id,
      playerIndex,
      playerName: actor.name,
      count: 1,
    }));

    // Check if the freshly drawn card can be played immediately
    const canPlayDrawn = canPlayCard(next, playerIndex, drawn).ok;
    if (canPlayDrawn) {
      next.drawnCardPrompt = {
        playerId: actor.id,
        cardId: drawn.id,
      };
      // Turn stays with actor until they play or keep it
    } else {
      next.currentTurn = nextIndex(playerIndex, next.direction, next.players.length, 1);
      next.turnStartedAt = Date.now();
    }

    next.events = events;
    return { ok: true, state: next, events, drawnCards: cards, canPlayDrawn };
  }

  /**
   * Player declines playing the freshly drawn playable card and ends their turn.
   */
  function keepDrawnCard(state, playerIndex) {
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    if (playerIndex !== state.currentTurn) return { ok: false, reason: 'not_your_turn' };
    const player = state.players[playerIndex];
    if (!state.drawnCardPrompt || state.drawnCardPrompt.playerId !== player.id) {
      return { ok: false, reason: 'no_drawn_prompt' };
    }

    const next = clone(state);
    next.drawnCardPrompt = null;
    next.currentTurn = nextIndex(playerIndex, next.direction, next.players.length, 1);
    next.turnStartedAt = Date.now();
    next.events = [makeEvent('kept_drawn', { playerId: player.id, playerName: player.name })];
    return { ok: true, state: next, events: next.events };
  }

  /**
   * Shout UNO! (Either when holding 2 cards before playing, or at 1 card while vulnerable).
   */
  function callUno(state, playerIndex) {
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    const player = state.players[playerIndex];
    if (!player) return { ok: false, reason: 'invalid_player' };

    const canArm = player.hand.length === 2 && playerIndex === state.currentTurn && !player.unoArmed;
    const canSave = player.hand.length === 1 && player.unoVulnerable;
    if (!canArm && !canSave) return { ok: false, reason: 'cannot_call_uno' };

    const next = clone(state);
    const p = next.players[playerIndex];
    if (canArm) {
      p.unoArmed = true;
      next.events = [makeEvent('uno_armed', { playerId: p.id, playerName: p.name })];
    } else {
      p.unoCalled = true;
      p.unoVulnerable = false;
      next.events = [makeEvent('uno_shout', { playerId: p.id, playerName: p.name })];
    }
    return { ok: true, state: next, events: next.events };
  }

  /**
   * Catch a player who dropped to 1 card without shouting UNO! (+2 penalty cards).
   */
  function catchUno(state, catcherIndex, targetIndex) {
    const U = getCardsAPI();
    if (!state || state.phase !== 'playing') return { ok: false, reason: 'game_over' };
    const target = state.players[targetIndex];
    const catcher = state.players[catcherIndex];
    if (!target || !catcher || catcherIndex === targetIndex) return { ok: false, reason: 'invalid_target' };
    if (!target.unoVulnerable || target.hand.length !== 1) return { ok: false, reason: 'not_vulnerable' };

    const next = clone(state);
    const victim = next.players[targetIndex];
    const penalty = drawFromDeck(next, 2);
    victim.hand = U.sortHand([...victim.hand, ...penalty]);
    victim.unoVulnerable = false;
    victim.unoCalled = false;
    victim.unoArmed = false;
    next.unoCatchesThisMatch = (next.unoCatchesThisMatch || 0) + 1;

    next.events = [makeEvent('uno_caught', {
      catcherId: catcher.id,
      catcherName: catcher.name,
      victimId: victim.id,
      victimIndex: targetIndex,
      victimName: victim.name,
      count: penalty.length,
    })];
    return { ok: true, state: next, events: next.events };
  }

  /* ------------------------------------------------------------------------
     AI BOT ENGINE — 2 Distinct Difficulty Levels (Easy & Hard)
     ------------------------------------------------------------------------ */

  function chooseBestColor(hand, level) {
    const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
    const weights = { red: 0, yellow: 0, green: 0, blue: 0 };
    for (const c of hand) {
      if (COLORS.includes(c.color)) {
        counts[c.color] += 1;
        weights[c.color] += 10 + (Number(c.points) || 0) * 0.4;
      }
    }
    if (level === 'easy' && Math.random() < 0.3) {
      return COLORS[Math.floor(Math.random() * 4)];
    }
    let best = COLORS[0];
    let bestScore = -1;
    for (const col of COLORS) {
      const score = level === 'hard' ? weights[col] : counts[col];
      if (score > bestScore) {
        bestScore = score;
        best = col;
      }
    }
    return best;
  }

  /**
   * Compute the next action for an AI bot (or AFK auto-play takeover).
   * Returns { type: 'first_wild' | 'play' | 'draw' | 'keep_drawn', cardId?, color?, shoutUno? }
   */
  function decideBotAction(state, playerIndex) {
    const bot = state.players[playerIndex];
    if (!bot) return { type: 'draw' };
    const level = bot.botLevel === 'hard' ? 'hard' : 'easy';

    // Handle opening Wild card color pick
    if (state.pendingFirstWild) {
      return { type: 'first_wild', color: chooseBestColor(bot.hand, level) };
    }

    // Handle freshly drawn playable card
    if (state.drawnCardPrompt && state.drawnCardPrompt.playerId === bot.id) {
      const drawn = bot.hand.find((c) => c.id === state.drawnCardPrompt.cardId);
      if (drawn && canPlayCard(state, playerIndex, drawn).ok) {
        // Hard bot may hold a Wild +4 if not urgent and has many cards, else plays it
        const remaining = bot.hand.filter((c) => c.id !== drawn.id);
        const shoutUno = bot.hand.length === 2 && (level === 'hard' ? Math.random() < 0.85 : Math.random() < 0.55);
        return {
          type: 'play',
          cardId: drawn.id,
          color: drawn.color === 'wild' ? chooseBestColor(remaining, level) : undefined,
          shoutUno,
        };
      }
      return { type: 'keep_drawn' };
    }

    const playable = getPlayableCards(state, playerIndex);
    if (playable.length === 0) {
      return { type: 'draw' };
    }

    // EASY BOT: friendly, slightly playful/random choices
    if (level === 'easy') {
      const nonWild = playable.filter((c) => c.color !== 'wild');
      const pool = nonWild.length > 0 && Math.random() < 0.78 ? nonWild : playable;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const remaining = bot.hand.filter((c) => c.id !== pick.id);
      const shoutUno = bot.hand.length === 2 && Math.random() < 0.55; // ~45% forgets UNO so players can catch!
      return {
        type: 'play',
        cardId: pick.id,
        color: pick.color === 'wild' ? chooseBestColor(remaining, 'easy') : undefined,
        shoutUno,
      };
    }

    // HARD BOT: strategic scoring
    const nextIdx = nextIndex(playerIndex, state.direction, state.players.length, 1);
    const nextPlayer = state.players[nextIdx];
    const danger = nextPlayer && nextPlayer.hand.length <= 2;

    // Color frequency in bot hand
    const colorCount = { red: 0, yellow: 0, green: 0, blue: 0 };
    for (const c of bot.hand) {
      if (colorCount[c.color] != null) colorCount[c.color] += 1;
    }

    let bestCard = playable[0];
    let bestScore = -9999;

    for (const c of playable) {
      let score = 0;

      // Never leave ourselves stuck with ONLY a +4 as our last card!
      if (bot.hand.length === 2) {
        const other = bot.hand.find((x) => x.id !== c.id);
        if (other && other.value === 'wild4') {
          score -= 500; // Strong penalty: play the +4 NOW while we have 2 cards!
        }
        if (c.value === 'wild4') {
          score += 220; // Dump +4 when at 2 cards so we can win cleanly with the other card!
        }
      }

      if (danger) {
        // Aggressively block a player about to win
        if (c.value === 'wild4') score += 95;
        else if (c.value === 'draw2') score += 88;
        else if (c.value === 'skip') score += 75;
        else if (c.value === 'reverse') score += state.players.length === 2 ? 75 : 55;
        else if (c.value === 'wild') score += 30;
        else score += 10 + (Number(c.points) || 0);
      } else {
        // Conserve wilds when safe; dump high points & dominant colors
        if (c.value === 'wild4') score -= 45;
        else if (c.value === 'wild') score -= 28;
        else if (c.type === 'action') score += 26 + (colorCount[c.color] || 0) * 4;
        else score += 18 + (Number(c.points) || 0) * 1.4 + (colorCount[c.color] || 0) * 5;
      }

      // Bonus for switching into our strongest color when changing color
      if (c.color !== 'wild' && c.color !== state.activeColor) {
        score += (colorCount[c.color] || 0) * 5 - (colorCount[state.activeColor] || 0) * 3;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCard = c;
      }
    }

    const remaining = bot.hand.filter((c) => c.id !== bestCard.id);
    const shoutUno = bot.hand.length === 2 && Math.random() < 0.85; // ~15% occasional slip for thrilling catches
    return {
      type: 'play',
      cardId: bestCard.id,
      color: bestCard.color === 'wild' ? chooseBestColor(remaining, 'hard') : undefined,
      shoutUno,
    };
  }

  /**
   * Execute one full AI Bot turn step cleanly.
   */
  function runBotStep(state, playerIndex) {
    let working = state;
    const allEvents = [];
    const decision = decideBotAction(working, playerIndex);

    if (decision.type === 'first_wild') {
      return chooseFirstWildColor(working, playerIndex, decision.color);
    }

    if (decision.type === 'play') {
      if (decision.shoutUno && working.players[playerIndex].hand.length === 2) {
        const armRes = callUno(working, playerIndex);
        if (armRes.ok) {
          working = armRes.state;
          allEvents.push(...armRes.events);
        }
      }
      const playRes = playCard(working, playerIndex, decision.cardId, decision.color);
      if (!playRes.ok) return playRes;
      return { ok: true, state: playRes.state, events: [...allEvents, ...playRes.events] };
    }

    if (decision.type === 'keep_drawn') {
      return keepDrawnCard(working, playerIndex);
    }

    // Draw
    const drawRes = drawCardAction(working, playerIndex);
    return drawRes;
  }

  global.UnoEngine = {
    COLORS,
    defaultSettings,
    createMatch,
    startNextRound,
    getTopDiscard,
    canPlayCard,
    getPlayableCards,
    canJumpIn,
    getJumpInCards,
    jumpInCard,
    findIdenticalDuplicate,
    autoChainIdenticalCard,
    chooseFirstWildColor,
    playCard,
    drawCardAction,
    keepDrawnCard,
    callUno,
    catchUno,
    decideBotAction,
    runBotStep,
    sumHandPoints,
  };
})(window);
