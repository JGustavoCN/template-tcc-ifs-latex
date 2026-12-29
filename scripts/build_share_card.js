#!/usr/bin/env node
/**
 * build_share_card.js - Estado da Defesa e Kit de Compartilhamento Social (v3.1.0).
 *
 * Zero dependências npm externas (Node.js 18+ nativo):
 *   - resolveDefenseState(meta): fonte única de verdade para estado da defesa (usada
 *     também por build_portal.js para evitar falso badge "Aprovado:").
 *   - generateQrSvg(url, size): gerador ISO/IEC 18004 pure-JS (ECC Level M, V1–V10).
 *   - buildPostShareSvg (1080x1350), buildFeedShareSvg (1200x630) & buildStoryShareSvg (1080x1920) — paleta DESIGN.md.
 *   - buildShareTexts: textos prontos para WhatsApp, Status/Stories e LinkedIn.
 *   - generateShareKit: gera public/convite-defesa-post.png, convite-defesa-feed.png, convite-defesa-story.png
 *     e kits-compartilhamento.md SOMENTE quando \defesastatus indicar Agendada ou Aprovado.
 *
 * Licença: MIT (100% original — template-tcc-ifs-latex)
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const POST_FILE = 'convite-defesa-post.png';
const FEED_FILE = 'convite-defesa-feed.png';
const STORY_FILE = 'convite-defesa-story.png';
const KIT_MD_FILE = 'kits-compartilhamento.md';

function stripDiacritics(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeHttpUrl(raw) {
  const cleaned = String(raw || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.href;
  } catch (e) {
    return '';
  }
}

function wrapTextLines(text, maxCharsPerLine, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (let idx = 0; idx < words.length; idx++) {
    const word = words[idx];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines - 1) {
        current = words.slice(idx).join(' ');
        break;
      }
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, Math.max(10, maxCharsPerLine - 1)).replace(/[,;:\s]+$/, '') + '…';
    return kept;
  }
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && lines[lastIdx].length > maxCharsPerLine + 4) {
    const cut = lines[lastIdx].slice(0, maxCharsPerLine);
    const sp = cut.lastIndexOf(' ');
    lines[lastIdx] = (sp > 10 ? cut.slice(0, sp) : cut).replace(/[,;:\s]+$/, '') + '…';
  }
  return lines;
}

function detectPlatformLabel(urlStr) {
  const u = String(urlStr || '').toLowerCase();
  if (u.includes('meet.google.com')) return 'Google Meet';
  if (u.includes('teams.microsoft.com') || u.includes('teams.live.com')) return 'Microsoft Teams';
  if (u.includes('zoom.us')) return 'Zoom';
  if (u.includes('rnp.br') || u.includes('conferenciaweb')) return 'ConferênciaWeb RNP';
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'YouTube';
  return 'Sala Virtual';
}

function shortDisplayUrl(urlStr, maxLen = 46) {
  try {
    const u = new URL(urlStr);
    const compact = `${u.hostname}${u.pathname === '/' ? '' : u.pathname}`;
    return compact.length > maxLen ? compact.slice(0, maxLen - 1) + '…' : compact;
  } catch (_) {
    return String(urlStr || '').slice(0, maxLen);
  }
}

/**
 * Classifica o estado oficial da defesa usando \defesastatus como fonte primária.
 * Evita falso badge "Aprovado:" quando \defesastatus é "Agendada".
 */
function resolveDefenseState(meta) {
  const rawStatus = String((meta && meta.defesaStatus) || '').trim();
  const normStatus = stripDiacritics(rawStatus).toLowerCase();
  const rawDataAprov = String((meta && meta.dataAprovacao) || '').trim();
  const cleanDataAprov = /\\underline|\\hspace/.test(rawDataAprov) ? '' : rawDataAprov;
  const dataDefesa = String((meta && meta.dataDefesa) || '').trim();
  const horarioDefesa = String((meta && meta.horarioDefesa) || '').trim();
  const modalidadeDefesa = String((meta && meta.modalidadeDefesa) || '').trim();
  const localDefesa = String((meta && meta.localDefesa) || '').trim();
  const liveLinkUrl = sanitizeHttpUrl((meta && meta.linkDefesa) || '');
  const notaRaw = String((meta && meta.notaDefesa) || '').trim();

  let state = 'em_elaboracao';
  if (/aprovad/.test(normStatus)) {
    state = 'aprovado';
  } else if (/agendad|marcad|confirmad|previst/.test(normStatus)) {
    state = 'agendada';
  } else if (!normStatus && cleanDataAprov) {
    state = 'aprovado';
  }

  const isAprovado = state === 'aprovado';
  const isAgendada = state === 'agendada';
  const isElaboracao = state === 'em_elaboracao';

  let effectiveDate = '';
  if (isAprovado) {
    effectiveDate = cleanDataAprov || dataDefesa;
  } else if (isAgendada) {
    effectiveDate = dataDefesa;
  }

  const hasLiveLink = isAgendada && Boolean(liveLinkUrl);
  const platformLabel = hasLiveLink ? detectPlatformLabel(liveLinkUrl) : '';
  const notaDisplay = isAprovado && notaRaw ? notaRaw : '';

  let badgeLabel = '';
  if (isAprovado) {
    badgeLabel = effectiveDate ? `Aprovado · ${effectiveDate}` : 'Aprovado';
  } else if (isAgendada) {
    if (dataDefesa && horarioDefesa) badgeLabel = `Defesa Agendada · ${dataDefesa} às ${horarioDefesa}`;
    else if (dataDefesa) badgeLabel = `Defesa Agendada · ${dataDefesa}`;
    else badgeLabel = rawStatus || 'Defesa Agendada';
  } else {
    badgeLabel = rawStatus || '';
  }

  return {
    state,
    isAgendada,
    isAprovado,
    isElaboracao,
    badgeLabel,
    statusDisplay: rawStatus || (isAprovado ? 'Aprovado' : (isAgendada ? 'Agendada' : 'Em elaboração')),
    effectiveDate,
    dataDefesa,
    horarioDefesa,
    modalidadeDefesa,
    localDefesa,
    liveLinkUrl,
    hasLiveLink,
    platformLabel,
    notaDisplay
  };
}

