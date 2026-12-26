/* ==========================================================================
   MINIMAL ZERO-DEPENDENCY QR CODE SVG GENERATOR (Byte Mode, ECC Level L)
   Supports Versions 1–6 (up to 134 UTF-8 bytes) — scannable on iOS & Android
   Exposes window.UnoQR.renderSVG(text, size)
   ========================================================================== */

(function (global) {
  'use strict';

  // GF(256) log/exp tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGenerator(ecCount);
    const rem = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecCount - 1] = 0;
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  // Version specs for ECC Level L (single block for v1..v5, 2 blocks for v6)
  const VERSIONS = [
    null,
    { size: 21, dataBytes: 19, ecPerBlock: 7, blocks: 1, align: [] },
    { size: 25, dataBytes: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
    { size: 29, dataBytes: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
    { size: 33, dataBytes: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
    { size: 37, dataBytes: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
    { size: 41, dataBytes: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
  ];

  function encodeQR(text) {
    const bytes = new TextEncoder().encode(String(text || ''));
    let ver = 1;
    while (ver < VERSIONS.length && bytes.length + 2 > VERSIONS[ver].dataBytes) ver++;
    if (ver >= VERSIONS.length) ver = VERSIONS.length - 1;
    const spec = VERSIONS[ver];
    const maxPayload = spec.dataBytes - 2;
    const payload = bytes.slice(0, maxPayload);

    // Build bit stream: 0100 (byte mode) + 8-bit length + bytes + terminator + padding
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);
    const totalDataBits = spec.dataBytes * 8;
    pushBits(0, Math.min(4, totalDataBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < totalDataBits) {
      pushBits(padBytes[padIdx % 2], 8);
      padIdx++;
    }

    const codewords = new Uint8Array(spec.dataBytes);
    for (let i = 0; i < spec.dataBytes; i++) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bits[i * 8 + k];
      codewords[i] = b;
    }

    // Split into blocks & interleave
    const blockSize = Math.floor(spec.dataBytes / spec.blocks);
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const slice = codewords.slice(b * blockSize, (b + 1) * blockSize);
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
    }
    const finalBytes = [];
    for (let i = 0; i < blockSize; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
    }

    // Matrix setup: 0 = empty, 1 = light, 2 = dark; isFunc tracks fixed modules
    const n = spec.size;
    const mat = Array.from({ length: n }, () => new Uint8Array(n));
    const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

    const setFunc = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= n || c >= n) return;
      mat[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= n || c >= n) continue;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          setFunc(r, c, dist !== 2 && dist !== 4);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    // Timing patterns
    for (let i = 8; i < n - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    for (let i = 0; i < spec.align.length; i++) {
      for (let j = 0; j < spec.align.length; j++) {
        const cr = spec.align[i], cc = spec.align[j];
        if (isFunc[cr][cc]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Reserve format info & dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) setFunc(8, n - 1 - i, false);
    for (let i = 0; i < 7; i++) setFunc(n - 1 - i, 8, false);
    setFunc(n - 8, 8, true);

    // Place data bits in zigzag columns
    let bitIdx = 0;
    const totalBits = finalBytes.length * 8;
    let upward = true;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) {
        const r = upward ? n - 1 - vert : vert;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (!isFunc[r][c]) {
            let dark = false;
            if (bitIdx < totalBits) {
              dark = ((finalBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
              bitIdx++;
            }
            // Mask 0: (r + c) % 2 == 0
            if ((r + c) % 2 === 0) dark = !dark;
            mat[r][c] = dark ? 1 : 0;
          }
        }
      }
      upward = !upward;
    }

    // Format bits for ECC Level L (01) + Mask 0 (000) -> 0b01000 -> BCH + XOR 0x5412 = 0x77c4
    const fmt = 0x77c4;
    for (let i = 0; i <= 5; i++) mat[8][i] = (fmt >> (14 - i)) & 1;
    mat[8][7] = (fmt >> 8) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 6) & 1;
    for (let i = 0; i <= 5; i++) mat[5 - i][8] = (fmt >> (5 - i)) & 1;

    for (let i = 0; i < 8; i++) mat[8][n - 1 - i] = (fmt >> i) & 1;
    for (let i = 0; i < 7; i++) mat[n - 7 + i][8] = (fmt >> (14 - i)) & 1;

    return mat;
  }

  function renderSVG(text, pxSize) {
    const mat = encodeQR(text);
    const n = mat.length;
    const quiet = 3;
    const full = n + quiet * 2;
    const size = pxSize || 168;
    let paths = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="Mã QR vào phòng UNO"><rect width="${full}" height="${full}" fill="#FFFFFF" rx="2"/><path d="${paths}" fill="#111827"/></svg>`;
  }

  global.UnoQR = { encodeQR, renderSVG };
})(window);
