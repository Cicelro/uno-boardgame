/* ==========================================================================
   UNO VIBRANT 108-CARD DECK ENGINE & VECTOR SVG RENDERER
   Zero-Build Production Module (exposes window.UnoCards)
   ========================================================================== */

(function (global) {
  'use strict';

  const COLORS = ['red', 'yellow', 'green', 'blue'];

  const COLOR_META = {
    red: {
      id: 'red',
      name: 'Đỏ',
      main: '#FF2E4C',
      top: '#FF5C77',
      deep: '#D91438',
      dark: '#880A23',
      soft: '#FFE4E9',
      ink: '#1A1025',
      numFill: '#F01E41',
      accent: '#FFD400',
    },
    yellow: {
      id: 'yellow',
      name: 'Vàng',
      main: '#FFD000',
      top: '#FFEA54',
      deep: '#F59E0B',
      dark: '#92400E',
      soft: '#FEF9C3',
      ink: '#1E1B18',
      numFill: '#F5A600',
      accent: '#FF2E4C',
    },
    green: {
      id: 'green',
      name: 'Xanh lá',
      main: '#1EC95B',
      top: '#4AE87D',
      deep: '#129A42',
      dark: '#0B5326',
      soft: '#DCFCE7',
      ink: '#0E1F16',
      numFill: '#16B54E',
      accent: '#FFD400',
    },
    blue: {
      id: 'blue',
      name: 'Xanh dương',
      main: '#1C88FF',
      top: '#52B4FF',
      deep: '#155CE0',
      dark: '#102D7A',
      soft: '#DBEAFE',
      ink: '#0F172A',
      numFill: '#1877F2',
      accent: '#4AE87D',
    },
    wild: {
      id: 'wild',
      name: 'Đổi màu',
      main: '#1C1E33',
      top: '#2E3254',
      deep: '#111222',
      dark: '#090A14',
      soft: '#EDE9FE',
      ink: '#111827',
      numFill: '#181826',
      accent: '#FFD400',
    },
  };

  const VALUE_ORDER = [
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    'skip', 'reverse', 'draw2', 'wild', 'wild4',
  ];

  const COLOR_ORDER = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };

  const VALUE_META = {
    '0': { label: 'Số 0', short: '0', type: 'number', points: 0, desc: 'Lá số 0 (chỉ có 1 lá mỗi màu trong bộ 108 lá).' },
    '1': { label: 'Số 1', short: '1', type: 'number', points: 1, desc: 'Lá số 1 — đánh trùng màu hoặc trùng số.' },
    '2': { label: 'Số 2', short: '2', type: 'number', points: 2, desc: 'Lá số 2 — đánh trùng màu hoặc trùng số.' },
    '3': { label: 'Số 3', short: '3', type: 'number', points: 3, desc: 'Lá số 3 — đánh trùng màu hoặc trùng số.' },
    '4': { label: 'Số 4', short: '4', type: 'number', points: 4, desc: 'Lá số 4 — đánh trùng màu hoặc trùng số.' },
    '5': { label: 'Số 5', short: '5', type: 'number', points: 5, desc: 'Lá số 5 — đánh trùng màu hoặc trùng số.' },
    '6': { label: 'Số 6', short: '6', type: 'number', points: 6, desc: 'Lá số 6 — có gạch chân chống nhầm với số 9.' },
    '7': { label: 'Số 7', short: '7', type: 'number', points: 7, desc: 'Lá số 7 — đánh trùng màu hoặc trùng số.' },
    '8': { label: 'Số 8', short: '8', type: 'number', points: 8, desc: 'Lá số 8 — đánh trùng màu hoặc trùng số.' },
    '9': { label: 'Số 9', short: '9', type: 'number', points: 9, desc: 'Lá số 9 — có gạch chân chống nhầm với số 6.' },
    skip: { label: 'Cấm lượt', short: '⊘', type: 'action', points: 20, desc: 'Người kế tiếp bị mất lượt chơi ngay lập tức.' },
    reverse: { label: 'Đổi chiều', short: '⇄', type: 'action', points: 20, desc: 'Đảo ngược chiều đánh của cả bàn. Khi còn 2 người có tác dụng như Cấm lượt.' },
    draw2: { label: 'Rút +2', short: '+2', type: 'action', points: 20, desc: 'Người kế tiếp phải rút 2 lá và mất lượt (có thể chồng +2 nếu bật luật Cộng dồn).' },
    wild: { label: 'Đổi màu', short: 'W', type: 'wild', points: 50, desc: 'Đánh được lên mọi lá bài thường và chọn màu sắc mới cho bàn.' },
    wild4: { label: 'Đổi màu +4', short: '+4', type: 'wild', points: 50, desc: 'Chọn màu mới & phạt người sau rút 4 lá (chồng được +4 nếu bật Cộng dồn). Cấm đánh làm lá cuối!' },
  };

  const FONT_STACK = "ui-rounded, 'SF Pro Rounded', 'Be Vietnam Pro', 'Arial Rounded MT Bold', system-ui, -apple-system, sans-serif";

  /**
   * Inject shared SVG <defs> once into document.body so all 108 inline SVGs
   * stay lightweight and immune to duplicate-ID or display:none clipping glitches.
   */
  function ensureDefs() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('uno-card-svg-defs')) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const holder = document.createElementNS(svgNS, 'svg');
    holder.setAttribute('id', 'uno-card-svg-defs');
    holder.setAttribute('width', '0');
    holder.setAttribute('height', '0');
    holder.setAttribute('aria-hidden', 'true');
    holder.style.position = 'absolute';
    holder.style.width = '0';
    holder.style.height = '0';
    holder.style.overflow = 'hidden';
    holder.style.pointerEvents = 'none';

    holder.innerHTML = `
      <defs>
        <!-- Vibrant Playful Card Face Gradients -->
        <linearGradient id="uno-grad-red" x1="12%" y1="4%" x2="88%" y2="96%">
          <stop offset="0%" stop-color="#FF5E7A"/>
          <stop offset="48%" stop-color="#FF294A"/>
          <stop offset="100%" stop-color="#D60F35"/>
        </linearGradient>

        <linearGradient id="uno-grad-yellow" x1="12%" y1="4%" x2="88%" y2="96%">
          <stop offset="0%" stop-color="#FFF066"/>
          <stop offset="45%" stop-color="#FFD000"/>
          <stop offset="100%" stop-color="#F59E0B"/>
        </linearGradient>

        <linearGradient id="uno-grad-green" x1="12%" y1="4%" x2="88%" y2="96%">
          <stop offset="0%" stop-color="#52EE84"/>
          <stop offset="48%" stop-color="#1EC95B"/>
          <stop offset="100%" stop-color="#0E963F"/>
        </linearGradient>

        <linearGradient id="uno-grad-blue" x1="12%" y1="4%" x2="88%" y2="96%">
          <stop offset="0%" stop-color="#57BCFF"/>
          <stop offset="48%" stop-color="#1C88FF"/>
          <stop offset="100%" stop-color="#1456DB"/>
        </linearGradient>

        <linearGradient id="uno-grad-wild" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stop-color="#2D3158"/>
          <stop offset="52%" stop-color="#1A1C33"/>
          <stop offset="100%" stop-color="#0F1020"/>
        </linearGradient>

        <linearGradient id="uno-grad-back-oval" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="#FF5470"/>
          <stop offset="55%" stop-color="#FF2446"/>
          <stop offset="100%" stop-color="#CE0D30"/>
        </linearGradient>

        <linearGradient id="uno-grad-logo-gold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFF580"/>
          <stop offset="55%" stop-color="#FFD400"/>
          <stop offset="100%" stop-color="#FF9F0A"/>
        </linearGradient>

        <linearGradient id="uno-grad-oval-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="72%" stop-color="#FFFFFF"/>
          <stop offset="100%" stop-color="#F1F5F9"/>
        </linearGradient>

        <!-- Inner Playfield Clip -->
        <clipPath id="uno-clip-inner">
          <rect x="11" y="11" width="178" height="278" rx="14"/>
        </clipPath>

        <!-- Wild 4-Color Pie Clip (tilted oval) -->
        <clipPath id="uno-clip-wild-oval">
          <ellipse cx="100" cy="150" rx="64" ry="93" transform="rotate(28 100 150)"/>
        </clipPath>

        <!-- Mini Wild Corner Clip -->
        <clipPath id="uno-clip-mini-wild">
          <ellipse cx="0" cy="0" rx="13" ry="18" transform="rotate(28)"/>
        </clipPath>
      </defs>
    `;

    document.body.appendChild(holder);
  }

  /**
   * Build the official 108-card Uno deck with stable IDs and Vietnamese labels.
   */
  function createStandardDeck() {
    const deck = [];
    let serial = 1;

    for (const color of COLORS) {
      const colorName = COLOR_META[color].name;

      // One 0 per color
      deck.push(makeCard(color, '0', 'a', serial++, colorName));

      // Two of 1–9 per color
      for (let n = 1; n <= 9; n++) {
        const v = String(n);
        deck.push(makeCard(color, v, 'a', serial++, colorName));
        deck.push(makeCard(color, v, 'b', serial++, colorName));
      }

      // Two of Skip, Reverse, Draw Two per color
      for (const action of ['skip', 'reverse', 'draw2']) {
        deck.push(makeCard(color, action, 'a', serial++, colorName));
        deck.push(makeCard(color, action, 'b', serial++, colorName));
      }
    }

    // Four Wild + Four Wild Draw Four
    for (let i = 1; i <= 4; i++) {
      deck.push(makeCard('wild', 'wild', String(i), serial++, 'Đổi màu'));
    }
    for (let i = 1; i <= 4; i++) {
      deck.push(makeCard('wild', 'wild4', String(i), serial++, 'Đổi màu'));
    }

    return deck;
  }

  function makeCard(color, value, copy, serial, colorName) {
    const vMeta = VALUE_META[value];
    const fullName = color === 'wild'
      ? vMeta.label
      : `${vMeta.label} ${colorName}`;
    return {
      id: `${color}-${value}-${copy}`,
      serial,
      color,
      value,
      copy,
      type: vMeta.type,
      points: vMeta.points,
      name: fullName,
      short: vMeta.short,
      desc: vMeta.desc,
    };
  }

  /**
   * Return the 54 unique front designs (13 per color x 4 + Wild + Wild +4).
   */
  function getUniqueCardDesigns() {
    const designs = [];
    let serial = 1;
    for (const color of COLORS) {
      const colorName = COLOR_META[color].name;
      const vals = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
      for (const v of vals) {
        designs.push(makeCard(color, v, 'preview', serial++, colorName));
      }
    }
    designs.push(makeCard('wild', 'wild', 'preview', serial++, 'Đổi màu'));
    designs.push(makeCard('wild', 'wild4', 'preview', serial++, 'Đổi màu'));
    return designs;
  }

  /**
   * Sort a player's hand cleanly by color then value.
   */
  function sortHand(cards) {
    return [...cards].sort((a, b) => {
      const ca = COLOR_ORDER[a.color] ?? 9;
      const cb = COLOR_ORDER[b.color] ?? 9;
      if (ca !== cb) return ca - cb;
      const va = VALUE_ORDER.indexOf(a.value);
      const vb = VALUE_ORDER.indexOf(b.value);
      if (va !== vb) return va - vb;
      return String(a.id).localeCompare(String(b.id));
    });
  }

  /* ------------------------------------------------------------------------
     SVG Artwork Sub-Renderers
     ------------------------------------------------------------------------ */

  function renderSparkle(x, y, size, fill, opacity) {
    const s = size;
    const inner = s * 0.28;
    return `<path d="M ${x} ${y - s} Q ${x + inner} ${y - inner} ${x + s} ${y} Q ${x + inner} ${y + inner} ${x} ${y + s} Q ${x - inner} ${y + inner} ${x - s} ${y} Q ${x - inner} ${y - inner} ${x} ${y - s} Z" fill="${fill}" opacity="${opacity}"/>`;
  }

  function renderPlayfulBackdrop(color) {
    if (color === 'wild') {
      // Party night rainbow confetti sparks around the oval
      return `
        <g clip-path="url(#uno-clip-inner)">
          <rect x="11" y="11" width="178" height="278" rx="14" fill="url(#uno-grad-wild)"/>
          <path d="M 11 11 L 189 11 L 189 96 Q 92 126 11 72 Z" fill="#FFFFFF" opacity="0.06"/>
          <!-- Colorful festive confetti dots & stars -->
          <circle cx="152" cy="40" r="5" fill="#FF2E4C" opacity="0.9"/>
          <circle cx="168" cy="60" r="3.5" fill="#FFD400" opacity="0.9"/>
          <circle cx="136" cy="28" r="3" fill="#1C88FF" opacity="0.85"/>
          <circle cx="48" cy="260" r="5" fill="#1EC95B" opacity="0.9"/>
          <circle cx="32" cy="240" r="3.5" fill="#1C88FF" opacity="0.9"/>
          <circle cx="66" cy="272" r="3" fill="#FFD400" opacity="0.85"/>
          ${renderSparkle(164, 34, 8, '#4AE87D', '0.9')}
          ${renderSparkle(36, 266, 8, '#FF5C77', '0.9')}
          ${renderSparkle(30, 128, 5, '#FFD400', '0.55')}
          ${renderSparkle(170, 174, 5, '#57BCFF', '0.55')}
        </g>
      `;
    }

    const meta = COLOR_META[color];
    return `
      <g clip-path="url(#uno-clip-inner)">
        <rect x="11" y="11" width="178" height="278" rx="14" fill="url(#uno-grad-${color})"/>
        <!-- Glossy cheerful top wave -->
        <path d="M 11 11 L 189 11 L 189 94 Q 108 124 11 76 Z" fill="#FFFFFF" opacity="0.16"/>
        <!-- Soft joyful bottom corner accent curve -->
        <path d="M 11 224 Q 98 200 189 242 L 189 289 L 11 289 Z" fill="${meta.dark}" opacity="0.14"/>
        <!-- Subtle party sparkles & dots in opposite open corners -->
        ${renderSparkle(164, 38, 9, '#FFFFFF', '0.35')}
        <circle cx="144" cy="30" r="3.5" fill="#FFFFFF" opacity="0.32"/>
        <circle cx="172" cy="58" r="2.8" fill="#FFFFFF" opacity="0.28"/>
        ${renderSparkle(36, 262, 9, '#FFFFFF', '0.35')}
        <circle cx="56" cy="270" r="3.5" fill="#FFFFFF" opacity="0.32"/>
        <circle cx="28" cy="242" r="2.8" fill="#FFFFFF" opacity="0.28"/>
      </g>
    `;
  }

  function renderCornerNumber(value) {
    const needsBar = value === '6' || value === '9';
    const fontSize = value.length > 1 ? 30 : 35;
    const x = value.length > 1 ? 35 : 31;
    const bar = needsBar
      ? `<rect x="22" y="55" width="18" height="3.8" rx="1.9" fill="#FFFFFF" stroke="#111827" stroke-width="1.6"/>`
      : '';
    const corner = `
      <g>
        <text x="${x + 2}" y="47" text-anchor="middle" font-family="${FONT_STACK}" font-size="${fontSize}" font-weight="900" fill="#111827" stroke="#111827" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${value}</text>
        <text x="${x}" y="45" text-anchor="middle" font-family="${FONT_STACK}" font-size="${fontSize}" font-weight="900" fill="#FFFFFF" stroke="#111827" stroke-width="3.6" stroke-linejoin="round" paint-order="stroke">${value}</text>
        ${bar}
      </g>
    `;
    return `${corner}<g transform="rotate(180 100 150)">${corner}</g>`;
  }

  function renderCornerSkip() {
    const icon = `
      <g transform="translate(33, 38)">
        <g transform="translate(1.8, 2.2)" opacity="0.85">
          <circle cx="0" cy="0" r="12" fill="none" stroke="#111827" stroke-width="5.6"/>
          <line x1="-8.5" y1="-8.5" x2="8.5" y2="8.5" stroke="#111827" stroke-width="5.6" stroke-linecap="round"/>
        </g>
        <circle cx="0" cy="0" r="12" fill="none" stroke="#111827" stroke-width="6.4"/>
        <line x1="-8.5" y1="-8.5" x2="8.5" y2="8.5" stroke="#111827" stroke-width="6.4" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="12" fill="none" stroke="#FFFFFF" stroke-width="3.6"/>
        <line x1="-8.5" y1="-8.5" x2="8.5" y2="8.5" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round"/>
      </g>
    `;
    return `${icon}<g transform="rotate(180 100 150)">${icon}</g>`;
  }

  function renderCornerReverse() {
    const arrow = `M -11 0 C -11 -8 -5 -12 4 -12 L 4 -16.5 L 13 -9.5 L 4 -2.5 L 4 -6.8 C -1 -6.8 -4.8 -4.4 -4.8 0 Z`;
    const icon = `
      <g transform="translate(34, 40)">
        <g transform="translate(1.6, 2)" fill="#111827" stroke="#111827" stroke-width="2.2" stroke-linejoin="round">
          <path d="${arrow}"/>
          <path d="${arrow}" transform="rotate(180)"/>
        </g>
        <g fill="#FFFFFF" stroke="#111827" stroke-width="2" stroke-linejoin="round" paint-order="stroke">
          <path d="${arrow}"/>
          <path d="${arrow}" transform="rotate(180)"/>
        </g>
      </g>
    `;
    return `${icon}<g transform="rotate(180 100 150)">${icon}</g>`;
  }

  function renderCornerWild() {
    const icon = `
      <g transform="translate(33, 40)">
        <ellipse cx="1.5" cy="2" rx="14" ry="19" transform="rotate(28)" fill="#090A14"/>
        <g clip-path="url(#uno-clip-mini-wild)">
          <rect x="-24" y="-24" width="24" height="24" fill="#FF2E4C"/>
          <rect x="0" y="-24" width="24" height="24" fill="#1C88FF"/>
          <rect x="-24" y="0" width="24" height="24" fill="#FFD000"/>
          <rect x="0" y="0" width="24" height="24" fill="#1EC95B"/>
          <line x1="-24" y1="0" x2="24" y2="0" stroke="#FFFFFF" stroke-width="2"/>
          <line x1="0" y1="-24" x2="0" y2="24" stroke="#FFFFFF" stroke-width="2"/>
        </g>
        <ellipse cx="0" cy="0" rx="13" ry="18" transform="rotate(28)" fill="none" stroke="#FFFFFF" stroke-width="2.4"/>
      </g>
    `;
    return `${icon}<g transform="rotate(180 100 150)">${icon}</g>`;
  }

  function renderCenterNumber(value, color) {
    const meta = COLOR_META[color];
    const needsBar = value === '6' || value === '9';
    const y = needsBar ? 147 : 154;
    const underline = needsBar
      ? `
        <rect x="75" y="205" width="56" height="10" rx="5" fill="#111827"/>
        <rect x="71" y="201" width="56" height="10" rx="5" fill="${meta.numFill}" stroke="#111827" stroke-width="3.8"/>
      `
      : '';

    return `
      <!-- 3D Ink Drop Shadow -->
      <text x="106" y="${y + 7}" text-anchor="middle" dominant-baseline="central" font-family="${FONT_STACK}" font-size="112" font-weight="900" fill="#111827" stroke="#111827" stroke-width="10" stroke-linejoin="round" paint-order="stroke">${value}</text>
      <!-- Vibrant Foreground Number -->
      <text x="100" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="${FONT_STACK}" font-size="112" font-weight="900" fill="${meta.numFill}" stroke="#111827" stroke-width="5.5" stroke-linejoin="round" paint-order="stroke">${value}</text>
      <!-- Subtle top glossy highlight dot inside oval -->
      ${renderSparkle(140, 102, 6, meta.main, '0.45')}
      ${underline}
    `;
  }

  function renderCenterSkip(color) {
    const meta = COLOR_META[color];
    return `
      <!-- 3D Ink Shadow -->
      <g transform="translate(6, 7)">
        <circle cx="100" cy="150" r="42" fill="none" stroke="#111827" stroke-width="22"/>
        <line x1="71" y1="121" x2="129" y2="179" stroke="#111827" stroke-width="22" stroke-linecap="round"/>
      </g>
      <!-- Dark Ink Outer Contour -->
      <circle cx="100" cy="150" r="42" fill="none" stroke="#111827" stroke-width="23"/>
      <line x1="71" y1="121" x2="129" y2="179" stroke="#111827" stroke-width="23" stroke-linecap="round"/>
      <!-- Vibrant Colored Symbol -->
      <circle cx="100" cy="150" r="42" fill="none" stroke="${meta.numFill}" stroke-width="14"/>
      <line x1="71" y1="121" x2="129" y2="179" stroke="${meta.numFill}" stroke-width="14" stroke-linecap="round"/>
      <!-- Glossy Highlight Arc -->
      <path d="M 76 120 A 38 38 0 0 1 124 120" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>
    `;
  }

  function renderCenterReverse(color) {
    const meta = COLOR_META[color];
    const arrowPath = 'M 66 147 C 66 118 85 103 113 103 L 113 88 L 145 113 L 113 138 L 113 123 C 96 123 86 132 86 147 Z';
    return `
      <!-- 3D Ink Shadow -->
      <g transform="translate(6, 7)" fill="#111827" stroke="#111827" stroke-width="7" stroke-linejoin="round">
        <path d="${arrowPath}"/>
        <path d="${arrowPath}" transform="rotate(180 100 150)"/>
      </g>
      <!-- Vibrant Twin Arrows -->
      <g fill="${meta.numFill}" stroke="#111827" stroke-width="5.5" stroke-linejoin="round" paint-order="stroke">
        <path d="${arrowPath}"/>
        <path d="${arrowPath}" transform="rotate(180 100 150)"/>
      </g>
      ${renderSparkle(146, 152, 6, meta.main, '0.6')}
      ${renderSparkle(54, 148, 6, meta.main, '0.6')}
    `;
  }

  function renderMiniCard(cx, cy, rot, fillColor, gradId, w, h) {
    const x = -w / 2;
    const y = -h / 2;
    const fill = gradId ? `url(#${gradId})` : fillColor;
    return `
      <g transform="translate(${cx}, ${cy}) rotate(${rot})">
        <!-- Drop shadow -->
        <rect x="${x + 4}" y="${y + 5}" width="${w}" height="${h}" rx="9" fill="#111827" opacity="0.88"/>
        <!-- White plastic outer shell -->
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#FFFFFF" stroke="#111827" stroke-width="3.8"/>
        <!-- Vibrant colored inner face -->
        <rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" rx="5.5" fill="${fill}"/>
        <!-- Tiny white tilted oval inside mini card -->
        <ellipse cx="0" cy="0" rx="${w * 0.24}" ry="${h * 0.28}" transform="rotate(26)" fill="#FFFFFF" opacity="0.92"/>
      </g>
    `;
  }

  function renderCenterDrawTwo(color) {
    const meta = COLOR_META[color];
    return `
      ${renderMiniCard(83, 166, -15, meta.main, `uno-grad-${color}`, 54, 78)}
      ${renderMiniCard(117, 134, 10, meta.main, `uno-grad-${color}`, 54, 78)}
      ${renderSparkle(54, 124, 7, meta.main, '0.8')}
      ${renderSparkle(148, 176, 7, meta.main, '0.8')}
    `;
  }

  function renderCenterWild() {
    return `
      <!-- Outer White Glow Halo -->
      <ellipse cx="100" cy="150" rx="71" ry="100" transform="rotate(28 100 150)" fill="#FFFFFF"/>
      <!-- 4 Vivid Quadrants Clipped Inside Oval -->
      <g clip-path="url(#uno-clip-wild-oval)">
        <rect x="0" y="0" width="100" height="150" fill="url(#uno-grad-red)"/>
        <rect x="100" y="0" width="100" height="150" fill="url(#uno-grad-blue)"/>
        <rect x="0" y="150" width="100" height="150" fill="url(#uno-grad-yellow)"/>
        <rect x="100" y="150" width="100" height="150" fill="url(#uno-grad-green)"/>
        <!-- Crisp White Cross Dividers -->
        <line x1="0" y1="150" x2="200" y2="150" stroke="#FFFFFF" stroke-width="6"/>
        <line x1="100" y1="0" x2="100" y2="300" stroke="#FFFFFF" stroke-width="6"/>
        <!-- Glossy Diagonal Reflection -->
        <path d="M 10 60 L 190 30 L 190 120 L 10 150 Z" fill="#FFFFFF" opacity="0.16"/>
      </g>
      <ellipse cx="100" cy="150" rx="64" ry="93" transform="rotate(28 100 150)" fill="none" stroke="#111827" stroke-width="3.5"/>
      <!-- Center Starburst Gem -->
      <circle cx="100" cy="150" r="14" fill="#FFFFFF" stroke="#111827" stroke-width="3.5"/>
      ${renderSparkle(100, 150, 10, '#1C1E33', '0.95')}
    `;
  }

  function renderCenterWildFour() {
    return `
      <!-- Crisp White Center Oval -->
      <ellipse cx="100" cy="150" rx="70" ry="99" transform="rotate(28 100 150)" fill="url(#uno-grad-oval-sheen)" stroke="#FFFFFF" stroke-width="4"/>
      <ellipse cx="100" cy="150" rx="64" ry="93" transform="rotate(28 100 150)" fill="none" stroke="#111827" stroke-width="2.5" opacity="0.14"/>
      <!-- 4 Fanned Colorful Mini-Cards -->
      ${renderMiniCard(70, 170, -24, '#FF2E4C', 'uno-grad-red', 44, 64)}
      ${renderMiniCard(89, 144, -9, '#1C88FF', 'uno-grad-blue', 44, 64)}
      ${renderMiniCard(110, 158, 8, '#FFD000', 'uno-grad-yellow', 44, 64)}
      ${renderMiniCard(130, 132, 22, '#1EC95B', 'uno-grad-green', 44, 64)}
      <!-- Festive Mini Sparkles -->
      ${renderSparkle(56, 120, 7, '#FF2E4C', '0.9')}
      ${renderSparkle(148, 184, 7, '#1C88FF', '0.9')}
    `;
  }

  /**
   * Render the festive UNO Card Back SVG.
   */
  function renderCardBackSVG() {
    ensureDefs();
    return `
      <svg class="uno-card-svg" viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mặt sau lá bài UNO">
        <!-- Crisp White Outer Rim -->
        <rect x="1.5" y="1.5" width="197" height="297" rx="22" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
        <g clip-path="url(#uno-clip-inner)">
          <rect x="11" y="11" width="178" height="278" rx="14" fill="url(#uno-grad-wild)"/>
          <path d="M 11 11 L 189 11 L 189 96 Q 92 126 11 72 Z" fill="#FFFFFF" opacity="0.07"/>
          <!-- Festive Multicolor Confetti -->
          <circle cx="38" cy="40" r="6" fill="#FF2E4C"/>
          <circle cx="58" cy="28" r="3.5" fill="#FFD400"/>
          <circle cx="164" cy="42" r="5" fill="#1C88FF"/>
          <circle cx="152" cy="64" r="3" fill="#1EC95B"/>
          <circle cx="42" cy="256" r="5" fill="#1EC95B"/>
          <circle cx="58" cy="272" r="3.5" fill="#1C88FF"/>
          <circle cx="162" cy="260" r="6" fill="#FFD400"/>
          <circle cx="144" cy="272" r="3.5" fill="#FF2E4C"/>
          ${renderSparkle(32, 70, 7, '#FFD400', '0.9')}
          ${renderSparkle(168, 230, 7, '#4AE87D', '0.9')}
          <!-- Vibrant Red Tilted Oval -->
          <ellipse cx="100" cy="150" rx="71" ry="101" transform="rotate(28 100 150)" fill="#FFD400"/>
          <ellipse cx="100" cy="150" rx="65" ry="94" transform="rotate(28 100 150)" fill="url(#uno-grad-back-oval)" stroke="#FFFFFF" stroke-width="3.5"/>
          <!-- Playful 3D Tilted UNO Wordmark -->
          <g transform="rotate(-18 100 150)">
            <!-- Deep 3D Extruded Shadow -->
            <text x="105" y="158" text-anchor="middle" dominant-baseline="central" font-family="${FONT_STACK}" font-size="60" font-weight="900" letter-spacing="-2" fill="#111827" stroke="#111827" stroke-width="14" stroke-linejoin="round" paint-order="stroke">UNO</text>
            <!-- Crisp Dark Ink Border + Sunny Gold Fill -->
            <text x="100" y="151" text-anchor="middle" dominant-baseline="central" font-family="${FONT_STACK}" font-size="60" font-weight="900" letter-spacing="-2" fill="url(#uno-grad-logo-gold)" stroke="#111827" stroke-width="9" stroke-linejoin="round" paint-order="stroke">UNO</text>
            <!-- Top Glint -->
            <text x="100" y="149" text-anchor="middle" dominant-baseline="central" font-family="${FONT_STACK}" font-size="60" font-weight="900" letter-spacing="-2" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.7">UNO</text>
          </g>
          ${renderSparkle(144, 102, 8, '#FFFFFF', '0.95')}
          ${renderSparkle(56, 198, 7, '#FFF066', '0.9')}
        </g>
      </svg>
    `;
  }

  /**
   * Render any Uno card front (or back if opts.faceDown) as crisp inline SVG.
   */
  function renderCardSVG(card, opts) {
    ensureDefs();
    const options = opts || {};
    if (options.faceDown || !card || card.value === 'back') {
      return renderCardBackSVG();
    }

    const { color, value, name } = card;
    const isWild = color === 'wild';
    const isNumber = /^[0-9]$/.test(value);

    // Center Oval (Wild draws its own 4-color pie; Wild +4 draws white oval)
    const standardOval = !isWild
      ? `
        <ellipse cx="100" cy="150" rx="71" ry="100" transform="rotate(28 100 150)" fill="url(#uno-grad-oval-sheen)"/>
        <ellipse cx="100" cy="150" rx="66" ry="95" transform="rotate(28 100 150)" fill="none" stroke="${COLOR_META[color].main}" stroke-width="2.5" opacity="0.22"/>
      `
      : '';

    let centerArt = '';
    let cornerArt = '';

    if (isNumber) {
      centerArt = renderCenterNumber(value, color);
      cornerArt = renderCornerNumber(value);
    } else if (value === 'skip') {
      centerArt = renderCenterSkip(color);
      cornerArt = renderCornerSkip();
    } else if (value === 'reverse') {
      centerArt = renderCenterReverse(color);
      cornerArt = renderCornerReverse();
    } else if (value === 'draw2') {
      centerArt = renderCenterDrawTwo(color);
      cornerArt = renderCornerNumber('+2');
    } else if (value === 'wild') {
      centerArt = renderCenterWild();
      cornerArt = renderCornerWild();
    } else if (value === 'wild4') {
      centerArt = renderCenterWildFour();
      cornerArt = renderCornerNumber('+4');
    }

    return `
      <svg class="uno-card-svg" viewBox="0 0 200 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeAttr(name || value)}">
        <!-- Crisp White Card Frame -->
        <rect x="1.5" y="1.5" width="197" height="297" rx="22" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
        ${renderPlayfulBackdrop(color)}
        ${standardOval}
        ${centerArt}
        ${cornerArt}
      </svg>
    `;
  }

  /**
   * Render interactive HTML button for a card, with optional 3D flip,
   * playable/selected/locked states, and active Wild color indicator.
   */
  function renderCardHTML(card, opts) {
    ensureDefs();
    const o = opts || {};
    const sizeClass = o.size ? `uno-size-${o.size}` : '';
    const classes = ['uno-card', sizeClass];
    if (o.interactive !== false) classes.push('is-interactive');
    if (o.playable) classes.push('is-playable');
    if (o.jumpIn) classes.push('is-jumpin');
    if (o.pairAuto) classes.push('is-pair-auto');
    if (o.selected) classes.push('is-selected');
    if (o.dimmed) classes.push('is-dimmed');
    if (o.lockedLast) classes.push('is-locked-last');
    if (o.flippable) classes.push('uno-card-3d');
    if (o.flipped) classes.push('is-flipped');
    if (o.animateIn) classes.push('uno-animate-in');
    if (o.className) classes.push(o.className);

    const chosenColorMeta = o.chosenColor && COLOR_META[o.chosenColor];
    const ringHTML = chosenColorMeta
      ? `
        <span class="uno-card-color-ring" style="--uno-ring-color:${chosenColorMeta.main}"></span>
        <span class="uno-card-color-pill" style="--uno-ring-color:${chosenColorMeta.main}">
          <span class="uno-card-color-dot" style="--uno-ring-color:${chosenColorMeta.main}"></span>
          ${chosenColorMeta.name}
        </span>
      `
      : '';

    const lockHTML = o.lockedLast
      ? `<span class="uno-card-lock-pill">Cấm đánh cuối</span>`
      : o.jumpIn
        ? `<span class="uno-card-jumpin-pill">⚡ CƯỚP LƯỢT</span>`
        : o.pairAuto
          ? `<span class="uno-card-pair-pill">⚡ ĐÔI ×2</span>`
          : '';

    const innerHTML = o.flippable
      ? `
        <div class="uno-card-3d-inner">
          <div class="uno-card-face">${renderCardSVG(card, { faceDown: false })}</div>
          <div class="uno-card-face uno-card-face-back">${renderCardBackSVG()}</div>
        </div>
      `
      : renderCardSVG(card, { faceDown: !!o.faceDown });

    const label = o.faceDown ? 'Lá bài úp UNO' : (card.name || 'Lá bài UNO');
    const dataAttrs = [
      `data-card-id="${escapeAttr(card.id || 'back')}"`,
      `data-color="${escapeAttr(card.color || 'wild')}"`,
      `data-value="${escapeAttr(card.value || 'back')}"`,
    ].join(' ');

    return `<button type="button" class="${classes.filter(Boolean).join(' ')}" ${dataAttrs} aria-label="${escapeAttr(label)}"${o.style ? ` style="${escapeAttr(o.style)}"` : ''}>${innerHTML}${lockHTML}${ringHTML}</button>`;
  }

  function escapeAttr(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  global.UnoCards = {
    COLORS,
    COLOR_META,
    VALUE_META,
    VALUE_ORDER,
    ensureDefs,
    createStandardDeck,
    getUniqueCardDesigns,
    sortHand,
    renderCardSVG,
    renderCardBackSVG,
    renderCardHTML,
  };
})(window);