// ============================================================================
// Gerador QR Code ISO/IEC 18004 Pure-JS (Byte Mode, ECC Level M, Versões 1–10)
// ============================================================================

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

// Versões 1–10, ECC Level M: [totalDataBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCoords]
const QR_SPECS_M = [
  null,
  { totalData: 16, ec: 10, g1: [1, 16], g2: [0, 0], align: [] },
  { totalData: 28, ec: 16, g1: [1, 28], g2: [0, 0], align: [6, 18] },
  { totalData: 44, ec: 26, g1: [1, 44], g2: [0, 0], align: [6, 22] },
  { totalData: 64, ec: 18, g1: [2, 32], g2: [0, 0], align: [6, 26] },
  { totalData: 86, ec: 24, g1: [2, 43], g2: [0, 0], align: [6, 30] },
  { totalData: 108, ec: 16, g1: [4, 27], g2: [0, 0], align: [6, 34] },
  { totalData: 124, ec: 18, g1: [4, 31], g2: [0, 0], align: [6, 22, 38] },
  { totalData: 154, ec: 22, g1: [2, 38], g2: [2, 39], align: [6, 24, 42] },
  { totalData: 182, ec: 22, g1: [3, 36], g2: [2, 37], align: [6, 26, 46] },
  { totalData: 216, ec: 26, g1: [4, 43], g2: [1, 44], align: [6, 28, 50] }
];

function computeBchFormat(mask) {
  // ECC M = 00
  const data = mask & 0x07;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= (0x537 << (i - 10));
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeBchVersion(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= (0x1f25 << (i - 12));
  }
  return (version << 12) | rem;
}

function buildQrMatrix(text) {
  const bytes = Buffer.from(String(text || ''), 'utf-8');
  let version = 0;
  for (let v = 1; v < QR_SPECS_M.length; v++) {
    // Byte mode: 4 bits mode + 8 bits (V1-V9) ou 16 bits (V10+) length + data
    const headerBytes = v >= 10 ? 3 : 2;
    if (bytes.length + headerBytes <= QR_SPECS_M[v].totalData) {
      version = v;
      break;
    }
  }
  if (version === 0) return null;

  const spec = QR_SPECS_M[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const totalDataBits = spec.totalData * 8;
  pushBits(0, Math.min(4, totalDataBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }
  const padCycle = [0xec, 0x11];
  let pIdx = 0;
  while (dataBytes.length < spec.totalData) {
    dataBytes.push(padCycle[pIdx++ % 2]);
  }

  // Divide em blocos e gera ECC
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < spec.g1[0]; i++) {
    const blk = dataBytes.slice(offset, offset + spec.g1[1]);
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, spec.ec));
    offset += spec.g1[1];
  }
  for (let i = 0; i < spec.g2[0]; i++) {
    const blk = dataBytes.slice(offset, offset + spec.g2[1]);
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, spec.ec));
    offset += spec.g2[1];
  }

  const codewords = [];
  const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) codewords.push(blk[i]);
  }
  for (let i = 0; i < spec.ec; i++) {
    for (const blk of ecBlocks) codewords.push(blk[i]);
  }

  const stream = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) stream.push((cw >>> i) & 1);
  }

  const size = 17 + version * 4;
  const makeGrid = () => Array.from({ length: size }, () => new Uint8Array(size));
  const baseModules = makeGrid();
  const isFunc = makeGrid();

  const setFunc = (r, c, val) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    baseModules[r][c] = val ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separadores
  const placeFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setFunc(r, c, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const align = spec.align;
  for (const ar of align) {
    for (const ac of align) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) === 2 || (dr === 0 && dc === 0);
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Dark module
  setFunc(4 * version + 9, 8, 1);

  // Reserva format info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = 1;
    isFunc[size - 1 - i][8] = 1;
  }

  // Version info (V >= 7)
  if (version >= 7) {
    const vBits = computeBchVersion(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Insere bits em zig-zag
  const dataGrid = makeGrid();
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunc[r][c] && bitIdx < stream.length) {
          dataGrid[r][c] = stream[bitIdx++];
        }
      }
    }
  }

  const maskFn = (mask, r, c) => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  };

  const applyFormat = (grid, mask) => {
    const fmt = computeBchFormat(mask);
    // Top-left horizontal: cols 0..5 = bits 14..9; col 7 = bit 8; col 8 = bit 7
    for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >>> (14 - i)) & 1;
    grid[8][7] = (fmt >>> 8) & 1;
    grid[8][8] = (fmt >>> 7) & 1;
    // Top-left vertical: row 7 = bit 6; rows 5..0 = bits 5..0
    grid[7][8] = (fmt >>> 6) & 1;
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = (fmt >>> (5 - i)) & 1;
    // Bottom-left vertical: rows (size-1)..(size-7) = bits 14..8 (preserva Dark Module em size-8!)
    for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;
    // Top-right horizontal: cols (size-8)..(size-1) = bits 7..0
    for (let i = 0; i < 8; i++) grid[8][size - 8 + i] = (fmt >>> (7 - i)) & 1;
  };

  const penaltyScore = (grid) => {
    let score = 0;
    // Penalidade 1: corridas horizontais e verticais >= 5
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Penalidade 2: blocos 2x2
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
      }
    }
    // Penalidade 4: proporção de escuros
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += grid[r][c];
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  };

  let bestGrid = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const g = makeGrid();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        g[r][c] = isFunc[r][c] ? baseModules[r][c] : (dataGrid[r][c] ^ (maskFn(mask, r, c) ? 1 : 0));
      }
    }
    applyFormat(g, mask);
    const sc = penaltyScore(g);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = g;
    }
  }
  return bestGrid;
}

