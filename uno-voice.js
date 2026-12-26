/* ==========================================================================
   UNO VIETNAMESE VOICE-TO-CHAT MODULE (Inspired by Nối Từ app-voice.js)
   Uses Web Speech API (vi-VN) with live interim transcript, silence auto-send,
   and 2nd-tap immediate commit so speech is never dropped.
   Exposes window.UnoVoice
   ========================================================================== */

(function (global) {
  'use strict';

  const SpeechCtor = global.SpeechRecognition || global.webkitSpeechRecognition || null;

  let activeRec = null;
  let activeTarget = ''; // 'lobby' | 'game' | ''
  let activeOpts = null;
  let silenceTimer = null;
  let safetyTimer = null;
  let latestText = '';
  const listeners = [];

  function isSupported() {
    return Boolean(SpeechCtor);
  }

  function isListening(target) {
    if (!activeTarget) return false;
    return target ? activeTarget === target : true;
  }

  function onStateChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function emitState(statusText) {
    for (const fn of listeners) {
      try { fn(activeTarget, Boolean(activeRec), statusText || ''); } catch (_) {}
    }
  }

  function cleanTranscript(raw) {
    return String(raw || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
  }

  function clearTimers() {
    if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
  }

  function stop(opts) {
    const shouldCommit = Boolean(opts && opts.commit);
    const savedText = latestText;
    const savedOpts = activeOpts;

    clearTimers();
    const rec = activeRec;
    activeRec = null;
    activeTarget = '';
    activeOpts = null;
    latestText = '';

    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch (_) {}
    }
    emitState('');

    if (shouldCommit && savedText && savedOpts && typeof savedOpts.onFinal === 'function') {
      savedOpts.onFinal(savedText);
    }
  }

  function start(target, opts) {
    const options = opts || {};
    if (!isSupported()) {
      if (typeof options.onError === 'function') {
        options.onError('Trình duyệt này chưa hỗ trợ nhận diện giọng nói Micro (thử Chrome / Safari mới nhất).');
      }
      return false;
    }

    // 2nd tap on active mic -> commit whatever was heard right away!
    if (activeTarget === target && activeRec) {
      stop({ commit: true });
      return false;
    }

    stop();

    const rec = new SpeechCtor();
    const isAndroid = /Android/i.test(navigator.userAgent);
    rec.lang = 'vi-VN';
    rec.continuous = !isAndroid;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    activeRec = rec;
    activeTarget = target || 'chat';
    activeOpts = options;
    latestText = '';
    let settled = false;

    emitState('🎙️ Đang nghe... nói tin nhắn của bạn!');

    const commitNow = () => {
      if (settled || activeRec !== rec) return;
      settled = true;
      const snap = latestText;
      stop();
      if (snap && typeof options.onFinal === 'function') {
        options.onFinal(snap);
      }
    };

    safetyTimer = setTimeout(() => {
      if (activeRec === rec) {
        if (latestText) commitNow();
        else {
          stop();
          if (typeof options.onError === 'function') options.onError('Hết thời gian nghe — bấm Micro nói lại nha!');
        }
      }
    }, 8000);

    rec.onresult = (event) => {
      if (activeRec !== rec || settled) return;
      let finalStr = '';
      let interimStr = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (!r || !r[0]) continue;
        const t = String(r[0].transcript || '').trim();
        if (r.isFinal) finalStr += (finalStr ? ' ' : '') + t;
        else interimStr += (interimStr ? ' ' : '') + t;
      }

      const full = cleanTranscript(`${finalStr} ${interimStr}`);
      if (!full) return;
      latestText = full;

      if (typeof options.onInterim === 'function') options.onInterim(full);
      emitState(`🎙️ «${full}»`);

      if (silenceTimer) clearTimeout(silenceTimer);
      const lastRes = event.results[event.results.length - 1];
      silenceTimer = setTimeout(commitNow, lastRes && lastRes.isFinal ? 420 : 1100);
    };

    rec.onerror = (ev) => {
      if (activeRec !== rec) return;
      const code = ev && ev.error;
      if (latestText && code !== 'not-allowed') {
        commitNow();
        return;
      }
      stop();
      if (typeof options.onError === 'function') {
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          options.onError('Hãy cấp quyền Micro cho trình duyệt để nói chat nhé!');
        } else if (code === 'no-speech') {
          options.onError('Chưa nghe rõ giọng bạn — bấm Micro nói lại nha!');
        } else if (code === 'network') {
          options.onError('Lỗi mạng khi nhận diện giọng nói — thử gõ hoặc bấm lại.');
        } else {
          options.onError('Không bật được Micro lúc này.');
        }
      }
    };

    rec.onend = () => {
      if (activeRec !== rec || settled) return;
      if (latestText) commitNow();
      else stop();
    };

    try {
      rec.start();
      return true;
    } catch (_) {
      stop();
      if (typeof options.onError === 'function') {
        options.onError('Không thể khởi động Micro lúc này.');
      }
      return false;
    }
  }

  global.UnoVoice = {
    isSupported,
    isListening,
    start,
    stop,
    onStateChange,
  };
})(window);
