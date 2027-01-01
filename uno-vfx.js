/* ==========================================================================
   UNO PLAYFUL VFX & WEB AUDIO SFX ENGINE
   Zero-Build Production Module (exposes window.UnoVFX)
   - High-DPI auto-sleeping 2D Canvas Particle System
   - GPU-composited DOM stamps, card flight arcs, waves & emotes
   - Synthesized Web Audio API SFX (zero external audio files)
   ========================================================================== */

(function (global) {
  'use strict';

  const PALETTE = {
    red: { hex: '#FF2E4C', tint: 'rgba(255, 46, 76, 0.20)', name: 'Đỏ' },
    yellow: { hex: '#FFD000', tint: 'rgba(255, 208, 0, 0.24)', name: 'Vàng' },
    green: { hex: '#1EC95B', tint: 'rgba(30, 201, 91, 0.20)', name: 'Xanh lá' },
    blue: { hex: '#1C88FF', tint: 'rgba(28, 136, 255, 0.20)', name: 'Xanh dương' },
    wild: { hex: '#1C1E33', tint: 'rgba(28, 30, 51, 0.16)', name: 'Đổi màu' },
  };

  const RAINBOW = ['#FF2E4C', '#FFD000', '#1EC95B', '#1C88FF', '#FF5C77', '#57BCFF'];
  const EMOTE_LIST = ['😱', '🔥', '😂', '😈', '👏', '😭'];

  const config = {
    soundEnabled: true,
    intensity: 'full', // 'full' | 'lite'
    hapticsEnabled: true,
    shakeTargetSelector: null,
  };

  /* ------------------------------------------------------------------------
     Web Audio API Synthesizer (Warm Playful Boardgame SFX)
     ------------------------------------------------------------------------ */
  let audioCtx = null;

  function getAudio() {
    if (!config.soundEnabled) return null;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(opts) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime + (opts.delay || 0);
    const dur = opts.duration || 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(opts.freq || 440, now);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.volume ?? 0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoisePop(duration, volume, highpass) {
    const ctx = getAudio();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = highpass || 1400;
    const gain = ctx.createGain();
    gain.gain.value = volume || 0.14;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  const sfx = {
    cardPlay() {
      playNoisePop(0.06, 0.16, 1800);
      playTone({ type: 'triangle', freq: 340, freqEnd: 520, duration: 0.09, volume: 0.14 });
    },
    cardDraw(delay) {
      playTone({ type: 'sine', freq: 520, freqEnd: 290, duration: 0.07, volume: 0.09, delay: delay || 0 });
    },
    skip() {
      playTone({ type: 'sawtooth', freq: 420, freqEnd: 200, duration: 0.14, volume: 0.11 });
      playTone({ type: 'square', freq: 240, freqEnd: 150, duration: 0.16, volume: 0.09, delay: 0.08 });
    },
    reverse() {
      playTone({ type: 'sine', freq: 320, freqEnd: 740, duration: 0.13, volume: 0.14 });
      playTone({ type: 'sine', freq: 740, freqEnd: 460, duration: 0.13, volume: 0.12, delay: 0.1 });
    },
    stack(total) {
      const boost = Math.min(total || 2, 12) * 28;
      playNoisePop(0.08, 0.18, 900);
      playTone({ type: 'triangle', freq: 220 + boost, freqEnd: 440 + boost, duration: 0.14, volume: 0.16 });
      playTone({ type: 'triangle', freq: 330 + boost, freqEnd: 660 + boost, duration: 0.18, volume: 0.15, delay: 0.07 });
      if (total >= 6) {
        playTone({ type: 'sawtooth', freq: 440 + boost, freqEnd: 880 + boost, duration: 0.22, volume: 0.11, delay: 0.13 });
      }
    },
    wild() {
      [523, 659, 784, 1046].forEach((f, idx) => {
        playTone({ type: 'triangle', freq: f, duration: 0.14, volume: 0.12, delay: idx * 0.05 });
      });
    },
    wild4() {
      playNoisePop(0.11, 0.2, 700);
      [262, 330, 392, 523, 784].forEach((f, idx) => {
        playTone({ type: 'sawtooth', freq: f, duration: 0.16, volume: 0.09, delay: idx * 0.045 });
      });
    },
    locked() {
      playTone({ type: 'square', freq: 190, freqEnd: 145, duration: 0.1, volume: 0.09 });
      playTone({ type: 'square', freq: 165, freqEnd: 120, duration: 0.12, volume: 0.09, delay: 0.1 });
    },
    unoShout() {
      playTone({ type: 'triangle', freq: 587, duration: 0.12, volume: 0.18 });
      playTone({ type: 'triangle', freq: 880, duration: 0.14, volume: 0.18, delay: 0.09 });
      playTone({ type: 'sine', freq: 1175, duration: 0.3, volume: 0.2, delay: 0.18 });
    },
    unoCatch() {
      playTone({ type: 'sawtooth', freq: 660, freqEnd: 520, duration: 0.12, volume: 0.13 });
      playTone({ type: 'sawtooth', freq: 520, freqEnd: 330, duration: 0.22, volume: 0.14, delay: 0.11 });
    },
    emote() {
      playTone({ type: 'sine', freq: 460, freqEnd: 780, duration: 0.11, volume: 0.11 });
    },
    jumpIn() {
      playNoisePop(0.08, 0.2, 2200);
      playTone({ type: 'sawtooth', freq: 520, freqEnd: 1180, duration: 0.12, volume: 0.14 });
      playTone({ type: 'triangle', freq: 880, freqEnd: 1320, duration: 0.16, volume: 0.16, delay: 0.06 });
    },
    chat() {
      playTone({ type: 'sine', freq: 620, freqEnd: 840, duration: 0.08, volume: 0.08 });
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.09, 0.18, 0.28, 0.42, 0.52];
      notes.forEach((n, i) => {
        playTone({ type: 'triangle', freq: n, duration: i === 5 ? 0.42 : 0.16, volume: 0.16, delay: times[i] });
      });
    },
  };

  function haptic(pattern) {
    if (!config.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(pattern); } catch (_) {}
    }
  }

  /* ------------------------------------------------------------------------
     Auto-Sleeping 2D Canvas Particle Engine
     ------------------------------------------------------------------------ */
  let canvas = null;
  let ctx2d = null;
  let domLayer = null;
  let particles = [];
  let rafId = null;
  let lastTs = 0;

  function ensureLayers() {
    if (typeof document === 'undefined') return false;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'uno-vfx-canvas';
      canvas.className = 'uno-vfx-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      ctx2d = canvas.getContext('2d');
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas, { passive: true });
    }
    if (!domLayer) {
      domLayer = document.createElement('div');
      domLayer.id = 'uno-vfx-layer';
      domLayer.className = 'uno-vfx-layer';
      domLayer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(domLayer);
    }
    return true;
  }

  function resizeCanvas() {
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scaleCount(count) {
    if (prefersReducedMotion()) return Math.max(4, Math.round(count * 0.25));
    if (config.intensity === 'lite') return Math.max(6, Math.round(count * 0.45));
    return count;
  }

  function spawnParticles(list) {
    if (!ensureLayers()) return;
    particles.push(...list);
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tickParticles);
    }
  }

  function drawStar(ctx, size) {
    const inner = size * 0.34;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(inner, -inner, size, 0);
    ctx.quadraticCurveTo(inner, inner, 0, size);
    ctx.quadraticCurveTo(-inner, inner, -size, 0);
    ctx.quadraticCurveTo(-inner, -inner, 0, -size);
    ctx.closePath();
    ctx.fill();
  }

  function tickParticles(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    ctx2d.clearRect(0, 0, window.innerWidth, window.innerHeight);

    const alive = [];
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) continue;

      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.wobble) {
        p.x += Math.sin(p.age * p.wobbleSpeed + p.phase) * p.wobble * dt;
      }

      const progress = p.age / p.life;
      const alpha = progress < 0.12
        ? progress / 0.12
        : 1 - Math.pow((progress - 0.12) / 0.88, 1.8);

      ctx2d.save();
      ctx2d.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx2d.translate(p.x, p.y);
      ctx2d.rotate(p.rot);
      ctx2d.fillStyle = p.color;

      if (p.shape === 'confetti') {
        const tilt = Math.cos(p.age * p.flipSpeed + p.phase);
        ctx2d.scale(1, Math.max(0.22, Math.abs(tilt)));
        ctx2d.fillRect(-p.size * 0.65, -p.size * 0.4, p.size * 1.3, p.size * 0.8);
      } else if (p.shape === 'star') {
        drawStar(ctx2d, p.size);
      } else if (p.shape === 'spark') {
        ctx2d.fillRect(-p.size * 1.4, -p.size * 0.25, p.size * 2.8, p.size * 0.5);
      } else {
        ctx2d.beginPath();
        ctx2d.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx2d.fill();
      }

      ctx2d.restore();
      alive.push(p);
    }

    particles = alive;
    if (particles.length > 0) {
      rafId = requestAnimationFrame(tickParticles);
    } else {
      ctx2d.clearRect(0, 0, window.innerWidth, window.innerHeight);
      rafId = null;
    }
  }

  function emitBurst(x, y, opts) {
    const o = opts || {};
    const count = scaleCount(o.count || 16);
    const colors = o.colors || RAINBOW;
    const speedMin = o.speedMin ?? 110;
    const speedMax = o.speedMax ?? 360;
    const shapes = o.shapes || ['star', 'dot', 'confetti'];
    const batch = [];

    for (let i = 0; i < count; i++) {
      const angle = o.angle != null
        ? o.angle + (Math.random() - 0.5) * (o.spread ?? Math.PI * 0.6)
        : Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      batch.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + (o.lift || 0),
        gravity: o.gravity ?? 480,
        drag: o.drag ?? 0.94,
        size: (o.sizeMin ?? 5) + Math.random() * ((o.sizeMax ?? 10) - (o.sizeMin ?? 5)),
        color: colors[i % colors.length],
        shape: shapes[i % shapes.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        flipSpeed: 7 + Math.random() * 6,
        wobble: o.wobble || 0,
        wobbleSpeed: 4 + Math.random() * 4,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        life: (o.lifeMin ?? 0.45) + Math.random() * ((o.lifeMax ?? 0.85) - (o.lifeMin ?? 0.45)),
      });
    }
    spawnParticles(batch);
  }

  /* ------------------------------------------------------------------------
     Geometry & DOM Helpers
     ------------------------------------------------------------------------ */
  function getPoint(target) {
    if (target && typeof target.x === 'number' && typeof target.y === 'number') {
      return { x: target.x, y: target.y };
    }
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
    }
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }

  function addTransientNode(el, fallbackMs) {
    if (!ensureLayers()) return;
    domLayer.appendChild(el);
    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    el.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, fallbackMs || 1600);
  }

  function triggerShake(level, customTarget) {
    if (prefersReducedMotion() || config.intensity === 'lite') return;
    const target = customTarget || (config.shakeTargetSelector && document.querySelector(config.shakeTargetSelector));
    if (!target) return;
    const cls = `uno-vfx-shake-${level || 'sm'}`;
    target.classList.remove('uno-vfx-shake-sm', 'uno-vfx-shake-md', 'uno-vfx-shake-lg');
    void target.offsetWidth;
    target.classList.add(cls);
    setTimeout(() => target.classList.remove(cls), 520);
  }

  function spawnWave(x, y, colorHex, tint, scale, duration) {
    const wave = document.createElement('div');
    wave.className = 'uno-vfx-wave';
    wave.style.setProperty('--x', `${x}px`);
    wave.style.setProperty('--y', `${y}px`);
    wave.style.setProperty('--vfx-color', colorHex);
    wave.style.setProperty('--vfx-tint', tint);
    wave.style.setProperty('--vfx-scale', String(scale || 4.8));
    wave.style.setProperty('--vfx-dur', `${duration || 540}ms`);
    addTransientNode(wave, (duration || 540) + 120);
  }

  function spawnStamp(x, y, innerHTML, opts) {
    const o = opts || {};
    const safeX = Math.max(110, Math.min((window.innerWidth || 390) - 110, x));
    const safeY = Math.max(64, Math.min((window.innerHeight || 800) - 64, y));
    const wrap = document.createElement('div');
    wrap.className = 'uno-vfx-stamp';
    wrap.style.setProperty('--x', `${safeX}px`);
    wrap.style.setProperty('--y', `${safeY}px`);
    const inner = document.createElement('div');
    inner.className = 'uno-vfx-stamp-inner';
    inner.style.setProperty('--vfx-dur', `${o.duration || 980}ms`);
    inner.style.setProperty('--vfx-rot', `${o.rot ?? -8}deg`);
    inner.innerHTML = innerHTML;
    wrap.appendChild(inner);
    addTransientNode(wrap, (o.duration || 980) + 160);
  }

  /* ------------------------------------------------------------------------
     12 Signature UNO VFX Triggers
     ------------------------------------------------------------------------ */

  /**
   * 1. Card Flight & Discard Slam (works for normal cards & draw flights)
   */
  function flyCard(opts) {
    if (!ensureLayers()) return;
    const from = getPoint(opts.from);
    const to = getPoint(opts.to);
    const w = opts.width || (from.rect ? Math.min(from.rect.width, 92) : 78);
    const h = w * 1.5;
    const dur = opts.duration || 320;

    const ghost = document.createElement('div');
    ghost.className = 'uno-vfx-fly-card';
    ghost.style.width = `${w}px`;
    ghost.style.height = `${h}px`;
    ghost.innerHTML = opts.svgHTML || '';
    domLayer.appendChild(ghost);

    const startX = from.x - w / 2;
    const startY = from.y - h / 2;
    const endX = to.x - w / 2;
    const endY = to.y - h / 2;
    const midX = (startX + endX) / 2 + (opts.arcX || 0);
    const midY = Math.min(startY, endY) - (opts.arcLift ?? 42);
    const rotEnd = opts.rotEnd ?? ((Math.random() - 0.5) * 14);

    const anim = ghost.animate([
      { transform: `translate3d(${startX}px, ${startY}px, 0) scale(0.95) rotate(${opts.rotStart || -6}deg)`, opacity: 0.96 },
      { transform: `translate3d(${midX}px, ${midY}px, 0) scale(1.1) rotate(${rotEnd * 0.4}deg)`, opacity: 1, offset: 0.52 },
      { transform: `translate3d(${endX}px, ${endY}px, 0) scale(1) rotate(${rotEnd}deg)`, opacity: 1 },
    ], {
      duration: dur,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    });

    anim.onfinish = () => {
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (typeof opts.onLand === 'function') opts.onLand();
    };
  }

  function playCard(opts) {
    const o = opts || {};
    const colorKey = PALETTE[o.color] ? o.color : 'red';
    const pal = PALETTE[colorKey];
    const toPt = getPoint(o.to);
    const discardEl = typeof o.to === 'string' ? document.querySelector(o.to) : o.to;

    sfx.cardPlay();
    haptic(12);

    const onLand = () => {
      if (discardEl && discardEl.classList) {
        discardEl.style.setProperty('--slam-rot', `${((Math.random() - 0.5) * 12).toFixed(1)}deg`);
        discardEl.classList.remove('uno-vfx-slam');
        void discardEl.offsetWidth;
        discardEl.classList.add('uno-vfx-slam');
      }
      spawnWave(toPt.x, toPt.y, pal.hex, pal.tint, 3.8, 460);
      emitBurst(toPt.x, toPt.y, {
        count: 14,
        colors: colorKey === 'wild' ? RAINBOW : [pal.hex, '#FFFFFF', '#FFD000'],
        speedMin: 80,
        speedMax: 250,
        gravity: 340,
        shapes: ['star', 'dot'],
        sizeMin: 4,
        sizeMax: 8,
        lifeMin: 0.36,
        lifeMax: 0.65,
      });
      if (typeof o.onLand === 'function') o.onLand();
    };

    if (o.from && o.svgHTML) {
      flyCard({ from: o.from, to: o.to, svgHTML: o.svgHTML, duration: 290, onLand });
    } else {
      onLand();
    }
  }

  /**
   * 2. Draw Cards Staccato Flight (1..N cards from Draw Pile to Player)
   */
  function drawCards(opts) {
    const o = opts || {};
    const count = Math.min(Math.max(o.count || 1, 1), 8);
    const backSVG = o.backSVG || (global.UnoCards ? global.UnoCards.renderCardBackSVG() : '');
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        sfx.cardDraw(0);
        flyCard({
          from: o.from,
          to: o.to,
          svgHTML: backSVG,
          width: 64,
          duration: 280,
          arcLift: 24 + (i % 3) * 10,
          arcX: (i - (count - 1) / 2) * 12,
          rotStart: -8,
          rotEnd: (i - (count - 1) / 2) * 5,
        });
      }, i * 85);
    }
  }

  /**
   * 3. Skip (Cấm lượt) — Bold Slash Icon & Avatar Warning
   */
  function skip(opts) {
    const o = opts || {};
    const pal = PALETTE[o.color] || PALETTE.red;
    const center = getPoint(o.center);
    const victimPt = o.victim ? getPoint(o.victim) : center;
    const victimEl = typeof o.victim === 'string' ? document.querySelector(o.victim) : o.victim;

    sfx.skip();
    haptic([18, 30, 18]);
    triggerShake('sm', o.shakeTarget);

    spawnWave(center.x, center.y, pal.hex, pal.tint, 4.4, 520);
    emitBurst(victimPt.x, victimPt.y, {
      count: 16,
      colors: [pal.hex, '#111827', '#FFFFFF'],
      speedMin: 90,
      speedMax: 260,
      shapes: ['spark', 'dot'],
    });

    if (victimEl && victimEl.classList) {
      victimEl.style.setProperty('--alert-color', pal.hex);
      victimEl.classList.remove('uno-vfx-avatar-alert');
      void victimEl.offsetWidth;
      victimEl.classList.add('uno-vfx-avatar-alert');
    }

    const label = o.victimName ? `${o.victimName} MẤT LƯỢT!` : 'CẤM LƯỢT!';
    spawnStamp(victimPt.x, victimPt.y, `
      <svg width="68" height="68" viewBox="0 0 80 80">
        <circle cx="43" cy="44" r="28" fill="none" stroke="#111827" stroke-width="13"/>
        <line x1="24" y1="25" x2="62" y2="63" stroke="#111827" stroke-width="13" stroke-linecap="round"/>
        <circle cx="40" cy="40" r="28" fill="none" stroke="#111827" stroke-width="14"/>
        <line x1="21" y1="21" x2="59" y2="59" stroke="#111827" stroke-width="14" stroke-linecap="round"/>
        <circle cx="40" cy="40" r="28" fill="none" stroke="${pal.hex}" stroke-width="8.5"/>
        <line x1="21" y1="21" x2="59" y2="59" stroke="${pal.hex}" stroke-width="8.5" stroke-linecap="round"/>
      </svg>
      <div class="uno-vfx-pill" style="--vfx-bg:${pal.hex};--vfx-fg:#FFFFFF;">${label}</div>
    `, { duration: 1050, rot: -10 });
  }

  /**
   * 4. Reverse (Đổi chiều) — Twin Swirling Arrows Vortex
   */
  function reverse(opts) {
    const o = opts || {};
    const pal = PALETTE[o.color] || PALETTE.blue;
    const pt = getPoint(o.center);
    const ccw = o.direction === -1;

    sfx.reverse();
    haptic(20);
    spawnWave(pt.x, pt.y, pal.hex, pal.tint, 4.6, 560);

    const vortex = document.createElement('div');
    vortex.className = 'uno-vfx-vortex';
    vortex.style.setProperty('--x', `${pt.x}px`);
    vortex.style.setProperty('--y', `${pt.y}px`);
    vortex.style.setProperty('--vfx-deg', ccw ? '-360deg' : '360deg');
    const flip = ccw ? 'transform="scale(-1,1) translate(-180,0)"' : '';
    vortex.innerHTML = `
      <svg viewBox="0 0 180 180" width="176" height="176">
        <g ${flip}>
          <path d="M 38 90 A 52 52 0 0 1 132 58" fill="none" stroke="#111827" stroke-width="16" stroke-linecap="round"/>
          <path d="M 38 90 A 52 52 0 0 1 132 58" fill="none" stroke="${pal.hex}" stroke-width="10" stroke-linecap="round"/>
          <polygon points="145,76 116,66 138,42" fill="${pal.hex}" stroke="#111827" stroke-width="4" stroke-linejoin="round"/>
          <path d="M 142 90 A 52 52 0 0 1 48 122" fill="none" stroke="#111827" stroke-width="16" stroke-linecap="round"/>
          <path d="M 142 90 A 52 52 0 0 1 48 122" fill="none" stroke="${pal.hex}" stroke-width="10" stroke-linecap="round"/>
          <polygon points="35,104 64,114 42,138" fill="${pal.hex}" stroke="#111827" stroke-width="4" stroke-linejoin="round"/>
        </g>
      </svg>
    `;
    addTransientNode(vortex, 900);

    emitBurst(pt.x, pt.y, {
      count: 20,
      colors: [pal.hex, '#FFFFFF', '#FFD000'],
      speedMin: 120,
      speedMax: 300,
      gravity: 160,
      shapes: ['star', 'spark'],
    });

    spawnStamp(pt.x, pt.y + 44, `
      <div class="uno-vfx-pill" style="--vfx-bg:#111827;--vfx-fg:#FFFFFF;">
        ${o.isTwoPlayer ? 'ĐỔI CHIỀU = ĐI TIẾP!' : (ccw ? '↺ NGƯỢC CHIỀU' : '↻ THUẬN CHIỀU')}
      </div>
    `, { duration: 920, rot: 0 });
  }

  /**
   * 5. Escalating Draw Stack (+2, +4, +6, +8... COMBO!)
   */
  function drawStack(opts) {
    const o = opts || {};
    const total = o.total || 2;
    const pal = PALETTE[o.color] || PALETTE.red;
    const pt = getPoint(o.center);
    const isMega = total >= 6;

    sfx.stack(total);
    haptic(isMega ? [25, 35, 35, 35, 50] : total >= 4 ? [22, 30, 30] : 22);
    triggerShake(isMega ? 'lg' : total >= 4 ? 'md' : 'sm', o.shakeTarget);

    spawnWave(pt.x, pt.y, isMega ? '#FFD000' : pal.hex, pal.tint, isMega ? 6.2 : 4.8, 600);
    if (isMega) {
      setTimeout(() => spawnWave(pt.x, pt.y, '#FF2E4C', 'rgba(255,46,76,0.18)', 5.6, 560), 110);
    }

    emitBurst(pt.x, pt.y, {
      count: isMega ? 48 : total >= 4 ? 28 : 18,
      colors: isMega ? RAINBOW : [pal.hex, '#FFD000', '#FFFFFF'],
      speedMin: 140,
      speedMax: isMega ? 520 : 360,
      gravity: 420,
      shapes: ['star', 'confetti', 'spark'],
      sizeMin: 5,
      sizeMax: isMega ? 13 : 10,
      lifeMin: 0.55,
      lifeMax: 1.05,
    });

    const sub = total >= 8
      ? 'HỦY DIỆT CỘNG DỒN!'
      : total >= 6
        ? 'COMBO CỘNG DỒN!'
        : total === 4
          ? 'CHỒNG PHẠT +4!'
          : 'PHẠT RÚT BÀI!';

    spawnStamp(pt.x, pt.y, `
      <div class="uno-vfx-stack-badge ${isMega ? 'is-mega' : ''}" style="--vfx-color:${pal.hex};">+${total}</div>
      <div class="uno-vfx-pill" style="--vfx-bg:#111827;--vfx-fg:#FFD000;">${sub}</div>
    `, { duration: isMega ? 1200 : 960, rot: -7 });
  }

  /**
   * 6. Wild Color Switch — Rainbow Spark + Soft Chosen Color Wave
   */
  function wildColor(opts) {
    const o = opts || {};
    const pal = PALETTE[o.color] || PALETTE.blue;
    const pt = getPoint(o.center);

    sfx.wild();
    haptic(18);

    const wash = document.createElement('div');
    wash.className = 'uno-vfx-wash';
    wash.style.setProperty('--x', `${pt.x}px`);
    wash.style.setProperty('--y', `${pt.y}px`);
    wash.style.setProperty('--vfx-color', pal.hex);
    addTransientNode(wash, 820);

    spawnWave(pt.x, pt.y, pal.hex, pal.tint, 5.6, 620);
    emitBurst(pt.x, pt.y, {
      count: 26,
      colors: [pal.hex, pal.hex, '#FFFFFF', '#FFD000'],
      speedMin: 110,
      speedMax: 350,
      gravity: 240,
      shapes: ['star', 'dot', 'confetti'],
      sizeMin: 5,
      sizeMax: 10,
    });

    spawnStamp(pt.x, pt.y, `
      <div class="uno-vfx-pill" style="--vfx-bg:${pal.hex};--vfx-fg:${o.color === 'yellow' ? '#111827' : '#FFFFFF'};font-size:16px;padding:8px 18px;">
        ĐỔI SANG MÀU ${pal.name.toUpperCase()}
      </div>
    `, { duration: 980, rot: 0 });
  }

  /**
   * 7. Wild +4 — 4-Color Fan Card Explosion + Rainbow Shockwave
   */
  function wild4(opts) {
    const o = opts || {};
    const pt = getPoint(o.center);
    const total = o.total || 4;
    const chosen = o.color && PALETTE[o.color] ? PALETTE[o.color] : null;

    sfx.wild4();
    haptic([24, 30, 42]);
    triggerShake(total >= 8 ? 'lg' : 'md', o.shakeTarget);

    // Spawn 4 fanned rainbow mini cards exploding outward
    const fans = [
      { color: '#FF2E4C', dx: -82, dy: -44, rot: '-32deg' },
      { color: '#1C88FF', dx: -28, dy: -78, rot: '-12deg' },
      { color: '#FFD000', dx: 30, dy: -76, rot: '14deg' },
      { color: '#1EC95B', dx: 82, dy: -42, rot: '34deg' },
    ];
    if (ensureLayers()) {
      fans.forEach((f, idx) => {
        const c = document.createElement('div');
        c.className = 'uno-vfx-fan-card';
        c.style.setProperty('--x', `${pt.x}px`);
        c.style.setProperty('--y', `${pt.y}px`);
        c.style.setProperty('--dx', `${f.dx}px`);
        c.style.setProperty('--dy', `${f.dy}px`);
        c.style.setProperty('--rot', f.rot);
        c.style.setProperty('--fan-color', f.color);
        c.style.animationDelay = `${idx * 35}ms`;
        c.innerHTML = `<div class="uno-vfx-fan-card-face"><div class="uno-vfx-fan-card-oval"></div></div>`;
        addTransientNode(c, 960);
      });
    }

    spawnWave(pt.x, pt.y, chosen ? chosen.hex : '#FF2E4C', 'rgba(255, 208, 0, 0.2)', 6.0, 650);
    emitBurst(pt.x, pt.y, {
      count: 42,
      colors: RAINBOW,
      speedMin: 150,
      speedMax: 470,
      gravity: 400,
      shapes: ['star', 'confetti', 'spark'],
      sizeMin: 6,
      sizeMax: 12,
      lifeMin: 0.55,
      lifeMax: 1.05,
    });

    const label = chosen ? `ĐỔI MÀU ${chosen.name.toUpperCase()}!` : 'ĐỔI MÀU +4!';
    spawnStamp(pt.x, pt.y + 10, `
      <div class="uno-vfx-stack-badge is-mega">+${total}</div>
      <div class="uno-vfx-pill" style="--vfx-bg:${chosen ? chosen.hex : '#111827'};--vfx-fg:${o.color === 'yellow' ? '#111827' : '#FFFFFF'};">${label}</div>
    `, { duration: 1180, rot: -6 });
  }

  /**
   * 8. Locked Wild +4 as Last Card (Custom Rule Feedback!)
   */
  function lockedLast4(opts) {
    const o = opts || {};
    const cardEl = typeof o.card === 'string' ? document.querySelector(o.card) : o.card;
    const drawEl = typeof o.drawPile === 'string' ? document.querySelector(o.drawPile) : o.drawPile;
    const pt = getPoint(cardEl || o.center);

    sfx.locked();
    haptic([20, 40, 20]);

    if (cardEl && cardEl.classList) {
      cardEl.classList.remove('uno-vfx-reject');
      void cardEl.offsetWidth;
      cardEl.classList.add('uno-vfx-reject');
      setTimeout(() => cardEl.classList.remove('uno-vfx-reject'), 460);
    }

    if (drawEl && drawEl.classList) {
      drawEl.classList.remove('uno-vfx-beacon');
      void drawEl.offsetWidth;
      drawEl.classList.add('uno-vfx-beacon');
      setTimeout(() => drawEl.classList.remove('uno-vfx-beacon'), 1400);
    }

    spawnStamp(pt.x, pt.y - 36, `
      <div class="uno-vfx-pill" style="--vfx-bg:#111827;--vfx-fg:#FFD000;">
        🔒 CẤM +4 ĐÁNH CUỐI — RÚT 1 LÁ!
      </div>
    `, { duration: 1150, rot: 0 });
  }

  /**
   * 9. UNO! Golden Sunburst Callout
   */
  function unoShout(opts) {
    const o = opts || {};
    const pt = getPoint(o.center);

    sfx.unoShout();
    haptic([20, 25, 45]);
    triggerShake('md', o.shakeTarget);

    const burst = document.createElement('div');
    burst.className = 'uno-vfx-sunburst';
    burst.style.setProperty('--x', `${pt.x}px`);
    burst.style.setProperty('--y', `${pt.y}px`);
    burst.innerHTML = `
      <svg viewBox="0 0 240 240" width="240" height="240">
        <g class="uno-vfx-rays" opacity="0.9">
          ${Array.from({ length: 12 }, (_, i) =>
            `<polygon points="120,120 110,16 130,16" fill="${i % 2 === 0 ? '#FFD000' : '#FF2E4C'}" opacity="0.28" transform="rotate(${i * 30} 120 120)"/>`
          ).join('')}
        </g>
        <ellipse cx="120" cy="120" rx="84" ry="56" transform="rotate(-14 120 120)" fill="#FFD000" stroke="#111827" stroke-width="6"/>
        <ellipse cx="120" cy="120" rx="76" ry="48" transform="rotate(-14 120 120)" fill="#FF2E4C" stroke="#FFFFFF" stroke-width="3.5"/>
        <g transform="rotate(-14 120 120)">
          <text x="124" y="126" text-anchor="middle" dominant-baseline="central" font-family="ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" font-size="52" font-weight="900" fill="#111827" stroke="#111827" stroke-width="11" stroke-linejoin="round" paint-order="stroke">UNO!</text>
          <text x="120" y="121" text-anchor="middle" dominant-baseline="central" font-family="ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" font-size="52" font-weight="900" fill="#FFD400" stroke="#111827" stroke-width="7" stroke-linejoin="round" paint-order="stroke">UNO!</text>
        </g>
      </svg>
    `;
    addTransientNode(burst, 1280);

    if (o.playerName) {
      spawnStamp(pt.x, pt.y + 74, `
        <div class="uno-vfx-pill" style="--vfx-bg:#111827;--vfx-fg:#FFD000;">${o.playerName} CÒN 1 LÁ!</div>
      `, { duration: 1120, rot: 0 });
    }

    emitBurst(pt.x, pt.y, {
      count: 40,
      colors: ['#FFD000', '#FF2E4C', '#FFFFFF', '#1C88FF', '#1EC95B'],
      speedMin: 160,
      speedMax: 460,
      gravity: 340,
      shapes: ['star', 'confetti'],
      sizeMin: 6,
      sizeMax: 12,
      lifeMin: 0.6,
      lifeMax: 1.15,
    });
  }

  /**
   * 10. Catch Forgot-UNO Penalty (+2 Slam!)
   */
  function unoCatch(opts) {
    const o = opts || {};
    const pt = getPoint(o.victim || o.center);
    const victimEl = typeof o.victim === 'string' ? document.querySelector(o.victim) : o.victim;

    sfx.unoCatch();
    haptic([30, 35, 30, 35]);
    triggerShake('md', o.shakeTarget);

    if (victimEl && victimEl.classList) {
      victimEl.style.setProperty('--alert-color', '#FF2E4C');
      victimEl.classList.remove('uno-vfx-avatar-alert');
      void victimEl.offsetWidth;
      victimEl.classList.add('uno-vfx-avatar-alert');
    }

    spawnWave(pt.x, pt.y, '#FF2E4C', 'rgba(255, 46, 76, 0.24)', 5.0, 560);
    emitBurst(pt.x, pt.y, {
      count: 28,
      colors: ['#FF2E4C', '#FFD000', '#111827'],
      speedMin: 130,
      speedMax: 380,
      shapes: ['spark', 'star'],
    });

    const victimName = o.victimName ? `${o.victimName} quên hô UNO!` : 'QUÊN HÔ UNO!';
    spawnStamp(pt.x, pt.y, `
      <div class="uno-vfx-catch-stamp">🚨 BẮT UNO! +2</div>
      <div class="uno-vfx-pill" style="--vfx-bg:#111827;--vfx-fg:#FFFFFF;">${victimName}</div>
    `, { duration: 1220, rot: -6 });

    if (o.drawPile && o.victim) {
      drawCards({ from: o.drawPile, to: o.victim, count: 2 });
    }
  }

  /**
   * 11. Floating Online Reaction Emote
   */
  function emote(opts) {
    const o = opts || {};
    const pt = getPoint(o.anchor || o.center);
    const emoji = o.emoji || EMOTE_LIST[0];

    sfx.emote();
    if (!ensureLayers()) return;

    const el = document.createElement('div');
    el.className = 'uno-vfx-emote';
    el.style.setProperty('--x', `${pt.x + (Math.random() - 0.5) * 26}px`);
    el.style.setProperty('--y', `${pt.y}px`);
    el.style.setProperty('--sway', `${(Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 10)}px`);
    el.innerHTML = `
      <div class="uno-vfx-emote-bubble">${emoji}</div>
      ${o.sender ? `<div class="uno-vfx-emote-tag">${o.sender}</div>` : ''}
    `;
    addTransientNode(el, 1550);

    emitBurst(pt.x, pt.y - 14, {
      count: 6,
      colors: RAINBOW,
      speedMin: 50,
      speedMax: 130,
      gravity: 120,
      shapes: ['star', 'dot'],
      sizeMin: 3.5,
      sizeMax: 6,
      lifeMin: 0.35,
      lifeMax: 0.55,
    });
  }

  /**
   * 12. Victory Dual Confetti Cannons + Crown Celebration
   */
  function victory(opts) {
    const o = opts || {};
    const w = window.innerWidth;
    const h = window.innerHeight;
    const center = getPoint(o.center || { x: w / 2, y: h * 0.42 });

    sfx.victory();
    haptic([25, 40, 25, 40, 60]);

    const fireSalvo = (delayMs, count) => {
      setTimeout(() => {
        // Left cannon shooting up-right
        emitBurst(w * 0.08, h * 0.88, {
          count,
          angle: -Math.PI * 0.33,
          spread: 0.52,
          speedMin: 480,
          speedMax: 860,
          gravity: 540,
          drag: 0.965,
          wobble: 38,
          colors: RAINBOW,
          shapes: ['confetti', 'confetti', 'star'],
          sizeMin: 7,
          sizeMax: 13,
          lifeMin: 1.4,
          lifeMax: 2.3,
        });
        // Right cannon shooting up-left
        emitBurst(w * 0.92, h * 0.88, {
          count,
          angle: -Math.PI * 0.67,
          spread: 0.52,
          speedMin: 480,
          speedMax: 860,
          gravity: 540,
          drag: 0.965,
          wobble: 38,
          colors: RAINBOW,
          shapes: ['confetti', 'confetti', 'star'],
          sizeMin: 7,
          sizeMax: 13,
          lifeMin: 1.4,
          lifeMax: 2.3,
        });
      }, delayMs);
    };

    fireSalvo(0, 44);
    fireSalvo(360, 34);
    fireSalvo(760, 28);

    if (o.showBanner !== false) {
      const title = o.winnerName ? `${o.winnerName} CHIẾN THẮNG!` : 'CHIẾN THẮNG RỰC RỠ!';
      spawnStamp(center.x, center.y, `
        <div style="font-size:48px;line-height:1;filter:drop-shadow(0 6px 10px rgba(15,23,42,0.22));">🏆</div>
        <div class="uno-vfx-pill" style="--vfx-bg:#FFD000;--vfx-fg:#111827;font-size:18px;padding:9px 20px;border-color:#111827;">${title}</div>
      `, { duration: 1800, rot: -3 });
    }
  }

  /**
   * 13. Jump-In (Cướp lượt nhanh!) Electric Slam VFX
   */
  function jumpIn(opts) {
    const o = opts || {};
    const pt = getPoint(o.center);
    const pal = PALETTE[o.color] || PALETTE.yellow;

    sfx.jumpIn();
    haptic([18, 22, 35]);
    triggerShake('md', o.shakeTarget);

    spawnWave(pt.x, pt.y, '#7C3AED', 'rgba(124, 58, 237, 0.22)', 5.8, 540);
    setTimeout(() => spawnWave(pt.x, pt.y, '#FFD000', 'rgba(255, 208, 0, 0.24)', 4.6, 460), 80);
    emitBurst(pt.x, pt.y, {
      count: 34,
      colors: ['#FFD000', '#7C3AED', '#EC4899', pal.hex, '#FFFFFF'],
      speedMin: 150,
      speedMax: 440,
      gravity: 340,
      shapes: ['spark', 'star', 'confetti'],
      sizeMin: 5,
      sizeMax: 11,
    });

    const title = o.isDoubleCombo ? '⚡ COMBO ĐÔI ×2!' : '⚡ CƯỚP LƯỢT!';
    const who = o.isDoubleCombo
      ? (o.playerName ? `${o.playerName} TỰ XẢ ĐÔI TRÙNG!` : 'TỰ ĐÁNH ĐÔI CƯỚP LƯỢT!')
      : (o.playerName ? `${o.playerName} CƯỚP LƯỢT!` : 'CƯỚP LƯỢT NHANH!');
    spawnStamp(pt.x, pt.y, `
      <div class="uno-vfx-jumpin-stamp">${title}</div>
      <div class="uno-vfx-pill" style="--vfx-bg:#111827;--vfx-fg:#FFD400;">${who}</div>
    `, { duration: 1180, rot: -5 });
  }

  /**
   * 14. Nối Từ-style Comic Emotion Overlay directly on Player Avatar (3.5s)
   */
  const activeEmoNodes = new Map();
  function avatarEmotion(opts) {
    const o = opts || {};
    if (!ensureLayers()) return;
    const pt = getPoint(o.anchor || o.center);
    const key = String(o.playerId || 'anon');

    if (o.silent !== true) sfx.emote();

    // Replace previous emotion on same avatar cleanly
    const prev = activeEmoNodes.get(key);
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev);

    const vw = window.innerWidth;
    const clampedX = Math.max(42, Math.min(vw - 42, pt.x));
    const el = document.createElement('div');
    el.className = 'avatar-emo-overlay';
    el.style.setProperty('--x', `${clampedX}px`);
    el.style.setProperty('--y', `${pt.y}px`);
    if (o.stickerPath) {
      el.innerHTML = `<img src="${o.stickerPath}" alt="${o.phrase || ''}" />${o.phrase ? `<span class="avatar-emo-caption">${o.phrase}</span>` : ''}`;
    } else {
      el.innerHTML = `<span style="font-size:32px;line-height:1;">${o.emoji || '🔥'}</span>`;
    }
    activeEmoNodes.set(key, el);
    addTransientNode(el, 3600);

    spawnWave(pt.x, pt.y, '#FFD000', 'rgba(255, 208, 0, 0.22)', 2.4, 420);
    emitBurst(pt.x, pt.y, {
      count: 10,
      colors: ['#FFD000', '#FF2E4C', '#1C88FF', '#1EC95B'],
      speedMin: 60,
      speedMax: 160,
      gravity: 150,
      shapes: ['star', 'dot'],
      sizeMin: 4,
      sizeMax: 7,
      lifeMin: 0.35,
      lifeMax: 0.6,
    });
  }

  /**
   * 15. Compact Speech Bubble right BELOW Player Avatar (clamped inside viewport!)
   */
  const activeChatBubbles = new Map();
  function avatarChatBubble(opts) {
    const o = opts || {};
    if (!ensureLayers() || !o.text) return;
    const pt = getPoint(o.anchor || o.center);
    const key = String(o.playerId || 'anon');

    if (o.silent !== true) sfx.chat();

    const prev = activeChatBubbles.get(key);
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev);

    const el = document.createElement('div');
    el.className = 'avatar-chat-bubble';
    const body = document.createElement('span');
    body.textContent = String(o.text).trim().slice(0, 100);
    el.appendChild(body);
    activeChatBubbles.set(key, el);
    addTransientNode(el, 4950);

    const seat = o.anchor?.closest?.('.ring-seat');
    const rect = pt.rect || { left: pt.x, right: pt.x, bottom: pt.y, top: pt.y };
    const self = o.anchor?.id === 'my-seat-anchor';
    const w = el.offsetWidth, h = el.offsetHeight;
    const vw = window.innerWidth;
    let x = pt.x;
    let y = (seat?.getBoundingClientRect().bottom ?? rect.bottom) + 7;
    if (self) {
      el.classList.add('above');
      y = rect.top - h - 10;
    } else if (o.anchor?.hasAttribute?.('data-lobby-av') ||
        (seat && vw > 360 && (pt.x < vw * .3 || pt.x > vw * .7) &&
        rect.bottom + h + 30 > document.getElementById('arena-ring').getBoundingClientRect().top)) {
      const left = pt.x > vw / 2;
      el.classList.add('side');
      el.classList.toggle('left', left);
      x = left ? rect.left - w / 2 - 9 : rect.right + w / 2 + 9;
      y = pt.y - h / 2;
    }
    if (seat && !el.classList.contains('side')) {
      const pileTop = document.getElementById('draw-pile-slot').getBoundingClientRect().top;
      if (y + h > pileTop && pt.x > vw * .33 && pt.x < vw * .67) {
        el.classList.add('side');
        x = rect.right + w / 2 + 8;
        y = rect.top;
      }
    }
    const cx = Math.max(w / 2 + 6, Math.min(vw - w / 2 - 6, x));
    el.style.setProperty('--x', cx + 'px');
    el.style.setProperty('--y', Math.max(6, Math.min(window.innerHeight - h - 6, y)) + 'px');
    el.style.setProperty('--tail-x', Math.max(12, Math.min(w - 12, pt.x - cx + w / 2)) + 'px');
    setTimeout(() => {
      if (activeChatBubbles.get(key) === el) activeChatBubbles.delete(key);
    }, 5000);
  }

  function setConfig(partial) {
    Object.assign(config, partial || {});
  }

  function getConfig() {
    return { ...config };
  }

  global.UnoVFX = {
    PALETTE,
    EMOTE_LIST,
    sfx,
    setConfig,
    getConfig,
    playCard,
    drawCards,
    skip,
    reverse,
    drawStack,
    wildColor,
    wild4,
    lockedLast4,
    unoShout,
    unoCatch,
    emote,
    jumpIn,
    avatarEmotion,
    avatarChatBubble,
    victory,
    triggerShake,
  };
})(window);