function generateQrSvg(url, sizePx, opts = {}) {
  const matrix = buildQrMatrix(url);
  if (!matrix) return '';
  const modules = matrix.length;
  const quiet = opts.quiet ?? 4;
  const total = modules + quiet * 2;
  const fg = opts.fg || '#000000';
  const bg = opts.bg || '#ffffff';
  const parts = [];
  for (let r = 0; r < modules; r++) {
    let start = -1;
    for (let c = 0; c <= modules; c++) {
      const dark = c < modules && matrix[r][c] === 1;
      if (dark && start === -1) start = c;
      else if (!dark && start !== -1) {
        parts.push(`M${start + quiet},${r + quiet}h${c - start}v1h-${c - start}z`);
        start = -1;
      }
    }
  }
  const scale = (sizePx / total).toFixed(4);
  const tx = opts.x ?? 0;
  const ty = opts.y ?? 0;
  return `<g transform="translate(${tx}, ${ty}) scale(${scale})">
    <rect width="${total}" height="${total}" fill="${bg}"/>
    <path d="${parts.join('')}" fill="${fg}" shape-rendering="crispEdges"/>
  </g>`;
}

// ============================================================================
// Builders SVG — Post 4:5 (1080×1350), Feed (1200×630) e Story (1080×1920)
// ============================================================================

function getLogoBase64(logoIfsPath) {
  if (!logoIfsPath || !fs.existsSync(logoIfsPath)) return '';
  try {
    return fs.readFileSync(logoIfsPath).toString('base64');
  } catch (_) {
    return '';
  }
}

function getBancaSummaryLine(meta) {
  const members = (meta.banca || [])
    .filter(m => m.papel !== 'orientador' && m.papel !== 'coorientador')
    .map(m => m.nome);
  if (members.length === 0) return '';
  return members.join(' · ');
}

