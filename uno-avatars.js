/* ==========================================================================
   UNO AVATARS, BOT MASCOTS & COMIC STICKERS (Synced with Nối Từ Asset Pack)
   Exposes window.UnoAvatars
   ========================================================================== */

(function (global) {
  'use strict';

  const AVATARS = [
    { id: 'av-01', name: 'Mèo Nháy Mắt', path: './assets/avatars/av-01.webp', bg: '#FEF08A' },
    { id: 'av-02', name: 'Mèo Kính Cận', path: './assets/avatars/av-02.webp', bg: '#BAE6FD' },
    { id: 'av-03', name: 'Mèo Hoàng Thượng', path: './assets/avatars/av-03.webp', bg: '#FDE68A' },
    { id: 'av-04', name: 'Mèo Nóng Tính', path: './assets/avatars/av-04.webp', bg: '#FECACA' },
    { id: 'av-05', name: 'Mèo Nón Tai Bèo', path: './assets/avatars/av-05.webp', bg: '#A7F3D0' },
    { id: 'av-06', name: 'Mèo Kính Ngôi Sao', path: './assets/avatars/av-06.webp', bg: '#DDD6FE' },
    { id: 'av-07', name: 'Mèo Buồn Ngủ', path: './assets/avatars/av-07.webp', bg: '#E2E8F0' },
    { id: 'av-08', name: 'Mèo Pháp Sư', path: './assets/avatars/av-08.webp', bg: '#FED7AA' },
    { id: 'dog-ngao-husky-bom', name: 'Husky Bom', path: './assets/dogs/dog-ngao-husky-bom.webp', bg: '#FEE2E2' },
    { id: 'dog-ngao-corgi-tennis', name: 'Corgi Ngáo', path: './assets/dogs/dog-ngao-corgi-tennis.webp', bg: '#ECFCCB' },
    { id: 'dog-ngao-pug-no-nao', name: 'Pug Nổ Não', path: './assets/dogs/dog-ngao-pug-no-nao.webp', bg: '#F3E8FF' },
  ];

  const BOT_MASCOTS = [
    { id: 'bot-meo-ngo', name: 'Mèo Ngơ', path: './assets/mascots/bot-meo-ngo.webp', bg: '#FEF3C7', level: 'easy' },
    { id: 'bot-cao-tinh-ranh', name: 'Cáo Tinh Ranh', path: './assets/mascots/bot-cao-tinh-ranh.webp', bg: '#FFEDD5', level: 'hard' },
    { id: 'bot-cu-than-toc', name: 'Cú Thần Tốc', path: './assets/mascots/bot-cu-than-toc.webp', bg: '#EDE9FE', level: 'hard' },
    { id: 'dog-ngao-corgi-tennis', name: 'Corgi Ngáo', path: './assets/dogs/dog-ngao-corgi-tennis.webp', bg: '#ECFCCB', level: 'easy' },
    { id: 'dog-ngao-husky-bom', name: 'Husky Bom', path: './assets/dogs/dog-ngao-husky-bom.webp', bg: '#FEE2E2', level: 'hard' },
  ];

  const STICKERS = [
    { id: 'stk-dinh-noc', phrase: 'Đỉnh nóc!', path: './assets/stickers/stk-dinh-noc.webp' },
    { id: 'stk-cang-nha', phrase: 'Căng nha!', path: './assets/stickers/stk-cang-nha.webp' },
    { id: 'stk-qua-de', phrase: 'Quá dễ!', path: './assets/stickers/stk-qua-de.webp' },
    { id: 'stk-bo-tay', phrase: 'Bó tay!', path: './assets/stickers/stk-bo-tay.webp' },
    { id: 'stk-gai-bay-ha', phrase: 'Gài bẫy hả?', path: './assets/stickers/stk-gai-bay-ha.webp' },
    { id: 'stk-gai-bay-dinh-cao', phrase: 'Gài bẫy đỉnh cao!', path: './assets/stickers/stk-gai-bay-dinh-cao.webp' },
    { id: 'stk-combo-x5', phrase: 'Combo cực gắt!', path: './assets/stickers/stk-combo-x5.webp' },
    { id: 'stk-dog-husky', phrase: 'Nổ +4 luôn!', path: './assets/dogs/dog-ngao-husky-bom.webp' },
    { id: 'stk-dog-corgi', phrase: 'Ngáo đỉnh!', path: './assets/dogs/dog-ngao-corgi-tennis.webp' },
    { id: 'stk-dog-pug', phrase: 'Nổ não rồi!', path: './assets/dogs/dog-ngao-pug-no-nao.webp' },
  ];

  const QUICK_CHATS = [
    'Cướp lượt gắt quá! ⚡',
    'Đừng thả +4 tui 😭',
    'Căng nha! 🔥',
    'Quá dễ luôn 😎',
    'Bó tay chấm com 🏳️',
    'Nhanh tay lên nào!',
  ];

  const BOT_QUIPS = {
    hit_penalty: ['Á á cứu tui 😭', 'Sao nỡ tặng bài nhiều vậy?!', 'Căng nha! Rút mỏi tay luôn 😵'],
    got_skipped: ['Ủa mới tới lượt tui mà?!', 'Gài bẫy hả? 😤', 'Đứng hình mất 5 giây...'],
    played_wild4: ['Tặng nhẹ +4 làm quen nha 😈', 'Cháy bàn luôn!! 🔥', 'Đổi màu đỉnh nóc!'],
    jump_in: ['Cướp lượt siêu tốc! ⚡', 'Nhanh tay hơn một nhịp nhé 😎', 'Trùng y chang, chèn liền!'],
    uno_shout: ['UNO! Còn đúng 1 lá nha! 🏆', 'Chuẩn bị thua đi các bạn 😼'],
    caught_uno: ['Chết dở quên hô UNO 😭', 'Bắt nhanh thế trời!!'],
  };

  // Graceful migration for legacy emoji avatars saved in v1
  const LEGACY_MAP = {
    '🦊': 'bot-cao-tinh-ranh',
    '🐼': 'av-02',
    '🐸': 'av-05',
    '🐯': 'av-04',
    '🦁': 'av-03',
    '🐙': 'av-08',
    '🦄': 'av-06',
    '🐧': 'av-07',
    '🐨': 'av-01',
    '🐵': 'dog-ngao-corgi-tennis',
    '🐱': 'av-01',
    '🐶': 'dog-ngao-husky-bom',
  };

  const ALL_BY_ID = new Map();
  for (const a of AVATARS) ALL_BY_ID.set(a.id, a);
  for (const b of BOT_MASCOTS) if (!ALL_BY_ID.has(b.id)) ALL_BY_ID.set(b.id, b);

  function normalizeAvatarId(raw) {
    if (!raw) return 'av-01';
    const str = String(raw).trim();
    if (ALL_BY_ID.has(str)) return str;
    if (LEGACY_MAP[str]) return LEGACY_MAP[str];
    return 'av-01';
  }

  function getAvatarMeta(id) {
    return ALL_BY_ID.get(normalizeAvatarId(id)) || AVATARS[0];
  }

  function getStickerMeta(id) {
    return STICKERS.find((s) => s.id === id) || STICKERS[0];
  }

  function getBotPreset(index, level) {
    const preferred = level === 'hard'
      ? [BOT_MASCOTS[1], BOT_MASCOTS[2], BOT_MASCOTS[4], BOT_MASCOTS[0], BOT_MASCOTS[3]]
      : [BOT_MASCOTS[0], BOT_MASCOTS[3], BOT_MASCOTS[1], BOT_MASCOTS[2], BOT_MASCOTS[4]];
    return preferred[index % preferred.length];
  }

  function pickQuip(category) {
    const list = BOT_QUIPS[category] || [];
    if (!list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  function renderAvatarImg(id, className) {
    const meta = getAvatarMeta(id);
    const cls = className ? ` ${className}` : '';
    return `<img src="${meta.path}" alt="${meta.name}" class="uno-av-img${cls}" loading="eager" decoding="async" draggable="false" />`;
  }

  global.UnoAvatars = {
    AVATARS,
    BOT_MASCOTS,
    STICKERS,
    QUICK_CHATS,
    normalizeAvatarId,
    getAvatarMeta,
    getStickerMeta,
    getBotPreset,
    pickQuip,
    renderAvatarImg,
  };
})(window);