function buildPostShareSvg(meta, defenseState, repo, logoIfsPath) {
  const logoB64 = getLogoBase64(logoIfsPath);
  const isApproved = defenseState.isAprovado;
  const badgeText = isApproved ? 'TCC APROVADO' : 'CONVITE · DEFESA DE TCC';
  const badgeW = isApproved ? 290 : 388;

  const qrTarget = isApproved
    ? (repo.pagesUrl || '')
    : (defenseState.liveLinkUrl || repo.pagesUrl || '');
  const qrTitle = isApproved
    ? 'Leia no Portal'
    : (defenseState.hasLiveLink ? (defenseState.platformLabel || 'Sala Virtual') : 'Portal do TCC');
  const qrSvg = qrTarget ? generateQrSvg(qrTarget, 212, { x: 100, y: 1044, quiet: 4, fg: '#000000', bg: '#ffffff' }) : '';

  const logoBlock = logoB64
    ? `<rect x="824" y="68" width="168" height="168" rx="20" fill="#fafbf9" stroke="#c0c9c1" stroke-width="2"/>
       <image x="840" y="84" width="136" height="136" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,${logoB64}"/>`
    : '';

  const titleRaw = meta.titulo || 'Trabalho de Conclusão de Curso';
  let fontSize = 46;
  let maxChars = 24;
  if (titleRaw.length > 105) { fontSize = 34; maxChars = 34; }
  else if (titleRaw.length > 78) { fontSize = 38; maxChars = 30; }
  else if (titleRaw.length > 52) { fontSize = 42; maxChars = 27; }
  const titleLines = wrapTextLines(titleRaw, maxChars, 4);
  const lineH = Math.round(fontSize * 1.18);
  const titleY = 250;
  const titleSvg = titleLines
    .map((line, i) => `<text x="88" y="${titleY + i * lineH}" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="${fontSize}" font-weight="bold">${escapeXml(line)}</text>`)
    .join('\n  ');

  const coorMember = (meta.banca || []).find(m => m.papel === 'coorientador');
  const bancaMembers = (meta.banca || []).filter(m => m.papel !== 'orientador' && m.papel !== 'coorientador');
  const authCardY = Math.max(468, titleY + (titleLines.length - 1) * lineH + 46);
  const authLines = [];
  let ay = authCardY + 46;
  authLines.push(`<text x="122" y="${ay}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="24"><tspan font-weight="bold" fill="#79dd6b">Autor:</tspan> ${escapeXml(wrapTextLines(meta.autor, 50, 1)[0])}</text>`);
  ay += 36;
  authLines.push(`<text x="122" y="${ay}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="23"><tspan font-weight="bold" fill="#79dd6b">${escapeXml(meta.rotuloOrientador)}:</tspan> ${escapeXml(wrapTextLines(meta.orientador, 46, 1)[0])}</text>`);
  if (coorMember && coorMember.nome) {
    ay += 34;
    authLines.push(`<text x="122" y="${ay}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22"><tspan font-weight="bold" fill="#79dd6b">${escapeXml(coorMember.rotuloPapel || 'Coorientação')}:</tspan> ${escapeXml(wrapTextLines(coorMember.nome, 44, 1)[0])}</text>`);
  }
  if (bancaMembers.length > 0) {
    ay += 38;
    authLines.push(`<text x="122" y="${ay}" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="20" font-weight="bold">Banca Examinadora:</text>`);
    bancaMembers.slice(0, 3).forEach(m => {
      ay += 30;
      authLines.push(`<text x="122" y="${ay}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="21">• ${escapeXml(wrapTextLines(m.nome, 52, 1)[0])}</text>`);
    });
  }
  const authCardH = (ay + 28) - authCardY;

  const hlY = authCardY + authCardH + 28;
  const hlH = isApproved ? 180 : 194;
  let highlightSvg = '';
  if (isApproved) {
    const dateLine = defenseState.effectiveDate || `${meta.local} · ${meta.data}`;
    highlightSvg = `
      <rect x="88" y="${hlY}" width="904" height="${hlH}" rx="18" fill="#005306" stroke="#79dd6b" stroke-width="2.5"/>
      ${defenseState.notaDisplay
        ? `<text x="540" y="${hlY + 46}" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="21" font-weight="bold" letter-spacing="1.4">NOTA FINAL DA DEFESA</text>
           <text x="540" y="${hlY + 114}" text-anchor="middle" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="56" font-weight="bold">${escapeXml(defenseState.notaDisplay)}</text>
           <text x="540" y="${hlY + 154}" text-anchor="middle" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22">${escapeXml(dateLine)}</text>`
        : `<text x="540" y="${hlY + 76}" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="28" font-weight="bold">TRABALHO APROVADO PELA BANCA</text>
           <text x="540" y="${hlY + 124}" text-anchor="middle" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="24">${escapeXml(dateLine)}</text>`}`;
  } else {
    const whenText = [defenseState.dataDefesa || 'Data a confirmar', defenseState.horarioDefesa ? `às ${defenseState.horarioDefesa}` : ''].filter(Boolean).join(' ');
    const modLocal = [defenseState.modalidadeDefesa, defenseState.localDefesa].filter(Boolean).join(' · ') || 'Local a confirmar';
    const linkText = defenseState.hasLiveLink ? shortDisplayUrl(defenseState.liveLinkUrl, 46) : shortDisplayUrl(repo.pagesUrl || '', 46);
    const pillW = Math.min(820, Math.max(360, linkText.length * 14.8 + 56));
    const pillX = 540 - pillW / 2;
    highlightSvg = `
      <rect x="88" y="${hlY}" width="904" height="${hlH}" rx="18" fill="#1e2621" stroke="#79dd6b" stroke-width="2.5"/>
      <text x="540" y="${hlY + 52}" text-anchor="middle" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="32" font-weight="bold">${escapeXml(whenText)}</text>
      <text x="540" y="${hlY + 96}" text-anchor="middle" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="26">${escapeXml(modLocal)}</text>
      <rect x="${pillX}" y="${hlY + 118}" width="${pillW}" height="52" rx="10" fill="#005306" stroke="#79dd6b" stroke-width="1.8"/>
      <text x="540" y="${hlY + 152}" text-anchor="middle" fill="#caffbb" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="23" font-weight="bold">${escapeXml(linkText)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1350" viewBox="0 0 1080 1350">
  <rect width="1080" height="1350" fill="#161d19"/>
  <rect x="0" y="0" width="1080" height="18" fill="#359830"/>
  <rect x="0" y="1336" width="1080" height="14" fill="#359830"/>
  <polygon points="730,0 1080,0 1080,320" fill="#359830" fill-opacity="0.16"/>
  <polygon points="0,1040 320,1350 0,1350" fill="#79dd6b" fill-opacity="0.08"/>
  ${logoBlock}
  <rect x="88" y="68" width="${badgeW}" height="48" rx="24" fill="#005306" stroke="#79dd6b" stroke-width="2"/>
  <text x="${88 + badgeW / 2}" y="99" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="18" font-weight="bold" letter-spacing="1.0">${escapeXml(badgeText)}</text>
  <text x="88" y="158" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22">${escapeXml(`${meta.instituicaoSigla} · ${meta.campusNome}`)}</text>
  <text x="88" y="188" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="20">${escapeXml(meta.cursoNome)}</text>
  ${titleSvg}
  <rect x="88" y="${authCardY}" width="904" height="${authCardH}" rx="16" fill="#1e2621" stroke="#2f3832" stroke-width="2"/>
  ${authLines.join('\n  ')}
  ${highlightSvg}
  <line x1="88" y1="1008" x2="992" y2="1008" stroke="#2f3832" stroke-width="2"/>
  ${qrSvg ? `<rect x="88" y="1032" width="236" height="236" rx="16" fill="#ffffff" stroke="#c0c9c1" stroke-width="2"/>${qrSvg}` : ''}
  <text x="364" y="1096" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="30" font-weight="bold">${escapeXml(qrTitle)}</text>
  <text x="364" y="1138" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="25">Aponte a câmera do celular</text>
  <text x="364" y="1172" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22">${escapeXml(isApproved ? 'para acessar monografia, slides e artefatos' : 'para abrir diretamente o link da sessão')}</text>
  <text x="364" y="1232" fill="#79dd6b" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="20" font-weight="bold">${escapeXml(shortDisplayUrl(repo.pagesUrl || '', 48))}</text>
</svg>`;
}

function buildFeedShareSvg(meta, defenseState, repo, logoIfsPath) {
  const logoB64 = getLogoBase64(logoIfsPath);
  const isApproved = defenseState.isAprovado;
  const badgeText = isApproved ? 'TCC APROVADO' : 'CONVITE · DEFESA DE TCC';
  const badgeW = isApproved ? 228 : 302;
  const accentFill = '#79dd6b';

  const qrTarget = isApproved
    ? (repo.pagesUrl || '')
    : (defenseState.liveLinkUrl || repo.pagesUrl || '');
  const qrLabel = isApproved
    ? 'Leia no Portal'
    : (defenseState.hasLiveLink ? `${defenseState.platformLabel || 'Sala Virtual'}` : 'Portal do TCC');
  const qrSvg = qrTarget ? generateQrSvg(qrTarget, 164, { x: 960, y: 266, quiet: 4, fg: '#000000', bg: '#ffffff' }) : '';

  const logoBlock = logoB64
    ? `<rect x="960" y="54" width="164" height="164" rx="14" fill="#fafbf9" stroke="#c0c9c1" stroke-width="1.5"/>
       <image x="976" y="70" width="132" height="132" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,${logoB64}"/>`
    : '';

  const titleRaw = meta.titulo || 'Trabalho de Conclusão de Curso';
  let fontSize = 38;
  let maxChars = 32;
  let maxTitleLines = 3;
  if (titleRaw.length > 85) { fontSize = 27; maxChars = 46; maxTitleLines = 4; }
  else if (titleRaw.length > 68) { fontSize = 31; maxChars = 40; maxTitleLines = 3; }
  else if (titleRaw.length > 48) { fontSize = 35; maxChars = 35; maxTitleLines = 3; }
  const titleLines = wrapTextLines(titleRaw, maxChars, maxTitleLines);
  const lineH = Math.round(fontSize * 1.18);
  const titleY = titleLines.length >= 4 ? 170 : 184;
  const titleSvg = titleLines
    .map((line, i) => `<text x="78" y="${titleY + i * lineH}" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="${fontSize}" font-weight="bold">${escapeXml(line)}</text>`)
    .join('\n  ');

  const metaY = Math.min(342, titleY + (titleLines.length - 1) * lineH + 34);
  const bancaLine = getBancaSummaryLine(meta);
  const authorLine = wrapTextLines(meta.autor, 56, 1)[0];
  const advisorLine = wrapTextLines(meta.orientador, 52, 1)[0];

  // Bloco inferior esquerdo (x=78, w=846) com metadados da sessão ou nota final
  let infoCardSvg = '';
  if (isApproved) {
    const gradeBlock = defenseState.notaDisplay
      ? `<rect x="78" y="422" width="210" height="100" rx="12" fill="#005306" stroke="#79dd6b" stroke-width="2"/>
         <text x="183" y="456" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="14" font-weight="bold" letter-spacing="1.2">NOTA FINAL</text>
         <text x="183" y="500" text-anchor="middle" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="38" font-weight="bold">${escapeXml(defenseState.notaDisplay)}</text>`
      : '';
    const rightX = defenseState.notaDisplay ? 308 : 78;
    const rightW = defenseState.notaDisplay ? 616 : 846;
    const dateLine = defenseState.effectiveDate || `${meta.local} · ${meta.data}`;
    infoCardSvg = `
      ${gradeBlock}
      <rect x="${rightX}" y="422" width="${rightW}" height="100" rx="12" fill="#1e2621" stroke="#359830" stroke-width="1.5"/>
      <text x="${rightX + 24}" y="459" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="16" font-weight="bold">${escapeXml(dateLine)}</text>
      <text x="${rightX + 24}" y="491" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="18">Monografia, slides e artefatos disponíveis no Portal Web</text>`;
  } else {
    const whenParts = [];
    if (defenseState.dataDefesa) whenParts.push(defenseState.dataDefesa);
    if (defenseState.horarioDefesa) whenParts.push(`às ${defenseState.horarioDefesa}`);
    const whenText = whenParts.join(' ') || 'Data a confirmar';
    const modLocalParts = [];
    if (defenseState.modalidadeDefesa) modLocalParts.push(defenseState.modalidadeDefesa);
    if (defenseState.localDefesa) modLocalParts.push(defenseState.localDefesa);
    const modLocalText = modLocalParts.join(' · ') || 'Local a confirmar';
    const linkHint = defenseState.hasLiveLink ? shortDisplayUrl(defenseState.liveLinkUrl, 48) : shortDisplayUrl(repo.pagesUrl || '', 48);
    const pillW = Math.min(790, Math.max(250, linkHint.length * 10.8 + 44));

    infoCardSvg = `
      <rect x="78" y="418" width="846" height="114" rx="12" fill="#1e2621" stroke="#79dd6b" stroke-width="1.8"/>
      <text x="102" y="452" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22" font-weight="bold">${escapeXml(whenText)}</text>
      <text x="102" y="479" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="18">${escapeXml(modLocalText)}</text>
      <rect x="102" y="490" width="${pillW}" height="31" rx="7" fill="#005306" stroke="#79dd6b" stroke-width="1.2"/>
      <text x="${(102 + pillW / 2).toFixed(1)}" y="511" text-anchor="middle" fill="#fafbf9" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="17" font-weight="bold">${escapeXml(linkHint)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#161d19"/>
  <rect x="0" y="0" width="24" height="630" fill="#359830"/>
  <polygon points="860,0 1200,0 1200,320" fill="#359830" fill-opacity="0.18"/>
  <polygon points="1010,0 1200,0 1200,190" fill="#79dd6b" fill-opacity="0.10"/>
  <rect x="0" y="618" width="1200" height="12" fill="#359830"/>
  ${logoBlock}
  <rect x="78" y="54" width="${badgeW}" height="38" rx="19" fill="#005306" stroke="${accentFill}" stroke-width="1.5"/>
  <text x="${78 + badgeW / 2}" y="79" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="14" font-weight="bold" letter-spacing="0.9">${escapeXml(badgeText)}</text>
  <text x="78" y="126" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="18">${escapeXml(`${meta.instituicaoSigla} · ${meta.campusNome} · ${meta.cursoNome}`)}</text>
  ${titleSvg}
  <text x="78" y="${metaY}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="18"><tspan font-weight="bold">Autor:</tspan> ${escapeXml(authorLine)}</text>
  <text x="78" y="${metaY + 25}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="18"><tspan font-weight="bold">${escapeXml(meta.rotuloOrientador)}:</tspan> ${escapeXml(advisorLine)}</text>
  ${bancaLine ? `<text x="78" y="${metaY + 49}" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="16"><tspan font-weight="bold" fill="#ebf3eb">Banca:</tspan> ${escapeXml(wrapTextLines(bancaLine, 95, 1)[0])}</text>` : ''}
  ${infoCardSvg}
  ${qrSvg ? `<rect x="950" y="256" width="184" height="276" rx="14" fill="#ffffff" stroke="#c0c9c1" stroke-width="1.5"/>${qrSvg}<text x="1042" y="466" text-anchor="middle" fill="#005306" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="16" font-weight="bold">${escapeXml(qrLabel)}</text><text x="1042" y="490" text-anchor="middle" fill="#414943" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="13">Aponte a câmera</text><text x="1042" y="509" text-anchor="middle" fill="#414943" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="13">para acessar</text>` : ''}
  <line x1="78" y1="560" x2="1134" y2="560" stroke="#2f3832" stroke-width="1.5"/>
  <text x="78" y="592" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="17">${escapeXml(meta.instituicaoNome)}</text>
  <text x="1134" y="592" text-anchor="end" fill="#79dd6b" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="16" font-weight="bold">${escapeXml(shortDisplayUrl(repo.pagesUrl || '', 44))}</text>
</svg>`;
}

function buildStoryShareSvg(meta, defenseState, repo, logoIfsPath) {
  const logoB64 = getLogoBase64(logoIfsPath);
  const isApproved = defenseState.isAprovado;
  const badgeText = isApproved ? 'TCC APROVADO' : 'CONVITE · DEFESA DE TCC';
  const badgeW = isApproved ? 340 : 450;

  const qrTarget = isApproved
    ? (repo.pagesUrl || '')
    : (defenseState.liveLinkUrl || repo.pagesUrl || '');
  const qrCaption = isApproved
    ? 'Acesse a monografia, slides e artefatos'
    : (defenseState.hasLiveLink ? `Acesse via ${defenseState.platformLabel || 'sala virtual'}` : 'Leia mais no Portal do TCC');
  const qrSvg = qrTarget ? generateQrSvg(qrTarget, 248, { x: 416, y: 1358, quiet: 4, fg: '#000000', bg: '#ffffff' }) : '';

  const logoBlock = logoB64
    ? `<rect x="440" y="182" width="200" height="200" rx="24" fill="#fafbf9" stroke="#c0c9c1" stroke-width="2"/>
       <image x="458" y="200" width="164" height="164" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,${logoB64}"/>`
    : '';

  const titleRaw = meta.titulo || 'Trabalho de Conclusão de Curso';
  let fontSize = 52;
  let maxChars = 24;
  if (titleRaw.length > 105) { fontSize = 39; maxChars = 34; }
  else if (titleRaw.length > 74) { fontSize = 44; maxChars = 30; }
  const titleLines = wrapTextLines(titleRaw, maxChars, 5);
  const lineH = Math.round(fontSize * 1.2);
  const titleStartY = 588;
  const titleSvg = titleLines
    .map((line, i) => `<text x="540" y="${titleStartY + i * lineH}" text-anchor="middle" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="${fontSize}" font-weight="bold">${escapeXml(line)}</text>`)
    .join('\n  ');

  const bancaMembers = (meta.banca || []).filter(m => m.papel !== 'orientador' && m.papel !== 'coorientador');
  const bancaSvg = bancaMembers.slice(0, 3)
    .map((m, i) => `<text x="128" y="${996 + i * 34}" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="23">• ${escapeXml(m.nome)}</text>`)
    .join('\n  ');

  let highlightSvg = '';
  if (isApproved) {
    const dateLine = defenseState.effectiveDate || `${meta.local} · ${meta.data}`;
    highlightSvg = `
      <rect x="88" y="1116" width="904" height="196" rx="20" fill="#005306" stroke="#79dd6b" stroke-width="2.5"/>
      ${defenseState.notaDisplay
        ? `<text x="540" y="1174" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22" font-weight="bold" letter-spacing="1.6">NOTA FINAL DA DEFESA</text>
           <text x="540" y="1240" text-anchor="middle" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="60" font-weight="bold">${escapeXml(defenseState.notaDisplay)}</text>
           <text x="540" y="1282" text-anchor="middle" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="22">${escapeXml(dateLine)}</text>`
        : `<text x="540" y="1202" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="29" font-weight="bold">TRABALHO APROVADO PELA BANCA</text>
           <text x="540" y="1252" text-anchor="middle" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="24">${escapeXml(dateLine)}</text>`}`;
  } else {
    const whenText = [defenseState.dataDefesa || 'Data a confirmar', defenseState.horarioDefesa ? `às ${defenseState.horarioDefesa}` : ''].filter(Boolean).join(' ');
    const modLocal = [defenseState.modalidadeDefesa, defenseState.localDefesa].filter(Boolean).join(' · ') || 'Local a confirmar';
    const linkHint = defenseState.hasLiveLink ? shortDisplayUrl(defenseState.liveLinkUrl, 44) : shortDisplayUrl(repo.pagesUrl || '', 44);
    const pillW = Math.min(820, Math.max(360, linkHint.length * 15.2 + 56));
    const pillX = 540 - pillW / 2;
    highlightSvg = `
      <rect x="88" y="1116" width="904" height="196" rx="20" fill="#1e2621" stroke="#79dd6b" stroke-width="2.5"/>
      <text x="540" y="1170" text-anchor="middle" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="32" font-weight="bold">${escapeXml(whenText)}</text>
      <text x="540" y="1216" text-anchor="middle" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="27">${escapeXml(modLocal)}</text>
      <rect x="${pillX}" y="1236" width="${pillW}" height="54" rx="12" fill="#005306" stroke="#79dd6b" stroke-width="1.8"/>
      <text x="540" y="1271" text-anchor="middle" fill="#fafbf9" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="24" font-weight="bold">${escapeXml(linkHint)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1920" viewBox="0 0 1080 1920">
  <rect width="1080" height="1920" fill="#161d19"/>
  <rect x="0" y="0" width="1080" height="22" fill="#359830"/>
  <rect x="0" y="1898" width="1080" height="22" fill="#359830"/>
  <polygon points="720,0 1080,0 1080,440" fill="#359830" fill-opacity="0.16"/>
  <polygon points="0,1480 380,1920 0,1920" fill="#79dd6b" fill-opacity="0.08"/>
  ${logoBlock}
  <text x="540" y="432" text-anchor="middle" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="23">${escapeXml(`${meta.instituicaoSigla} · ${meta.campusNome} · ${meta.cursoNome}`)}</text>
  <rect x="${540 - badgeW / 2}" y="468" width="${badgeW}" height="52" rx="26" fill="#005306" stroke="#79dd6b" stroke-width="2"/>
  <text x="540" y="502" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="20" font-weight="bold" letter-spacing="1.2">${escapeXml(badgeText)}</text>
  ${titleSvg}
  <rect x="88" y="838" width="904" height="248" rx="18" fill="#1e2621" stroke="#2f3832" stroke-width="2"/>
  <text x="128" y="886" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="25"><tspan font-weight="bold" fill="#79dd6b">Autor:</tspan> ${escapeXml(meta.autor)}</text>
  <text x="128" y="924" fill="#ebf3eb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="24"><tspan font-weight="bold" fill="#79dd6b">${escapeXml(meta.rotuloOrientador)}:</tspan> ${escapeXml(meta.orientador)}</text>
  ${bancaMembers.length > 0 ? `<text x="128" y="962" fill="#79dd6b" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="21" font-weight="bold">Banca Examinadora:</text>\n  ${bancaSvg}` : ''}
  ${highlightSvg}
  ${qrSvg ? `<rect x="398" y="1340" width="284" height="284" rx="20" fill="#ffffff" stroke="#c0c9c1" stroke-width="2"/>${qrSvg}<text x="540" y="1676" text-anchor="middle" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="26" font-weight="bold">${escapeXml(qrCaption)}</text>` : ''}
  <text x="540" y="1726" text-anchor="middle" fill="#79dd6b" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="24" font-weight="bold">${escapeXml(shortDisplayUrl(repo.pagesUrl || '', 46))}</text>
</svg>`;
}

function renderSvgToPng(svgString, width, height, destPath) {
  const pyCode = [
    'import sys, fitz',
    'data = sys.stdin.buffer.read()',
    'doc = fitz.open(stream=data, filetype="svg")',
    'w, h = float(sys.argv[2]), float(sys.argv[3])',
    'mat = fitz.Matrix(w / doc[0].rect.width, h / doc[0].rect.height)',
    'pix = doc[0].get_pixmap(matrix=mat, alpha=False)',
    'pix.save(sys.argv[1])'
  ].join('\n');

  for (const pyBin of ['python', 'python3']) {
    try {
      const res = spawnSync(pyBin, ['-c', pyCode, destPath, String(width), String(height)], {
        input: Buffer.from(svgString, 'utf-8'),
        encoding: 'utf-8',
        timeout: 20000
      });
      if (!res.error && res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
        return { ok: true, renderer: `${pyBin}/PyMuPDF` };
      }
    } catch (_) {}
  }

  try {
    const res = spawnSync('rsvg-convert', ['-w', String(width), '-h', String(height), '-o', destPath], {
      input: Buffer.from(svgString, 'utf-8'),
      encoding: 'utf-8',
      timeout: 20000
    });
    if (!res.error && res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
      return { ok: true, renderer: 'rsvg-convert' };
    }
  } catch (_) {}

  return { ok: false, renderer: null };
}

function excerptSentences(text, maxLen = 320) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastPeriod = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (lastPeriod > 100) return cut.slice(0, lastPeriod + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`;
}

function buildShareTexts(meta, defenseState, preTextuais, repo) {
  const pagesUrl = repo.pagesUrl || '';
  const bancaNames = (meta.banca || [])
    .filter(m => m.papel !== 'orientador' && m.papel !== 'coorientador')
    .map(m => m.nome);
  const resumoExcerpt = excerptSentences(preTextuais && preTextuais.resumo, 320);
  const artefatosLines = (meta.artefatos || []).slice(0, 8).map(a => {
    const isInpi = a.tipo === 'inpi' || a.tipo === 'registro';
    return `• ${isInpi ? '[Registro INPI] ' : ''}${a.rotulo}: ${a.url}`;
  });

  let whatsapp = '';
  let story = '';
  let linkedin = '';

  if (defenseState.isAprovado) {
    const notaTxt = defenseState.notaDisplay ? ` com nota ${defenseState.notaDisplay}` : '';
    const dateTxt = defenseState.effectiveDate ? ` (${defenseState.effectiveDate})` : '';
    whatsapp = [
      `🎉 *TCC Aprovado!*`,
      ``,
      `Meu trabalho *"${meta.titulo}"* foi aprovado${notaTxt} no curso de ${meta.cursoNome} (${meta.instituicaoSigla} – ${meta.campusNome})${dateTxt}.`,
      ``,
      `👨‍🏫 ${meta.rotuloOrientador}: ${meta.orientador}`,
      ...(bancaNames.length ? [`👥 Banca: ${bancaNames.join(', ')}`] : []),
      ...(pagesUrl ? [``, `📄 Monografia, slides e artefatos: ${pagesUrl}`] : [])
    ].join('\n');

    story = [
      `TCC aprovado${notaTxt}!`,
      `"${meta.titulo}" — ${meta.instituicaoSigla} ${meta.campusNome}.`,
      pagesUrl ? `Confira a monografia e os slides no link: ${pagesUrl}` : ''
    ].filter(Boolean).join('\n');

    linkedin = [
      `É com muita alegria que compartilho a aprovação do meu Trabalho de Conclusão de Curso (TCC)${notaTxt} no curso de ${meta.cursoNome} do ${meta.instituicaoNome} – ${meta.campusNome}${dateTxt}.`,
      ``,
      `Título: "${meta.titulo}"`,
      ...(resumoExcerpt ? [``, resumoExcerpt] : []),
      ``,
      `Agradeço imensamente à orientação (${meta.orientador})${bancaNames.length ? ` e à banca examinadora (${bancaNames.join(', ')})` : ''} pelas contribuições e pela condução rigorosa.`,
      ...(pagesUrl ? [``, `Portal completo (monografia, slides e citação ABNT/BibTeX): ${pagesUrl}`] : []),
      ...(artefatosLines.length ? [``, `Artefatos do projeto:`, ...artefatosLines] : []),
      ``,
      `#TCC #${meta.instituicaoSigla.replace(/\s+/g, '')} #PesquisaCientifica #SistemasDeInformacao`
    ].join('\n');
  } else {
    const whenParts = [
      defenseState.dataDefesa || 'Data a confirmar',
      defenseState.horarioDefesa ? `às ${defenseState.horarioDefesa}` : ''
    ].filter(Boolean).join(' ');
    const localParts = [defenseState.modalidadeDefesa, defenseState.localDefesa].filter(Boolean).join(' — ');

    whatsapp = [
      `🎓 *Convite — Defesa Pública de TCC*`,
      ``,
      `Gostaria de convidar você para assistir à defesa do meu TCC: *"${meta.titulo}"* (${meta.cursoNome} — ${meta.instituicaoSigla} ${meta.campusNome}).`,
      ``,
      `📅 *Data e horário:* ${whenParts}`,
      ...(localParts ? [`📍 *Local/Modalidade:* ${localParts}`] : []),
      ...(defenseState.hasLiveLink ? [`🔗 *Sala (${defenseState.platformLabel}):* ${defenseState.liveLinkUrl}`] : []),
      `👨‍🏫 *${meta.rotuloOrientador}:* ${meta.orientador}`,
      ...(bancaNames.length ? [`👥 *Banca:* ${bancaNames.join(', ')}`] : []),
      ...(pagesUrl ? [``, `📄 Monografia e resumo disponíveis em: ${pagesUrl}`] : [])
    ].join('\n');

    story = [
      `Convite aberto para a defesa do meu TCC!`,
      `${whenParts}${localParts ? ` · ${localParts}` : ''}.`,
      defenseState.hasLiveLink ? `Sala: ${defenseState.liveLinkUrl}` : (pagesUrl ? `Detalhes: ${pagesUrl}` : '')
    ].filter(Boolean).join('\n');

    linkedin = [
      `Convido colegas, docentes e a comunidade acadêmica para a defesa pública do meu Trabalho de Conclusão de Curso (TCC) no ${meta.instituicaoNome} – ${meta.campusNome}.`,
      ``,
      `Título: "${meta.titulo}"`,
      ...(resumoExcerpt ? [``, resumoExcerpt] : []),
      ``,
      `Data e horário: ${whenParts}`,
      ...(localParts ? [`Modalidade / Local: ${localParts}`] : []),
      ...(defenseState.hasLiveLink ? [`Link da sala (${defenseState.platformLabel}): ${defenseState.liveLinkUrl}`] : []),
      `${meta.rotuloOrientador}: ${meta.orientador}`,
      ...(bancaNames.length ? [`Banca examinadora: ${bancaNames.join(', ')}`] : []),
      ...(pagesUrl ? [``, `Versão de defesa e resumo: ${pagesUrl}`] : []),
      ...(artefatosLines.length ? [``, `Artefatos disponíveis:`, ...artefatosLines] : []),
      ``,
      `#TCC #DefesaDeTCC #${meta.instituicaoSigla.replace(/\s+/g, '')} #SistemasDeInformacao`
    ].join('\n');
  }

  const markdown = [
    `# Kit de Compartilhamento — ${defenseState.isAprovado ? 'TCC Aprovado' : 'Convite de Defesa'}`,
    '',
    `- **Trabalho:** ${meta.titulo}`,
    `- **Autor(a):** ${meta.autor}`,
    `- **Status:** ${defenseState.statusDisplay}`,
    ...(defenseState.effectiveDate ? [`- **Data:** ${defenseState.effectiveDate}${defenseState.horarioDefesa && defenseState.isAgendada ? ` às ${defenseState.horarioDefesa}` : ''}`] : []),
    ...(defenseState.modalidadeDefesa ? [`- **Modalidade:** ${defenseState.modalidadeDefesa}`] : []),
    ...(defenseState.localDefesa ? [`- **Local:** ${defenseState.localDefesa}`] : []),
    ...(defenseState.hasLiveLink ? [`- **Link da sala:** ${defenseState.liveLinkUrl}`] : []),
    ...(defenseState.notaDisplay ? [`- **Nota final:** ${defenseState.notaDisplay}`] : []),
    ...(pagesUrl ? [`- **Portal Web:** ${pagesUrl}`] : []),
    `- **Imagem Post 4:5 (1080×1350 — Feed do Instagram, LinkedIn e WhatsApp):** \`${POST_FILE}\``,
    `- **Imagem Horizontal (1200×630 — LinkedIn horizontal, apresentações e banner):** \`${FEED_FILE}\``,
    `- **Imagem Story/Status 9:16 (1080×1920 — WhatsApp Status e Instagram Stories):** \`${STORY_FILE}\``,
    '',
    '## WhatsApp (grupos e contatos)',
    '',
    '```text',
    whatsapp,
    '```',
    '',
    '## Status do WhatsApp / Instagram Stories',
    '',
    '```text',
    story,
    '```',
    '',
    '## LinkedIn',
    '',
    '```text',
    linkedin,
    '```',
    ''
  ].join('\n');

  return { whatsapp, story, linkedin, markdown };
}

function generateShareKit(outputDir, { meta, preTextuais, repo, logoIfsPath }) {
  const defenseState = resolveDefenseState(meta);
  const postPath = path.join(outputDir, POST_FILE);
  const feedPath = path.join(outputDir, FEED_FILE);
  const storyPath = path.join(outputDir, STORY_FILE);
  const mdPath = path.join(outputDir, KIT_MD_FILE);

  if (defenseState.isElaboracao) {
    for (const stale of [postPath, feedPath, storyPath, mdPath]) {
      if (fs.existsSync(stale)) {
        try { fs.unlinkSync(stale); } catch (_) {}
      }
    }
    return {
      enabled: false,
      state: defenseState.state,
      postFile: null,
      feedFile: null,
      storyFile: null,
      markdownFile: null,
      texts: null
    };
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const postSvg = buildPostShareSvg(meta, defenseState, repo, logoIfsPath);
  const feedSvg = buildFeedShareSvg(meta, defenseState, repo, logoIfsPath);
  const storySvg = buildStoryShareSvg(meta, defenseState, repo, logoIfsPath);

  const postRes = renderSvgToPng(postSvg, 1080, 1350, postPath);
  const feedRes = renderSvgToPng(feedSvg, 1200, 630, feedPath);
  const storyRes = renderSvgToPng(storySvg, 1080, 1920, storyPath);
  const texts = buildShareTexts(meta, defenseState, preTextuais, repo);

  fs.writeFileSync(mdPath, texts.markdown, 'utf-8');

  return {
    enabled: true,
    state: defenseState.state,
    postFile: postRes.ok ? POST_FILE : null,
    feedFile: feedRes.ok ? FEED_FILE : null,
    storyFile: storyRes.ok ? STORY_FILE : null,
    postRenderer: postRes.renderer,
    feedRenderer: feedRes.renderer,
    storyRenderer: storyRes.renderer,
    markdownFile: KIT_MD_FILE,
    texts: {
      whatsapp: texts.whatsapp,
      story: texts.story,
      linkedin: texts.linkedin
    }
  };
}

module.exports = {
  POST_FILE,
  FEED_FILE,
  STORY_FILE,
  KIT_MD_FILE,
  resolveDefenseState,
  generateQrSvg,
  buildPostShareSvg,
  buildFeedShareSvg,
  buildStoryShareSvg,
  buildShareTexts,
  generateShareKit
};
