#!/usr/bin/env node
/**
 * build_portal.js - Construtor do Portal Web Acadêmico Dinâmico para GitHub Pages (v3.0.0).
 *
 * FONTE ÚNICA DE VERDADE:
 *   Lê TODOS os metadados do trabalho, orientação, banca examinadora e links de artefatos
 *   diretamente de src/metadados.tex (com fallback para src/main.tex legado), além de:
 *   - src/pre-textuais/resumo.tex (fallback src/pre-textuais.tex): Resumo, Palavras-chave, Abstract e Keywords.
 *   - src/config.tex: Diretrizes tipográficas, normas ABNT e layout institucional.
 *   - src/build/main.toc: Sumário completo (Capítulos, Seções, Apêndices e Anexos).
 *   - src/build/main.pdf & main.log: Quantidade exata de páginas e tamanho do PDF.
 *   - slides/build/apresentacao.pdf: Slides Beamer da defesa (quando compilados).
 *   - src/referencias.bib & main.bbl: Contagem de referências catalogadas vs. citadas.
 *   - Git / GitHub Actions: Commit hash, branch, repositório e timestamp (Horário de Brasília).
 *
 * PRIVACIDADE: Nunca lê docs/banca/privado/ nem docs/banca/lattes/.
 */

const fs = require('fs');
const path = require('path');
const { execSync, spawnSync } = require('child_process');
const { countProjectWords } = require('./lib/word_counter');
const { parseBibFile, collectCitedKeys, normalizeDoi, extractArxivId } = require('./check_refs');
const { resolveDefenseState, generateShareKit } = require('./build_share_card');

const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const buildDir = path.join(srcDir, 'build');
const slidesDir = path.join(rootDir, 'slides');
const webDir = path.join(rootDir, 'web');
const assetsDir = path.join(rootDir, 'assets');
const outputDir = path.join(rootDir, 'public');

/**
 * Valida estritamente URLs externas (permite apenas http/https e bloqueia caracteres de controle).
 */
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

/**
 * Serializa JSON de forma segura para injeção dentro de tags <script> (anti-XSS/breakout).
 */
function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/<\//g, '<\\/')
    .replace(/<!--/g, '<\\!--')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Constrói a capa Open Graph padrão (1200x630) alinhada 100% ao DESIGN.md.
 */
function buildDefaultOgSvg(logoIfsPath) {
  let logoBlock = '';
  if (logoIfsPath && fs.existsSync(logoIfsPath)) {
    try {
      const b64 = fs.readFileSync(logoIfsPath).toString('base64');
      logoBlock = `
        <rect x="944" y="64" width="184" height="184" rx="12" fill="#fafbf9" stroke="#c0c9c1" stroke-width="1.5"/>
        <image x="960" y="80" width="152" height="152" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,${b64}"/>
      `;
    } catch (e) {}
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#161d19"/>
  <rect x="0" y="0" width="26" height="630" fill="#359830"/>
  <polygon points="840,0 1200,0 1200,360" fill="#359830" fill-opacity="0.20"/>
  <polygon points="990,0 1200,0 1200,210" fill="#79dd6b" fill-opacity="0.12"/>
  <rect x="0" y="618" width="1200" height="12" fill="#359830" fill-opacity="0.72"/>
  ${logoBlock}
  <rect x="86" y="68" width="320" height="38" rx="19" fill="#005306" stroke="#79dd6b" stroke-width="1.5"/>
  <text x="246" y="93" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="14" font-weight="bold" letter-spacing="0.8">TRABALHO DE CONCLUSÃO DE CURSO</text>

  <text x="86" y="156" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="21">Instituto Federal de Educação, Ciência e Tecnologia de Sergipe</text>

  <text x="86" y="256" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="54" font-weight="bold">Monografia &amp; Slides</text>
  <text x="86" y="320" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="54" font-weight="bold">em Padrão ABNT</text>

  <rect x="86" y="362" width="160" height="5" rx="2.5" fill="#79dd6b"/>

  <text x="86" y="422" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="24">Portal Acadêmico com PDF, Resumo, Banca, Referências e Citação</text>

  <line x1="86" y1="538" x2="1128" y2="538" stroke="#2f3832" stroke-width="1.5"/>
  <text x="86" y="576" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="19">IFS · Campus Lagarto · Sistemas de Informação</text>
  <text x="1128" y="576" text-anchor="end" fill="#79dd6b" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="17" font-weight="bold">ABNT NBR 14724 · 6023 · 10520:2023</text>
</svg>`;
}

/**
 * Regenera assets/favicon.png (192x192), assets/readme-banner.png (1200x260)
 * e assets/og-cover-default.png (1200x630 — paleta DESIGN.md) via Python/PyMuPDF.
 */
function syncBrandAssets() {
  const logoTemplateSvg = path.join(assetsDir, 'logo-template.svg');
  const legacyLogoSvg = path.join(rootDir, 'logo.svg');
  const resolvedTemplateLogo = fs.existsSync(logoTemplateSvg) ? logoTemplateSvg : legacyLogoSvg;
  const logoIfsPath = path.join(srcDir, 'logo_ifs.png');

  if (!fs.existsSync(resolvedTemplateLogo)) {
    console.error('[ERRO] Logo do template não encontrada em assets/logo-template.svg nem em logo.svg.');
    process.exit(1);
  }

  const defaultOgSvg = buildDefaultOgSvg(logoIfsPath);

  const pyScript = `
import re, base64, sys, fitz
from pathlib import Path

tpl_path = Path(sys.argv[1])
ifs_path = Path(sys.argv[2])
fav_out = Path(sys.argv[3])
banner_out = Path(sys.argv[4])
og_default_out = Path(sys.argv[5])
og_svg_bytes = sys.stdin.buffer.read()

svg_txt = tpl_path.read_text(encoding='utf-8')
imgs = re.findall(r'data:image/png;base64,([A-Za-z0-9+/=]+)', svg_txt)

if len(imgs) >= 2:
    mask_pix = fitz.Pixmap(base64.b64decode(imgs[0]))
    rgb_pix = fitz.Pixmap(base64.b64decode(imgs[1]))
    w, h = rgb_pix.width, rgb_pix.height
    rgb_s, mask_s = rgb_pix.samples, mask_pix.samples
    rgba = bytearray(w * h * 4)
    min_x, min_y, max_x, max_y = w, h, 0, 0
    for y in range(h):
        row_off = y * w
        for x in range(w):
            i = row_off + x
            a = mask_s[i]
            o4, o3 = i * 4, i * 3
            rgba[o4], rgba[o4+1], rgba[o4+2], rgba[o4+3] = rgb_s[o3], rgb_s[o3+1], rgb_s[o3+2], a
            if a > 20:
                min_x, max_x = min(min_x, x), max(max_x, x)
                min_y, max_y = min(min_y, y), max(max_y, y)
    bw, bh = max_x - min_x + 1, max_y - min_y + 1
    side = max(bw, bh)
    cx, cy = (min_x + max_x) // 2, (min_y + max_y) // 2
    x0, y0 = max(0, cx - side // 2), max(0, cy - side // 2)
    x1, y1 = min(w, x0 + side), min(h, y0 + side)
    sq_rgba = bytearray(side * side * 4)
    for y in range(y0, y1):
        dy = y - y0 + (side - (y1 - y0)) // 2
        for x in range(x0, x1):
            dx = x - x0 + (side - (x1 - x0)) // 2
            src, dst = (y * w + x) * 4, (dy * side + dx) * 4
            sq_rgba[dst:dst+4] = rgba[src:src+4]
    out_pix = fitz.Pixmap(fitz.csRGB, side, side, bytes(sq_rgba), True)
else:
    doc = fitz.open(str(tpl_path))
    out_pix = doc[0].get_pixmap(alpha=True)

logo_b64 = base64.b64encode(out_pix.tobytes('png')).decode('ascii')

fav_svg = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="192" height="192" viewBox="0 0 192 192">
  <rect x="2" y="2" width="188" height="188" rx="34" fill="#fafbf9" stroke="#c0c9c1" stroke-width="4"/>
  <image x="14" y="14" width="164" height="164" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{logo_b64}"/>
</svg>'''
fav_doc = fitz.open(stream=fav_svg.encode('utf-8'), filetype='svg')
fav_mat = fitz.Matrix(192 / fav_doc[0].rect.width, 192 / fav_doc[0].rect.height)
fav_out.parent.mkdir(parents=True, exist_ok=True)
fav_doc[0].get_pixmap(matrix=fav_mat, alpha=True).save(str(fav_out))

if ifs_path.exists():
    ifs_b64 = base64.b64encode(ifs_path.read_bytes()).decode('ascii')
    banner_svg = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="260" viewBox="0 0 1200 260">
  <rect x="4" y="4" width="1192" height="252" rx="36" fill="#fafbf9" stroke="#c0c9c1" stroke-width="3"/>
  <image x="200" y="30" width="200" height="200" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{ifs_b64}"/>
  <line x1="600" y1="48" x2="600" y2="212" stroke="#c0c9c1" stroke-width="3" stroke-linecap="round"/>
  <image x="802" y="32" width="196" height="196" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{logo_b64}"/>
</svg>'''
    banner_out.parent.mkdir(parents=True, exist_ok=True)
    bdoc = fitz.open(stream=banner_svg.encode('utf-8'), filetype='svg')
    bmat = fitz.Matrix(1200 / bdoc[0].rect.width, 260 / bdoc[0].rect.height)
    bdoc[0].get_pixmap(matrix=bmat, alpha=True).save(str(banner_out))

if og_svg_bytes:
    og_default_out.parent.mkdir(parents=True, exist_ok=True)
    odoc = fitz.open(stream=og_svg_bytes, filetype='svg')
    omat = fitz.Matrix(1200 / odoc[0].rect.width, 630 / odoc[0].rect.height)
    odoc[0].get_pixmap(matrix=omat, alpha=False).save(str(og_default_out))
`;

  const favDest = path.join(assetsDir, 'favicon.png');
  const bannerDest = path.join(assetsDir, 'readme-banner.png');
  const ogDefaultDest = path.join(assetsDir, 'og-cover-default.png');
  const oldBannerSvg = path.join(assetsDir, 'readme-banner.svg');
  for (const pyBin of ['python', 'python3']) {
    const res = spawnSync(pyBin, ['-c', pyScript, resolvedTemplateLogo, logoIfsPath, favDest, bannerDest, ogDefaultDest], {
      input: Buffer.from(defaultOgSvg, 'utf-8'),
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 25000
    });
    if (!res.error && res.status === 0) {
      if (fs.existsSync(oldBannerSvg)) {
        try { fs.unlinkSync(oldBannerSvg); } catch (e) {}
      }
      console.log(`[OK] Assets sincronizados via ${pyBin}/PyMuPDF (DESIGN.md):`);
      console.log(`     • ${favDest} (192×192)`);
      if (fs.existsSync(logoIfsPath)) console.log(`     • ${bannerDest} (1200×260)`);
      console.log(`     • ${ogDefaultDest} (1200×630)`);
      return;
    }
  }
  console.error('[ERRO] Python com PyMuPDF (fitz) não encontrado para regenerar os assets.');
  process.exit(1);
}

/**
 * Decodifica notação de acentos do LaTeX (\^e, \'a, \~a, \c{c}) para caracteres UTF-8 reais.
 */
function decodeLatexAccents(str) {
  if (!str) return '';
  return str
    .replace(/\\c\{c\}/gi, (m) => m[3] === 'C' ? 'Ç' : 'ç')
    .replace(/\\\^[eE]/g, (m) => m[2] === 'E' ? 'Ê' : 'ê')
    .replace(/\\\^\{([eE])\}/g, (m, p1) => p1 === 'E' ? 'Ê' : 'ê')
    .replace(/\\\^[aA]/g, (m) => m[2] === 'A' ? 'Â' : 'â')
    .replace(/\\\^\{([aA])\}/g, (m, p1) => p1 === 'A' ? 'Â' : 'â')
    .replace(/\\\^[oO]/g, (m) => m[2] === 'O' ? 'Ô' : 'ô')
    .replace(/\\\^\{([oO])\}/g, (m, p1) => p1 === 'O' ? 'Ô' : 'ô')
    .replace(/\\'([aAeEiIoOuU])/g, (m, p1) => {
      const map = { a:'á', e:'é', i:'í', o:'ó', u:'ú', A:'Á', E:'É', I:'Í', O:'Ó', U:'Ú' };
      return map[p1] || p1;
    })
    .replace(/\\'\{([aAeEiIoOuU])\}/g, (m, p1) => {
      const map = { a:'á', e:'é', i:'í', o:'ó', u:'ú', A:'Á', E:'É', I:'Í', O:'Ó', U:'Ú' };
      return map[p1] || p1;
    })
    .replace(/\\`([aAeEiIoOuU])/g, (m, p1) => {
      const map = { a:'à', e:'è', i:'ì', o:'ò', u:'ù', A:'À', E:'È', I:'Ì', O:'Ò', U:'Ù' };
      return map[p1] || p1;
    })
    .replace(/\\`\{([aAeEiIoOuU])\}/g, (m, p1) => {
      const map = { a:'à', e:'è', i:'ì', o:'ò', u:'ù', A:'À', E:'È', I:'Ì', O:'Ò', U:'Ù' };
      return map[p1] || p1;
    })
    .replace(/\\~([aAoOnN])/g, (m, p1) => {
      const map = { a:'ã', o:'õ', n:'ñ', A:'Ã', O:'Õ', N:'Ñ' };
      return map[p1] || p1;
    })
    .replace(/\\~\{([aAoOnN])\}/g, (m, p1) => {
      const map = { a:'ã', o:'õ', n:'ñ', A:'Ã', O:'Õ', N:'Ñ' };
      return map[p1] || p1;
    })
    .replace(/\\"([aAeEiIoOuUyY])/g, (m, p1) => {
      const map = { a:'ä', e:'ë', i:'ï', o:'ö', u:'ü', y:'ÿ', A:'Ä', E:'Ë', I:'Ï', O:'Ö', U:'Ü', Y:'Ÿ' };
      return map[p1] || p1;
    })
    .replace(/\\"\{([aAeEiIoOuUyY])\}/g, (m, p1) => {
      const map = { a:'ä', e:'ë', i:'ï', o:'ö', u:'ü', y:'ÿ', A:'Ä', E:'Ë', I:'Ï', O:'Ö', U:'Ü', Y:'Ÿ' };
      return map[p1] || p1;
    })
    .replace(/\\c\s+([cC])/g, (m, p1) => p1 === 'C' ? 'Ç' : 'ç')
    .replace(/\{\\L\}|\\L\b/g, 'Ł')
    .replace(/\{\\l\}|\\l\b/g, 'ł')
    .replace(/\\\^/g, '')
    .replace(/\\'/g, '')
    .replace(/\\"/g, '')
    .replace(/\\~/g, '')
    .replace(/\\`/g, '');
}

/**
 * Lê um grupo {...} balanceado a partir do índice da chave de abertura.
 */
function readBalancedGroup(text, openIndex) {
  if (text[openIndex] !== '{') return null;
  let depth = 1;
  let i = openIndex + 1;
  while (i < text.length && depth > 0) {
    if (text[i] === '\\') { i += 2; continue; }
    if (text[i] === '{') depth++;
    else if (text[i] === '}') depth--;
    i++;
  }
  if (depth === 0) {
    return { content: text.slice(openIndex + 1, i - 1), endIndex: i };
  }
  return null;
}

/**
 * Resolve macros condicionais \semodoprojeto{A}{B} e \semodofinal{A} conforme o modo ativo.
 */
function resolveModeMacros(str, modoTcc) {
  if (!str) return '';
  const isProjeto = modoTcc === 'projeto';
  let result = str;

  // Resolve \semodoprojeto{A}{B}
  let guard = 0;
  while (guard++ < 20) {
    const idx = result.indexOf('\\semodoprojeto');
    if (idx === -1) break;
    let p = idx + '\\semodoprojeto'.length;
    while (p < result.length && /\s/.test(result[p])) p++;
    const g1 = readBalancedGroup(result, p);
    if (!g1) break;
    p = g1.endIndex;
    while (p < result.length && /\s/.test(result[p])) p++;
    const g2 = readBalancedGroup(result, p);
    if (!g2) break;
    result = result.slice(0, idx) + (isProjeto ? g1.content : g2.content) + result.slice(g2.endIndex);
  }

  // Resolve \semodofinal{A}
  guard = 0;
  while (guard++ < 20) {
    const idx = result.indexOf('\\semodofinal');
    if (idx === -1) break;
    let p = idx + '\\semodofinal'.length;
    while (p < result.length && /\s/.test(result[p])) p++;
    const g1 = readBalancedGroup(result, p);
    if (!g1) break;
    result = result.slice(0, idx) + (isProjeto ? '' : g1.content) + result.slice(g1.endIndex);
  }

  return result;
}

/**
 * Remove comentários de linha LaTeX (preservando \% escapado).
 */
function stripLatexComments(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map(line => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '%' && (i === 0 || line[i - 1] !== '\\')) {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
}

/**
 * Remove formatações de LaTeX, comentários e quebras de linha para texto puro legível.
 */
function cleanLatex(raw, modoTcc = 'final') {
  if (!raw) return '';
  const resolved = resolveModeMacros(stripLatexComments(raw), modoTcc);
  return decodeLatexAccents(resolved)
    .replace(/\\par\b/g, ' – ')
    .replace(/\\url\{([^}]*)\}/g, (_, u) => u.replace(/\\([_&%#])/g, '$1').trim())
    .replace(/\\hspace\*?\{0(?:pt|cm|mm|em|ex)?\}/g, '')
    .replace(/\\(?:textit|textbf|emph|textsc|texttt|underline)\{([^}]*)\}/g, '$1')
    .replace(/\\(?:noindent|vspace|hspace|onelineskip|centering)\*?(?:\{[^}]*\})?/g, ' ')
    .replace(/\\textordmasculine\b/g, 'º')
    .replace(/\\textordfeminine\b/g, 'ª')
    .replace(/\\cite[a-zA-Z]*\*?(?:\[[^\]]*\])?\{[^}]*\}/g, '')
    .replace(/\\autoref\{([^}]+)\}/g, '$1')
    .replace(/\\ref\{([^}]+)\}/g, '$1')
    .replace(/``|''/g, '"')
    .replace(/~/g, ' ')
    .replace(/\\\\/g, ' ')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/\\([&%$#_{}])/g, '$1')
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\\/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrai comandos LaTeX ativos (não comentados) que utilizam chaves balanceadas.
 */
function extractBracedCommand(textWithoutComments, commandName) {
  const regex = new RegExp('\\\\' + commandName + '\\s*\\{');
  const match = regex.exec(textWithoutComments);
  if (!match) return null;
  const openBrace = match.index + match[0].length - 1;
  const grp = readBalancedGroup(textWithoutComments, openBrace);
  return grp ? grp.content : null;
}

/**
 * Extrai todas as chamadas ativas de \linkartefato[tipo]{rotulo}{url}.
 */
function extractArtefatos(textWithoutComments) {
  const artefatos = [];
  const re = /\\linkartefato\s*(?:\[([^\]]*)\])?\s*\{/g;
  let m;
  while ((m = re.exec(textWithoutComments)) !== null) {
    const tipo = (m[1] || 'outro').trim().toLowerCase();
    const open1 = m.index + m[0].length - 1;
    const g1 = readBalancedGroup(textWithoutComments, open1);
    if (!g1) continue;
    let p = g1.endIndex;
    while (p < textWithoutComments.length && /\s/.test(textWithoutComments[p])) p++;
    const g2 = readBalancedGroup(textWithoutComments, p);
    if (!g2) continue;
    const rotulo = cleanLatex(g1.content);
    const url = g2.content.trim().replace(/\\([#%&_])/g, '$1');
    if (rotulo && /^https?:\/\//i.test(url)) {
      artefatos.push({ tipo, rotulo, url });
    }
  }
  return artefatos;
}

function normalizeOrcidUrl(raw) {
  if (!raw) return '';
  const clean = raw.trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://orcid.org/${clean}`;
}

const ICONS = {
  lattes: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  orcid: '<svg class="inline-icon icon-orcid" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#A6CE39"/><path d="M8.1 7.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2zm-.9 3.6h1.8v6.1H7.2v-6.1zm3.7 0h3.1c2.5 0 4 1.3 4 3.05s-1.5 3.05-4 3.05h-3.1v-6.1zm1.8 1.4v3.3h1.2c1.5 0 2.3-.65 2.3-1.65s-.8-1.65-2.3-1.65h-1.2z" fill="#ffffff"/></svg>',
  scholar: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 2 3 3 6 3s6-1 6-3v-5"/></svg>',
  globe: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  software: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  demo: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>',
  dataset: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
  inpi: '<svg class="inline-icon icon-inpi" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="4.5" stroke="currentColor" stroke-width="1.8"/><rect x="6" y="6.5" width="2.4" height="11" rx="0.8" fill="currentColor"/><path d="M10.5 17.5v-11h2.2l3.3 6.2V6.5h2.2v11h-2.1l-3.4-6.4v6.4h-2.2z" fill="currentColor"/><circle cx="19.2" cy="4.8" r="2.2" fill="#359830"/></svg>',
  registro: '<svg class="inline-icon icon-inpi" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="4.5" stroke="currentColor" stroke-width="1.8"/><rect x="6" y="6.5" width="2.4" height="11" rx="0.8" fill="currentColor"/><path d="M10.5 17.5v-11h2.2l3.3 6.2V6.5h2.2v11h-2.1l-3.4-6.4v6.4h-2.2z" fill="currentColor"/><circle cx="19.2" cy="4.8" r="2.2" fill="#359830"/></svg>',
  docs: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  link: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'
};

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Extrai metadados do trabalho, orientação, banca e artefatos diretamente de src/metadados.tex
 * (com fallback seguro para src/main.tex legado).
 */
function parseMainTex() {
  const mainTexPath = path.join(srcDir, 'main.tex');
  const metaTexPath = path.join(srcDir, 'metadados.tex');

  if (!fs.existsSync(mainTexPath) && !fs.existsSync(metaTexPath)) {
    return {
      modotcc: 'final',
      titulo: 'Trabalho de Conclusão de Curso',
      autor: 'Autor do Trabalho',
      autorLattes: '',
      autorOrcid: '',
      autorSite: '',
      orientador: 'Orientador',
      rotuloOrientador: 'Orientador',
      coorientador: null,
      rotuloCoorientador: 'Coorientador',
      instituicaoSigla: 'IFS',
      instituicaoCompleta: 'Instituto Federal de Sergipe',
      instituicaoNome: 'Instituto Federal de Sergipe',
      campusNome: 'Campus Lagarto',
      campusBadge: 'LAGARTO',
      cursoNome: 'Bacharelado em Sistemas de Informação',
      local: 'Lagarto – SE',
      data: new Date().getFullYear().toString(),
      tipotrabalho: 'Trabalho de Conclusão de Curso',
      preambulo: '',
      defesaStatus: '',
      dataDefesa: '',
      horarioDefesa: '',
      modalidadeDefesa: '',
      localDefesa: '',
      linkDefesa: '',
      notaDefesa: '',
      dataAprovacao: '',
      banca: [],
      artefatos: []
    };
  }

  let rawCombined = '';
  if (fs.existsSync(metaTexPath)) rawCombined += fs.readFileSync(metaTexPath, 'utf-8') + '\n';
  if (fs.existsSync(mainTexPath)) rawCombined += fs.readFileSync(mainTexPath, 'utf-8');

  // Remove comentários ANTES de procurar macros para nunca capturar linhas comentadas
  const content = stripLatexComments(rawCombined);

  const rawModo = (extractBracedCommand(content, 'modotcc') || 'final').trim().toLowerCase();
  const modotcc = rawModo === 'projeto' ? 'projeto' : 'final';

  const rawInstituicao = extractBracedCommand(content, 'instituicao') || '';
  const linhasInst = rawInstituicao
    .split(/\\par\b|\\\\/)
    .map(l => cleanLatex(l, modotcc))
    .filter(l => l.length > 0);

  const instituicaoNome = linhasInst[0] || 'Instituto Federal de Educação, Ciência e Tecnologia de Sergipe';
  const campusNome = linhasInst[1] || 'Campus Lagarto';
  const cursoNome = linhasInst[2] || 'Bacharelado em Sistemas de Informação';
  const instituicaoSigla = cleanLatex(extractBracedCommand(content, 'instituicaosigla'), modotcc) || 'IFS';
  const campusBadge = campusNome.replace(/^campus\s+/i, '').trim().toUpperCase() || campusNome.toUpperCase();

  const titulo = cleanLatex(extractBracedCommand(content, 'titulo'), modotcc) || 'Trabalho de Conclusão de Curso';
  const autor = cleanLatex(extractBracedCommand(content, 'autor'), modotcc) || 'Autor não informado';
  const autorLattesRaw = (extractBracedCommand(content, 'autorlattes') || '').trim();
  const autorOrcidRaw = (extractBracedCommand(content, 'autororcid') || '').trim();
  const autorSiteRaw = (extractBracedCommand(content, 'autorsite') || '').trim();
  const autorLattes = /^https?:\/\//i.test(autorLattesRaw) ? autorLattesRaw : '';
  const autorOrcid = normalizeOrcidUrl(autorOrcidRaw);
  const autorSite = /^https?:\/\//i.test(autorSiteRaw) ? autorSiteRaw : '';
  const orientador = cleanLatex(extractBracedCommand(content, 'orientador'), modotcc) || 'Orientador não informado';
  const orientadorFem = (extractBracedCommand(content, 'orientadorfeminino') || 'nao').trim().toLowerCase() === 'sim';
  const rotuloOrientador = orientadorFem ? 'Orientadora' : 'Orientador';

  const coorientadorRaw = extractBracedCommand(content, 'coorientador');
  const coorientador = coorientadorRaw ? cleanLatex(coorientadorRaw, modotcc) : null;
  const coorientadorFem = (extractBracedCommand(content, 'coorientadorfeminino') || 'nao').trim().toLowerCase() === 'sim';
  const rotuloCoorientador = coorientadorFem ? 'Coorientadora' : 'Coorientador';

  const local = cleanLatex(extractBracedCommand(content, 'local'), modotcc) || 'Lagarto – SE';
  const data = cleanLatex(extractBracedCommand(content, 'data'), modotcc) || new Date().getFullYear().toString();
  const tipotrabalho = cleanLatex(extractBracedCommand(content, 'tipotrabalho'), modotcc) || 'Trabalho de Conclusão de Curso';
  const preambulo = cleanLatex(extractBracedCommand(content, 'preambulo'), modotcc);
  const defesaStatus = cleanLatex(extractBracedCommand(content, 'defesastatus'), modotcc);
  const dataDefesa = cleanLatex(extractBracedCommand(content, 'datadefesa'), modotcc);
  const horarioDefesa = cleanLatex(extractBracedCommand(content, 'horariodefesa'), modotcc);
  const modalidadeDefesa = cleanLatex(extractBracedCommand(content, 'modalidadedefesa'), modotcc);
  const localDefesa = cleanLatex(extractBracedCommand(content, 'localdefesa'), modotcc);
  const linkDefesaRaw = (extractBracedCommand(content, 'linkdefesa') || '').trim();
  const linkDefesa = sanitizeHttpUrl(linkDefesaRaw);
  const notaDefesa = cleanLatex(extractBracedCommand(content, 'notadefesa'), modotcc);

  const rawDataAprov = extractBracedCommand(content, 'dataaprovacao') || '';
  const dataAprovacao = /\\underline|\\hspace/.test(rawDataAprov) ? '' : cleanLatex(rawDataAprov, modotcc);

  // Monta a Banca Examinadora exclusivamente a partir de src/metadados.tex
  const roleDefs = [
    { prefix: 'orientador', papel: 'orientador', labelM: 'Orientador', labelF: 'Orientadora', defaultInst: instituicaoNome },
    { prefix: 'coorientador', papel: 'coorientador', labelM: 'Coorientador', labelF: 'Coorientadora', defaultInst: instituicaoNome },
    { prefix: 'bancaum', papel: 'banca1', labelM: 'Avaliador', labelF: 'Avaliadora', defaultInst: '' },
    { prefix: 'bancadois', papel: 'banca2', labelM: 'Avaliador', labelF: 'Avaliadora', defaultInst: '' },
    { prefix: 'bancatres', papel: 'banca3', labelM: 'Avaliador', labelF: 'Avaliadora', defaultInst: '' }
  ];

  const banca = [];
  for (const def of roleDefs) {
    const rawNome = extractBracedCommand(content, def.prefix);
    const nome = rawNome ? cleanLatex(rawNome, modotcc) : '';
    if (!nome) continue;
    const isFem = (extractBracedCommand(content, `${def.prefix}feminino`) || 'nao').trim().toLowerCase() === 'sim';
    const inst = cleanLatex(extractBracedCommand(content, `${def.prefix}instituicao`), modotcc) || def.defaultInst;
    const lattesRaw = (extractBracedCommand(content, `${def.prefix}lattes`) || '').trim();
    const orcidRaw = (extractBracedCommand(content, `${def.prefix}orcid`) || '').trim();
    const scholarRaw = (extractBracedCommand(content, `${def.prefix}scholar`) || '').trim();
    const area = cleanLatex(extractBracedCommand(content, `${def.prefix}area`), modotcc);

    banca.push({
      papel: def.papel,
      rotuloPapel: isFem ? def.labelF : def.labelM,
      nome,
      instituicao: inst,
      lattes: /^https?:\/\//i.test(lattesRaw) ? lattesRaw : '',
      orcid: normalizeOrcidUrl(orcidRaw),
      scholar: /^https?:\/\//i.test(scholarRaw) ? scholarRaw : '',
      area
    });
  }

  const artefatos = extractArtefatos(content);

  return {
    modotcc,
    titulo,
    autor,
    autorLattes,
    autorOrcid,
    autorSite,
    orientador,
    rotuloOrientador,
    coorientador,
    rotuloCoorientador,
    instituicaoSigla,
    instituicaoCompleta: `${instituicaoNome} – ${campusNome} – ${cursoNome}`,
    instituicaoNome,
    campusNome,
    campusBadge,
    cursoNome,
    local,
    data,
    tipotrabalho,
    preambulo,
    defesaStatus,
    dataDefesa,
    horarioDefesa,
    modalidadeDefesa,
    localDefesa,
    linkDefesa,
    notaDefesa,
    dataAprovacao,
    banca,
    artefatos
  };
}

/**
 * Extrai Resumo (pt-BR), Palavras-chave, Abstract (EN) e Keywords de src/pre-textuais/resumo.tex
 * (com fallback retrocompatível para src/pre-textuais.tex).
 */
function parsePreTextuais(modotcc) {
  const resumoPath = path.join(srcDir, 'pre-textuais', 'resumo.tex');
  const legacyPath = path.join(srcDir, 'pre-textuais.tex');
  const prePath = fs.existsSync(resumoPath) ? resumoPath : legacyPath;
  const empty = { resumo: '', palavrasChave: [], abstract: '', keywords: [] };
  if (!fs.existsSync(prePath)) return empty;

  const content = stripLatexComments(fs.readFileSync(prePath, 'utf-8'));

  // Resumo em português: \begin{resumo} ... \end{resumo} (sem [Abstract])
  let resumo = '';
  let palavrasChave = [];
  const resPtMatch = content.match(/\\begin\{resumo\}(?!\s*\[)([\s\S]*?)\\end\{resumo\}/);
  if (resPtMatch) {
    const body = resPtMatch[1];
    const kwMatch = body.match(/\\textbf\{Palavras-chave\}\s*:\s*([\s\S]*?)$/i);
    if (kwMatch) {
      const kwClean = cleanLatex(kwMatch[1], modotcc);
      palavrasChave = kwClean.split(/\.\s+|;\s*|\.\s*$/).map(s => s.trim().replace(/\.$/, '')).filter(Boolean);
      resumo = cleanLatex(body.slice(0, kwMatch.index), modotcc);
    } else {
      resumo = cleanLatex(body, modotcc);
    }
  }

  // Abstract em inglês: \begin{resumo}[Abstract] ... \end{resumo}
  let abstract = '';
  let keywords = [];
  const resEnMatch = content.match(/\\begin\{resumo\}\s*\[Abstract\]([\s\S]*?)\\end\{resumo\}/i);
  if (resEnMatch) {
    let body = resEnMatch[1].replace(/\\begin\{otherlanguage\*?\}\{[^}]*\}/g, '').replace(/\\end\{otherlanguage\*?\}/g, '');
    const kwMatch = body.match(/\\textbf\{Keywords\}\s*:\s*([\s\S]*?)$/i);
    if (kwMatch) {
      const kwClean = cleanLatex(kwMatch[1], modotcc);
      keywords = kwClean.split(/\.\s+|;\s*|\.\s*$/).map(s => s.trim().replace(/\.$/, '')).filter(Boolean);
      abstract = cleanLatex(body.slice(0, kwMatch.index), modotcc);
    } else {
      abstract = cleanLatex(body, modotcc);
    }
  }

  return { resumo, palavrasChave, abstract, keywords };
}

/**
 * Extrai configurações de src/config.tex.
 */
function parseConfigTex() {
  const configPath = path.join(srcDir, 'config.tex');
  if (!fs.existsSync(configPath)) {
    return {
      norma: 'ABNT NBR 14724 / NBR 6023 / NBR 10520:2023',
      fonte: 'Palatino',
      espacamento: '1.5',
      citacao: 'biblatex-abnt'
    };
  }

  const content = fs.readFileSync(configPath, 'utf-8');
  return {
    norma: 'ABNT NBR 14724 / NBR 6023 / NBR 10520:2023',
    fonte: content.includes('mathpazo') ? 'Palatino (mathpazo)' : 'Padrão LaTeX',
    espacamento: content.includes('OnehalfSpacing') ? '1.5' : '1.0',
    citacao: content.includes('style=abnt') ? 'BibLaTeX-ABNT' : 'Padrão'
  };
}

/**
 * Coleta arquivos-fonte LaTeX ativos em src/ para verificação de frescor do build.
 */
function collectLatexSourceFiles() {
  const files = [];
  const fixed = ['main.tex', 'metadados.tex', 'config.tex', 'referencias.bib', 'pre-textuais.tex'];
  for (const f of fixed) {
    const full = path.join(srcDir, f);
    if (fs.existsSync(full)) files.push(full);
  }
  const subdirs = ['capitulos', 'pre-textuais', 'projeto', 'apendices', 'anexos'];
  for (const dir of subdirs) {
    const fullDir = path.join(srcDir, dir);
    if (!fs.existsSync(fullDir)) continue;
    try {
      for (const entry of fs.readdirSync(fullDir)) {
        if (/\.tex$/i.test(entry)) files.push(path.join(fullDir, entry));
      }
    } catch (e) {}
  }
  return files;
}

/**
 * Garante que main.pdf, main.toc e main.bbl existam e estejam atualizados.
 * Se algum estiver ausente (ex.: após `make clean`/`make all`) ou desatualizado,
 * dispara auto-build via latexmk (exceto quando --no-build for informado).
 */
function ensurePortalLatexArtifacts({ noBuild = false } = {}) {
  const mainTexPath = path.join(srcDir, 'main.tex');
  if (!fs.existsSync(mainTexPath)) return { autoBuilt: false, ok: false, reason: 'src/main.tex ausente' };

  const pdfCandidates = [path.join(buildDir, 'main.pdf'), path.join(srcDir, 'main.pdf')];
  const tocCandidates = [path.join(buildDir, 'main.toc'), path.join(srcDir, 'main.toc')];
  const bblCandidates = [path.join(buildDir, 'main.bbl'), path.join(srcDir, 'main.bbl')];

  const foundPdf = pdfCandidates.find(p => fs.existsSync(p) && fs.statSync(p).size > 0);
  const foundToc = tocCandidates.find(p => fs.existsSync(p) && fs.statSync(p).size > 0);
  const foundBbl = bblCandidates.find(p => fs.existsSync(p) && fs.statSync(p).size > 0);

  const bibPath = path.join(srcDir, 'referencias.bib');
  let bibHasEntries = false;
  if (fs.existsSync(bibPath)) {
    try { bibHasEntries = /@\w+\s*\{/.test(fs.readFileSync(bibPath, 'utf-8')); } catch (e) {}
  }

  let reason = null;
  if (!foundPdf) reason = 'main.pdf ausente';
  else if (!foundToc) reason = 'main.toc ausente (ex.: limpo por make clean/all)';
  else if (bibHasEntries && !foundBbl) reason = 'main.bbl ausente (ex.: limpo por make clean/all)';
  else {
    const tocMtime = fs.statSync(foundToc).mtimeMs;
    const sources = collectLatexSourceFiles();
    for (const s of sources) {
      try {
        if (fs.statSync(s).mtimeMs > tocMtime + 1500) {
          reason = `fonte atualizada após último build (${path.relative(rootDir, s).replace(/\\/g, '/')})`;
          break;
        }
      } catch (e) {}
    }
  }

  if (!reason) return { autoBuilt: false, ok: true, reason: null };
  if (noBuild) {
    console.log(`[AVISO] Artefatos LaTeX pendentes (${reason}), mas --no-build está ativo; usando fallbacks seguros.`);
    return { autoBuilt: false, ok: false, reason };
  }

  console.log(`⚙️  Auto-build acionado para o portal: ${reason}`);
  console.log('   Executando latexmk -pdf -silent -interaction=nonstopmode -outdir=build -cd src/main.tex...');
  const res = spawnSync(
    'latexmk',
    ['-pdf', '-silent', '-interaction=nonstopmode', '-outdir=build', '-cd', path.join('src', 'main.tex')],
    {
      cwd: rootDir,
      env: { ...process.env, max_print_line: '10000' },
      stdio: 'pipe',
      encoding: 'utf-8',
      timeout: 180000
    }
  );

  if (!res.error && res.status === 0) {
    console.log('[OK] Auto-build LaTeX concluído (main.pdf, main.toc e main.bbl atualizados).');
    return { autoBuilt: true, ok: true, reason };
  }

  console.warn(`[AVISO] Auto-build via latexmk falhou (${res.error ? res.error.message : `exit ${res.status}`}); aplicando fallback direto dos .tex.`);
  return { autoBuilt: true, ok: false, reason };
}

/**
 * Fallback resiliente: extrai capítulos e seções diretamente dos arquivos .tex ativos
 * seguindo a ordem de \input{...} em src/main.tex (sem número de página fictício).
 */
function parseTocFallbackFromTex() {
  const mainTexPath = path.join(srcDir, 'main.tex');
  if (!fs.existsSync(mainTexPath)) return [];
  const mainClean = stripLatexComments(fs.readFileSync(mainTexPath, 'utf-8'));
  const docIdx = mainClean.indexOf('\\begin{document}');
  const body = docIdx >= 0 ? mainClean.slice(docIdx) : mainClean;

  const items = [];
  let inApendices = false;
  let inAnexos = false;
  let chapNum = 0;
  let secNum = 0;
  let subsecNum = 0;
  let appNum = 0;

  const scanFile = (filePath) => {
    if (!fs.existsSync(filePath)) return;
    const raw = stripLatexComments(fs.readFileSync(filePath, 'utf-8'));
    const re = /\\(chapter|section|subsection)\*?\s*(?:\[([^\]]*)\])?\s*\{/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const cmd = m[1];
      const isStarred = raw.slice(m.index, m.index + cmd.length + 2).includes('*');
      const grp = readBalancedGroup(raw, m.index + m[0].length - 1);
      if (!grp) continue;
      const title = cleanLatex(m[2] || grp.content);
      if (!title || /^\\/.test(title)) continue;
      if (isStarred) {
        if (cmd === 'chapter') {
          items.push({ type: 'chapter', number: null, title, page: null });
        }
        continue;
      }
      if (cmd === 'chapter') {
        if (inApendices || inAnexos) {
          appNum++;
          const letter = String.fromCharCode(64 + ((appNum - 1) % 26) + 1);
          const prefix = inAnexos ? 'Anexo' : 'Apêndice';
          items.push({ type: 'appendix', number: `${prefix} ${letter}`, title, page: null });
        } else {
          chapNum++;
          secNum = 0;
          subsecNum = 0;
          items.push({ type: 'chapter', number: String(chapNum), title, page: null });
        }
      } else if (cmd === 'section' && chapNum > 0 && !inApendices && !inAnexos) {
        secNum++;
        subsecNum = 0;
        items.push({ type: 'section', number: `${chapNum}.${secNum}`, title, page: null });
      } else if (cmd === 'subsection' && chapNum > 0 && secNum > 0 && !inApendices && !inAnexos) {
        subsecNum++;
        items.push({ type: 'subsection', number: `${chapNum}.${secNum}.${subsecNum}`, title, page: null });
      }
    }
  };

  const tokenRe = /\\(input|include)\s*\{([^}]+)\}|\\(apendices|anexos)\b|\\printbibliography\b/g;
  let tm;
  while ((tm = tokenRe.exec(body)) !== null) {
    if (tm[3] === 'apendices') {
      inApendices = true;
      inAnexos = false;
      appNum = 0;
      items.push({ type: 'part', number: null, title: 'APÊNDICES', page: null });
      continue;
    }
    if (tm[3] === 'anexos') {
      inAnexos = true;
      inApendices = false;
      appNum = 0;
      items.push({ type: 'part', number: null, title: 'ANEXOS', page: null });
      continue;
    }
    if (tm[0].startsWith('\\printbibliography')) {
      items.push({ type: 'chapter', number: null, title: 'Referências', page: null });
      continue;
    }
    if (tm[2]) {
      const rel = tm[2].trim();
      if (/^pre-textuais|^projeto\/cronograma/i.test(rel)) continue;
      const candidate = rel.endsWith('.tex') ? path.join(srcDir, rel) : path.join(srcDir, `${rel}.tex`);
      scanFile(candidate);
    }
  }

  return items;
}

/**
 * Extrai o sumário hierárquico com capítulos, seções, apêndices e anexos de main.toc
 * (com fallback automático a partir dos .tex quando main.toc não estiver disponível).
 */
function parseToc() {
  let tocPath = path.join(buildDir, 'main.toc');
  if (!fs.existsSync(tocPath)) tocPath = path.join(srcDir, 'main.toc');
  if (!fs.existsSync(tocPath)) return parseTocFallbackFromTex();

  const content = fs.readFileSync(tocPath, 'utf-8');
  const lines = content.split(/\r?\n/);
  const items = [];
  let currentContext = 'corpo';

  for (const line of lines) {
    const partMatch = line.match(/\\contentsline\s*\{part\}\{([^}]+)\}\{(\d+)\}/);
    if (partMatch) {
      const rawTitle = cleanLatex(partMatch[1]);
      if (rawTitle.toLowerCase().includes('apêndice') || rawTitle.toLowerCase().includes('apendice')) {
        currentContext = 'apendices';
      } else if (rawTitle.toLowerCase().includes('anexo')) {
        currentContext = 'anexos';
      }
      items.push({ type: 'part', number: null, title: rawTitle, page: parseInt(partMatch[2], 10) });
      continue;
    }

    const appMatch = line.match(/\\contentsline\s*\{appendix\}\{\\chapternumberline\s*\{([^}]+)\}\s*([^}]+)\}\{(\d+)\}/);
    if (appMatch) {
      const prefix = currentContext === 'anexos' ? 'Anexo' : 'Apêndice';
      items.push({ type: 'appendix', number: `${prefix} ${appMatch[1].trim()}`, title: cleanLatex(appMatch[2]), page: parseInt(appMatch[3], 10) });
      continue;
    }

    const chapNum = line.match(/\\contentsline\s*\{chapter\}\{\\chapternumberline\s*\{([^}]+)\}\s*([^}]+)\}\{(\d+)\}/);
    if (chapNum) {
      items.push({ type: 'chapter', number: chapNum[1].trim(), title: cleanLatex(chapNum[2]), page: parseInt(chapNum[3], 10) });
      continue;
    }

    const chapUnnum = line.match(/\\contentsline\s*\{chapter\}\{([^}]+)\}\{(\d+)\}/);
    if (chapUnnum) {
      const title = cleanLatex(chapUnnum[1]);
      if (title && !title.startsWith('\\')) {
        items.push({ type: 'chapter', number: null, title, page: parseInt(chapUnnum[2], 10) });
      }
      continue;
    }

    const secMatch = line.match(/\\contentsline\s*\{section\}\{\\numberline\s*\{([^}]+)\}\s*([^}]+)\}\{(\d+)\}/);
    if (secMatch) {
      items.push({ type: 'section', number: secMatch[1].trim(), title: cleanLatex(secMatch[2]), page: parseInt(secMatch[3], 10) });
      continue;
    }

    const subsecMatch = line.match(/\\contentsline\s*\{subsection\}\{\\numberline\s*\{([^}]+)\}\s*([^}]+)\}\{(\d+)\}/);
    if (subsecMatch) {
      items.push({ type: 'subsection', number: subsecMatch[1].trim(), title: cleanLatex(subsecMatch[2]), page: parseInt(subsecMatch[3], 10) });
    }
  }

  return items.length > 0 ? items : parseTocFallbackFromTex();
}

function countPdfPages(pdfPath) {
  // 1. pdfinfo (Poppler — rápido e nativo no CI Linux e ambientes com Poppler)
  try {
    const info = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf-8', timeout: 5000 });
    if (info.status === 0 && info.stdout) {
      const m = info.stdout.match(/^Pages:\s*(\d+)/m);
      if (m) return parseInt(m[1], 10);
    }
  } catch (e) {}

  // 2. Python + PyMuPDF (fitz) — lê PDFs com ObjStm/FlateDecode comprimidos
  const pyCode = 'import sys, fitz; d = fitz.open(sys.argv[1]); print(len(d))';
  for (const pyBin of ['python', 'python3']) {
    try {
      const res = spawnSync(pyBin, ['-c', pyCode, pdfPath], { encoding: 'utf-8', timeout: 8000 });
      if (res.status === 0 && res.stdout) {
        const n = parseInt(res.stdout.trim(), 10);
        if (n > 0) return n;
      }
    } catch (e) {}
  }

  // 3. Fallback textual para PDFs sem object streams comprimidos
  try {
    const buf = fs.readFileSync(pdfPath);
    const latinText = buf.toString('latin1');
    const pageMarkers = latinText.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
    if (pageMarkers && pageMarkers.length > 0) return pageMarkers.length;
  } catch (e) {}

  return null;
}

function readPdfMetrics(pdfPath) {
  const stat = fs.statSync(pdfPath);
  const sizeBytes = stat.size;
  const pages = countPdfPages(pdfPath);
  const sizeFormatted = sizeBytes >= 1048576
    ? `${(sizeBytes / 1048576).toFixed(1)} MB`
    : `${Math.round(sizeBytes / 1024)} KB`;
  return { sizeBytes, pages, sizeFormatted };
}

/**
 * Extrai páginas e tamanho do PDF principal compilado.
 */
function parsePdfStats() {
  const candidatePdfPaths = [
    path.join(buildDir, 'main.pdf'),
    path.join(srcDir, 'main.pdf'),
    path.join(outputDir, 'main.pdf')
  ];

  let resolvedPdfPath = null;
  for (const p of candidatePdfPaths) {
    if (fs.existsSync(p)) { resolvedPdfPath = p; break; }
  }

  let sizeBytes = 0;
  let pages = null;
  let sizeFormatted = '0 KB';

  if (resolvedPdfPath) {
    const m = readPdfMetrics(resolvedPdfPath);
    sizeBytes = m.sizeBytes;
    pages = m.pages;
    sizeFormatted = m.sizeFormatted;
  }

  const candidateLogPaths = [path.join(buildDir, 'main.log'), path.join(srcDir, 'main.log')];
  for (const logPath of candidateLogPaths) {
    if (fs.existsSync(logPath)) {
      try {
        const logContent = fs.readFileSync(logPath, 'utf-8');
        const match = logContent.match(/Output written on [\s\S]*?\([\s\r\n]*([0-9]+)\s+pages?,\s*([0-9]+)\s+bytes\)/i);
        if (match) {
          if (!pages) pages = parseInt(match[1], 10);
          if (!sizeBytes) {
            sizeBytes = parseInt(match[2], 10);
            sizeFormatted = sizeBytes >= 1048576 ? `${(sizeBytes / 1048576).toFixed(1)} MB` : `${Math.round(sizeBytes / 1024)} KB`;
          }
          break;
        }
      } catch (e) {}
    }
  }

  return { pdfPath: resolvedPdfPath, pages: pages || 1, sizeBytes, sizeFormatted };
}

/**
 * Detecta e contabiliza os slides Beamer da defesa (quando compilados).
 */
function parseSlidesStats() {
  const candidates = [
    path.join(slidesDir, 'build', 'apresentacao.pdf'),
    path.join(slidesDir, 'apresentacao.pdf')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const m = readPdfMetrics(p);
      let pages = m.pages;
      if (!pages) {
        const logCandidates = [
          path.join(slidesDir, 'build', 'apresentacao.log'),
          path.join(slidesDir, 'apresentacao.log')
        ];
        for (const logPath of logCandidates) {
          if (!fs.existsSync(logPath)) continue;
          try {
            const logContent = fs.readFileSync(logPath, 'utf-8');
            const match = logContent.match(/Output written on [\s\S]*?\([\s\r\n]*([0-9]+)\s+pages?,\s*([0-9]+)\s+bytes\)/i);
            if (match) { pages = parseInt(match[1], 10); break; }
          } catch (e) {}
        }
      }
      return { hasSlides: true, slidesPath: p, pages: pages || 1, sizeBytes: m.sizeBytes, sizeFormatted: m.sizeFormatted };
    }
  }
  return { hasSlides: false, slidesPath: null, pages: 0, sizeBytes: 0, sizeFormatted: '' };
}

const REF_TYPE_META = {
  article: { cat: 'artigo', label: 'Artigo', filterLabel: 'Artigos', schemaType: 'ScholarlyArticle' },
  inproceedings: { cat: 'evento', label: 'Artigo em Evento', filterLabel: 'Eventos', schemaType: 'ScholarlyArticle' },
  conference: { cat: 'evento', label: 'Artigo em Evento', filterLabel: 'Eventos', schemaType: 'ScholarlyArticle' },
  book: { cat: 'livro', label: 'Livro', filterLabel: 'Livros / Capítulos', schemaType: 'Book' },
  inbook: { cat: 'livro', label: 'Capítulo', filterLabel: 'Livros / Capítulos', schemaType: 'Chapter' },
  incollection: { cat: 'livro', label: 'Capítulo', filterLabel: 'Livros / Capítulos', schemaType: 'Chapter' },
  legislation: { cat: 'norma', label: 'Legislação / Norma', filterLabel: 'Normas', schemaType: 'Legislation' },
  manual: { cat: 'manual', label: 'Manual / Doc', filterLabel: 'Manuais / Docs', schemaType: 'TechArticle' },
  techreport: { cat: 'manual', label: 'Relatório Técnico', filterLabel: 'Manuais / Docs', schemaType: 'Report' },
  report: { cat: 'manual', label: 'Relatório', filterLabel: 'Manuais / Docs', schemaType: 'Report' },
  phdthesis: { cat: 'tese', label: 'Dissertação / Tese', filterLabel: 'Teses / TCCs', schemaType: 'Thesis' },
  mastersthesis: { cat: 'tese', label: 'Dissertação / Tese', filterLabel: 'Teses / TCCs', schemaType: 'Thesis' },
  thesis: { cat: 'tese', label: 'Tese / TCC', filterLabel: 'Teses / TCCs', schemaType: 'Thesis' },
  monography: { cat: 'tese', label: 'Monografia / TCC', filterLabel: 'Teses / TCCs', schemaType: 'Thesis' },
  online: { cat: 'online', label: 'Recurso Online', filterLabel: 'Online', schemaType: 'WebPage' },
  misc: { cat: 'online', label: 'Recurso Online', filterLabel: 'Online', schemaType: 'CreativeWork' }
};

const BIB_MONTH_PT = {
  jan: 'jan.', '1': 'jan.', '01': 'jan.',
  feb: 'fev.', '2': 'fev.', '02': 'fev.',
  mar: 'mar.', '3': 'mar.', '03': 'mar.',
  apr: 'abr.', '4': 'abr.', '04': 'abr.',
  may: 'maio', '5': 'maio', '05': 'maio',
  jun: 'jun.', '6': 'jun.', '06': 'jun.',
  jul: 'jul.', '7': 'jul.', '07': 'jul.',
  aug: 'ago.', '8': 'ago.', '08': 'ago.',
  sep: 'set.', '9': 'set.', '09': 'set.',
  oct: 'out.', '10': 'out.',
  nov: 'nov.', '11': 'nov.',
  dec: 'dez.', '12': 'dez.'
};

function formatBibMonthPt(rawMonth) {
  const s = cleanLatex(rawMonth || '').toLowerCase();
  return BIB_MONTH_PT[s] || cleanLatex(rawMonth || '');
}

function splitBibAuthors(rawAuthor, modoTcc) {
  const s = String(rawAuthor || '').trim();
  if (!s) return [];
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length) { cur += ch + s[i + 1]; i++; continue; }
    if (ch === '{') depth++;
    else if (ch === '}' && depth > 0) depth--;
    if (depth === 0 && s.slice(i, i + 5).toLowerCase() === ' and ') {
      const cleaned = cleanLatex(cur, modoTcc);
      if (cleaned) parts.push(cleaned);
      cur = '';
      i += 4;
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) {
    const cleaned = cleanLatex(cur, modoTcc);
    if (cleaned) parts.push(cleaned);
  }
  return parts;
}

function formatBibAuthorsForDisplay(rawAuthor, modoTcc) {
  return splitBibAuthors(rawAuthor, modoTcc).join('; ');
}

function formatBibDatePtBr(rawDate) {
  const s = String(rawDate || '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return cleanLatex(s);
}

function reconstructBibtexEntry(entry) {
  const preferredOrder = [
    'author', 'shortauthor', 'editor', 'title', 'subtitle', 'journal', 'journaltitle',
    'booktitle', 'organization', 'institution', 'publisher', 'school', 'address', 'location',
    'edition', 'volume', 'number', 'pages', 'year', 'date', 'isbn', 'issn', 'doi',
    'eprint', 'archiveprefix', 'note', 'url', 'urldate', 'keywords', 'abstract'
  ];
  const keys = Object.keys(entry.fields || {});
  const ordered = [
    ...preferredOrder.filter(k => keys.includes(k)),
    ...keys.filter(k => !preferredOrder.includes(k))
  ];
  const lines = [`@${entry.type}{${entry.key},`];
  for (const k of ordered) {
    const val = String(entry.fields[k] || '').trim();
    if (!val) continue;
    lines.push(`    ${k} = {${val}},`);
  }
  if (lines.length > 1) {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/,$/, '');
  }
  lines.push('}');
  return lines.join('\n');
}

/**
 * Extrai EXCLUSIVAMENTE as referências efetivamente citadas (via main.bbl ou fallback .tex),
 * trazendo todos os metadados disponíveis no .bib (incluindo abstract/resumo, note, keywords e DOI).
 */
function extractCitedReferences(modotcc = 'final') {
  const bibPath = path.join(srcDir, 'referencias.bib');
  if (!fs.existsSync(bibPath)) return { totalBibEntries: 0, citedRefs: [] };

  const bibContent = fs.readFileSync(bibPath, 'utf-8');
  const allEntries = parseBibFile(bibContent);
  const entryMap = new Map(allEntries.map(e => [e.key.toLowerCase(), e]));

  let citedOrder = [];
  const candidateBblPaths = [path.join(buildDir, 'main.bbl'), path.join(srcDir, 'main.bbl')];
  for (const bblPath of candidateBblPaths) {
    if (!fs.existsSync(bblPath)) continue;
    try {
      const bblContent = fs.readFileSync(bblPath, 'utf-8');
      const seen = new Set();
      const re = /\\entry\{([^}]+)\}/g;
      let m;
      while ((m = re.exec(bblContent)) !== null) {
        const k = m[1].trim();
        if (k && !seen.has(k.toLowerCase())) {
          seen.add(k.toLowerCase());
          citedOrder.push(k);
        }
      }
      if (citedOrder.length > 0) break;
    } catch (e) {}
  }

  if (citedOrder.length === 0) {
    try {
      const citedMap = collectCitedKeys(rootDir);
      if (citedMap && citedMap instanceof Map) {
        citedOrder = Array.from(citedMap.keys());
      } else if (citedMap && citedMap instanceof Set) {
        citedOrder = Array.from(citedMap);
      } else if (Array.isArray(citedMap)) {
        citedOrder = citedMap;
      }
    } catch (e) {}
  }

  const citedRefs = [];
  for (const key of citedOrder) {
    const entry = entryMap.get(String(key).toLowerCase());
    if (!entry) continue;
    const f = entry.fields || {};
    const typeInfo = REF_TYPE_META[entry.type] || { cat: 'online', label: 'Referência', schemaType: 'CreativeWork' };

    const titleMain = cleanLatex(f.title || '', modotcc);
    const subtitle = cleanLatex(f.subtitle || '', modotcc);
    const title = subtitle ? `${titleMain}: ${subtitle}` : (titleMain || entry.key);
    const authorsList = splitBibAuthors(f.author || f.editor || '', modotcc);
    const authors = authorsList.join('; ');
    const authorsPreview = authorsList.length > 3
      ? `${authorsList.slice(0, 3).join('; ')} et al. (${authorsList.length} autores)`
      : authors;
    const shortAuthor = cleanLatex(f.shortauthor || '', modotcc);
    const rawYear = String(f.year || f.date || '').match(/(\d{4})/);
    const year = rawYear ? rawYear[1] : cleanLatex(f.year || f.date || '', modotcc);
    const month = f.month ? formatBibMonthPt(f.month) : '';

    const venue = cleanLatex(f.journaltitle || f.journal || f.booktitle || '', modotcc);
    const organization = cleanLatex(f.organization || f.institution || '', modotcc);
    const publisher = cleanLatex(f.publisher || '', modotcc);
    const school = cleanLatex(f.school || '', modotcc);
    const degreeType = cleanLatex(f.type || '', modotcc);
    const edition = cleanLatex(f.edition || '', modotcc);
    const volume = cleanLatex(f.volume || '', modotcc);
    const number = cleanLatex(f.number || '', modotcc);
    const articleno = cleanLatex(f.articleno || '', modotcc);
    const pages = cleanLatex(f.pages || '', modotcc).replace(/--+/g, '–');
    const address = cleanLatex(f.address || f.location || '', modotcc);
    const isbn = cleanLatex(f.isbn || '', modotcc);
    const issn = cleanLatex(f.issn || '', modotcc);

    const detailParts = [];
    if (edition) detailParts.push(`${edition} ed.`);
    if (volume) detailParts.push(`v. ${volume}`);
    if (number) detailParts.push(`n. ${number}`);
    if (articleno) detailParts.push(`art. ${articleno}`);
    if (pages) detailParts.push(`p. ${pages}`);
    if (address) detailParts.push(address);
    const details = detailParts.join(' · ');

    const doi = entry.doi || normalizeDoi(f.doi || '');
    const doiUrl = doi ? sanitizeHttpUrl(`https://doi.org/${encodeURI(doi)}`) : '';
    const arxivId = entry.arxivId || extractArxivId(entry);
    const arxivUrl = arxivId ? sanitizeHttpUrl(`https://arxiv.org/abs/${encodeURI(arxivId)}`) : '';
    const rawUrl = sanitizeHttpUrl(f.url || '');
    const url = rawUrl && rawUrl !== doiUrl ? rawUrl : '';
    const urldate = f.urldate ? formatBibDatePtBr(f.urldate) : '';

    const note = cleanLatex(f.note || '', modotcc);
    const abstract = cleanLatex(f.abstract || f.resumo || '', modotcc);
    const keywordsRaw = cleanLatex(f.keywords || '', modotcc);
    const keywords = keywordsRaw
      ? keywordsRaw.split(/[;,]\s*/).map(s => s.trim()).filter(Boolean).slice(0, 8)
      : [];

    citedRefs.push({
      key: entry.key,
      type: entry.type,
      cat: typeInfo.cat,
      label: typeInfo.label,
      filterLabel: typeInfo.filterLabel || typeInfo.label,
      schemaType: typeInfo.schemaType,
      title,
      authors,
      authorsList,
      authorsPreview,
      shortAuthor,
      year,
      month,
      venue,
      organization,
      publisher,
      school,
      degreeType,
      edition,
      volume,
      number,
      articleno,
      pages,
      address,
      isbn,
      issn,
      details,
      doi: doi || '',
      doiUrl,
      arxivId: arxivId || '',
      arxivUrl,
      url,
      urldate,
      note,
      abstract,
      keywords,
      bibtex: reconstructBibtexEntry(entry)
    });
  }

  return { totalBibEntries: allEntries.length, citedRefs };
}

/**
 * Resolve qual logo institucional usar na Topbar, Hero e slides (suporta troca de instituição).
 */
function resolveInstitutionalLogos(meta) {
  const verticalSrc = path.join(srcDir, 'logo_ifs.png');
  const hasVertical = fs.existsSync(verticalSrc);

  const customHorizSrc = path.join(srcDir, 'logo_horizontal.png');
  const defaultHorizSrc = path.join(assetsDir, 'logo-instituicao-horizontal.png');
  const isIfs = String(meta.instituicaoSigla || '').trim().toUpperCase() === 'IFS';

  let horizSrc = null;
  let horizOutName = '';
  if (fs.existsSync(customHorizSrc)) {
    horizSrc = customHorizSrc;
    horizOutName = 'logo-instituicao-horizontal.png';
  } else if (isIfs && fs.existsSync(defaultHorizSrc)) {
    horizSrc = defaultHorizSrc;
    horizOutName = 'logo-instituicao-horizontal.png';
  }

  return {
    hasVertical,
    verticalSrc: hasVertical ? verticalSrc : null,
    verticalOutName: 'logo_ifs.png',
    hasHorizontal: Boolean(horizSrc),
    horizSrc,
    horizOutName,
    heroLogoFile: horizSrc ? horizOutName : (hasVertical ? 'logo_ifs.png' : '')
  };
}

const CNAME_HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/**
 * Lê web/CNAME ou CNAME na raiz e valida estritamente o hostname na primeira linha não vazia.
 */
function resolveCnameInfo() {
  const candidates = [
    path.join(webDir, 'CNAME'),
    path.join(rootDir, 'CNAME')
  ];

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const raw = fs.readFileSync(candidate, 'utf-8');
      const firstLine = raw
        .split(/\r?\n/)
        .map(line => line.trim())
        .find(line => line.length > 0);
      if (firstLine && CNAME_HOST_RE.test(firstLine)) {
        return {
          sourcePath: candidate,
          host: firstLine.toLowerCase()
        };
      }
    } catch (e) {}
  }

  return { sourcePath: null, host: '' };
}

/**
 * Coleta metadados autênticos do Git e do GitHub Actions (Horário de Brasília).
 */
function getRepoMetadata() {
  let repo = process.env.GITHUB_REPOSITORY;
  let commitSha = process.env.GITHUB_SHA;
  let runNumber = process.env.GITHUB_RUN_NUMBER || '1';
  let branch = process.env.GITHUB_REF_NAME;

  if (!commitSha) {
    try { commitSha = execSync('git rev-parse --short HEAD', { cwd: rootDir, encoding: 'utf-8' }).trim(); }
    catch (e) { commitSha = 'local'; }
  } else {
    commitSha = commitSha.substring(0, 7);
  }

  if (!branch) {
    try { branch = execSync('git branch --show-current', { cwd: rootDir, encoding: 'utf-8' }).trim(); }
    catch (e) { branch = 'main'; }
  }

  if (!repo) {
    try {
      const remoteUrl = execSync('git remote get-url origin', { cwd: rootDir, encoding: 'utf-8' }).trim();
      const match = remoteUrl.match(/github\.com[:/]([^/]+\/[^/.]+)/);
      if (match) repo = match[1];
    } catch (e) {}
  }

  if (!repo) repo = 'JGustavoCN/template-tcc-ifs-latex';

  const now = new Date();
  const dateFormatted = now.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric'
  });
  const timeFormatted = now.toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit'
  });

  const [owner, repoShort] = repo.split('/');
  const ownerLower = (owner || 'usuario').toLowerCase();
  const defaultPagesUrl = repoShort && repoShort.toLowerCase() === `${ownerLower}.github.io`
    ? `https://${ownerLower}.github.io/`
    : `https://${ownerLower}.github.io/${repoShort || ''}/`;
  const envPagesUrl = String(process.env.PAGES_URL || '').trim();
  const cnameInfo = resolveCnameInfo();
  const resolvedBaseUrl = envPagesUrl || (cnameInfo.host ? `https://${cnameInfo.host}/` : defaultPagesUrl);
  const pagesUrl = resolvedBaseUrl.replace(/\/?$/, '/');

  return {
    repoUrl: `https://github.com/${repo}`,
    repoName: repo,
    pagesUrl,
    commitSha,
    branch,
    runNumber,
    buildDate: dateFormatted,
    buildTime: timeFormatted,
    buildTimestamp: `${dateFormatted} às ${timeFormatted} (Horário de Brasília)`
  };
}

function formatAbntAuthor(fullName) {
  const parts = String(fullName || 'Autor').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ? parts[0].toUpperCase() : 'AUTOR';
  const agnomes = new Set(['junior', 'júnior', 'filho', 'neto', 'sobrinho', 'segundo', 'terceiro']);
  const last = parts[parts.length - 1];
  if (parts.length >= 3 && agnomes.has(last.toLowerCase())) {
    return `${parts[parts.length - 2]} ${last}`.toUpperCase() + ', ' + parts.slice(0, -2).join(' ');
  }
  return last.toUpperCase() + ', ' + parts.slice(0, -1).join(' ');
}

function generateCitationData(meta, stats, repo) {
  const abntAuthor = formatAbntAuthor(meta.autor);
  const city = (meta.local || 'Lagarto').split(/\s*[-–—]\s*/)[0].trim();
  const year = meta.data || new Date().getFullYear().toString();
  const pagesPart = stats.pages > 0 ? `${stats.pages} f. ` : '';
  const tipo = meta.tipotrabalho || 'Trabalho de Conclusão de Curso';

  const abnt = `${abntAuthor}. ${meta.titulo}. ${year}. ${pagesPart}${tipo} (${meta.cursoNome}) – ${meta.instituicaoNome}, ${meta.campusNome}, ${city}, ${year}. Disponível em: ${repo.pagesUrl}.`;

  const authorParts = String(meta.autor || 'autor').trim().split(/\s+/).filter(Boolean);
  const rawLast = authorParts[authorParts.length - 1] || 'autor';
  const cleanKeySurname = rawLast.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'autor';
  const bibKey = `${cleanKeySurname}${year.replace(/[^0-9]/g, '')}`;

  const bibtexLines = [
    `@monography{${bibKey},`,
    `    author = {${meta.autor}},`,
    `    title = {${meta.titulo}},`,
    `    type = {${tipo} (${meta.cursoNome})},`,
    `    school = {${meta.instituicaoNome}, ${meta.campusNome}},`,
    `    address = {${city}},`,
    `    year = {${year}},`,
    ...(stats.pages > 0 ? [`    pages = {${stats.pages}},`] : []),
    `    url = {${repo.pagesUrl}}`,
    `}`
  ];

  return { bibKey, abnt, bibtex: bibtexLines.join('\n') };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str) {
  return escapeHtml(str);
}

/**
 * Monta meta description concisa e informativa priorizando o resumo real (Google snippet.md).
 */
function buildMetaDescription(meta, preTextuais, stats, words) {
  const tipoCurto = meta.modotcc === 'projeto' ? 'Projeto de TCC I' : (meta.tipotrabalho || 'TCC');
  const header = `${tipoCurto} de ${meta.autor} (${meta.cursoNome}, ${meta.instituicaoSigla} – ${meta.campusNome}, ${meta.data})`;
  const resumoClean = String(preTextuais.resumo || '').replace(/\s+/g, ' ').trim();

  if (resumoClean.length > 0) {
    const budget = Math.max(80, 260 - header.length);
    if (resumoClean.length <= budget) {
      return `${header}: ${resumoClean}`;
    }
    const sliced = resumoClean.slice(0, budget);
    const lastSpace = sliced.lastIndexOf(' ');
    const excerpt = (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).replace(/[,;:\s]+$/, '');
    return `${header}: ${excerpt}…`;
  }

  return `${header}. Monografia em padrão ABNT com ${stats.pages} páginas e ${words.textualWords.toLocaleString('pt-BR')} palavras.`;
}

/**
 * Quebra um título em linhas balanceadas para a capa Open Graph (1200x630).
 */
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

/**
 * Lê dimensões intrínsecas (width/height) de PNG em Node.js puro (cabeçalho IHDR)
 * para emitir atributos explícitos nas tags <img> e evitar CLS.
 */
function readPngDimensions(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(24);
    const bytesRead = fs.readSync(fd, header, 0, 24, 0);
    fs.closeSync(fd);
    if (bytesRead < 24) return null;
    if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4E && header[3] === 0x47) {
      const width = header.readUInt32BE(16);
      const height = header.readUInt32BE(20);
      if (width > 0 && height > 0) return { width, height };
    }
  } catch (e) {}
  return null;
}

/**
 * Minificação conservadora do CSS inline apenas no HTML emitido em public/index.html
 * (mantém web/template.html 100% legível e preserva calc(), media queries e strings).
 */
function minifyInlineCss(css) {
  return String(css || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*([{};,])\s*/g, '$1')
    .replace(/;\}/g, '}')
    .trim();
}

/**
 * Gera versão compacta 68x68 (2x retina para 34x34) do ícone de marca em public/brand-icon.png
 * mantendo public/favicon.png em 192x192 para Google Search / Apple Touch Icon.
 */
function generateBrandIcon(faviconSrcPath, outDir) {
  if (!faviconSrcPath || !fs.existsSync(faviconSrcPath)) return 'favicon.png';
  const destPath = path.join(outDir, 'brand-icon.png');
  const b64 = fs.readFileSync(faviconSrcPath).toString('base64');
  const wrapSvg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="68" height="68" viewBox="0 0 68 68"><image width="68" height="68" xlink:href="data:image/png;base64,${b64}"/></svg>`;

  const pyCode = [
    'import sys, fitz',
    'data = sys.stdin.buffer.read()',
    'doc = fitz.open(stream=data, filetype="svg")',
    'pix = doc[0].get_pixmap(alpha=True)',
    'pix.save(sys.argv[1])'
  ].join('\n');
  for (const pyBin of ['python', 'python3']) {
    try {
      const res = spawnSync(pyBin, ['-c', pyCode, destPath], {
        input: wrapSvg,
        encoding: 'utf-8',
        timeout: 8000
      });
      if (res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 200) {
        return 'brand-icon.png';
      }
    } catch (e) {}
  }

  try {
    const res = spawnSync('rsvg-convert', ['-w', '68', '-h', '68', '-o', destPath], {
      input: wrapSvg,
      encoding: 'utf-8',
      timeout: 8000
    });
    if (res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 200) {
      return 'brand-icon.png';
    }
  } catch (e) {}

  return 'favicon.png';
}

/**
 * Constrói SVG 1200x630 institucional personalizado (100% alinhado aos tokens do DESIGN.md).
 */
function buildDynamicOgSvg(meta, stats, slides, logoIfsPath) {
  let logoBlock = '';
  if (logoIfsPath && fs.existsSync(logoIfsPath)) {
    try {
      const b64 = fs.readFileSync(logoIfsPath).toString('base64');
      logoBlock = `
        <rect x="944" y="60" width="184" height="184" rx="12" fill="#fafbf9" stroke="#c0c9c1" stroke-width="1.5"/>
        <image x="960" y="76" width="152" height="152" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,${b64}"/>
      `;
    } catch (e) {}
  }

  const badgeText = meta.modotcc === 'projeto'
    ? 'PROJETO DE PESQUISA · TCC 1'
    : 'TRABALHO DE CONCLUSÃO DE CURSO · TCC 2';
  const badgeW = Math.round(badgeText.length * 10.6 + 46);

  const titleRaw = meta.titulo || 'Trabalho de Conclusão de Curso';
  // Zona segura à esquerda do card do logo (x=86 até x~910, folga >= 34px antes de x=944)
  let fontSize = 46;
  let maxChars = 25;
  if (titleRaw.length > 100) { fontSize = 33; maxChars = 36; }
  else if (titleRaw.length > 72) { fontSize = 38; maxChars = 32; }
  else if (titleRaw.length > 52) { fontSize = 42; maxChars = 28; }

  const titleLines = wrapTextLines(titleRaw, maxChars, 4);
  const lineHeight = Math.round(fontSize * 1.18);
  const startY = titleLines.length <= 2 ? 248 : (titleLines.length === 4 ? 210 : 222);
  const titleSvg = titleLines
    .map((line, i) => `<text x="86" y="${startY + i * lineHeight}" fill="#fafbf9" font-family="'Gelasio', Georgia, 'DejaVu Serif', serif" font-size="${fontSize}" font-weight="bold">${escapeXml(line)}</text>`)
    .join('\n  ');

  const dividerY = Math.min(426, startY + (titleLines.length - 1) * lineHeight + 34);
  const authorY = dividerY + 46;
  const advisorY = authorY + 34;

  const instLine = `${meta.instituicaoSigla} · ${meta.campusNome} · ${meta.cursoNome}`;
  const pagesLabel = `${stats.pages} ${stats.pages === 1 ? 'pág' : 'págs'}`;
  const slidesLabel = `${slides.pages} ${slides.pages === 1 ? 'slide' : 'slides'}`;
  const metricsRight = slides.hasSlides
    ? `${pagesLabel} · ${slidesLabel} · ${meta.data}`
    : `${pagesLabel} · ${meta.data}`;
  const footerLeft = `${meta.local} · ${meta.instituicaoSigla}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#161d19"/>
  <rect x="0" y="0" width="26" height="630" fill="#359830"/>
  <polygon points="840,0 1200,0 1200,360" fill="#359830" fill-opacity="0.20"/>
  <polygon points="990,0 1200,0 1200,210" fill="#79dd6b" fill-opacity="0.12"/>
  <rect x="0" y="618" width="1200" height="12" fill="#359830" fill-opacity="0.72"/>
  ${logoBlock}
  <rect x="86" y="64" width="${badgeW}" height="38" rx="19" fill="#005306" stroke="#79dd6b" stroke-width="1.5"/>
  <text x="${(86 + badgeW / 2).toFixed(1)}" y="89" text-anchor="middle" fill="#caffbb" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="14" font-weight="bold">${escapeXml(badgeText)}</text>

  <text x="86" y="148" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="21">${escapeXml(instLine)}</text>

  ${titleSvg}

  <rect x="86" y="${dividerY}" width="160" height="5" rx="2.5" fill="#79dd6b"/>

  <text x="86" y="${authorY}" fill="#fafbf9" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="24" font-weight="bold">${escapeXml(meta.autor)}</text>
  <text x="86" y="${advisorY}" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="19">${escapeXml(`${meta.rotuloOrientador}: ${meta.orientador}`)}</text>

  <line x1="86" y1="538" x2="1128" y2="538" stroke="#2f3832" stroke-width="1.5"/>
  <text x="86" y="576" fill="#c0c9c1" font-family="'PT Sans', 'DejaVu Sans', Arial, sans-serif" font-size="19">${escapeXml(footerLeft)}</text>
  <text x="1128" y="576" text-anchor="end" fill="#79dd6b" font-family="'Red Hat Mono', 'DejaVu Sans Mono', monospace" font-size="18" font-weight="bold">${escapeXml(metricsRight)}</text>
</svg>`;
}

/**
 * Gera public/og-cover.png (1200x630 exatos):
 *   1. Respeita override manual em web/og-cover.png;
 *   2. Renderiza SVG dinâmico via PyMuPDF (fitz), rsvg-convert ou ImageMagick;
 *   3. Cai em fallback limpo para assets/og-cover-default.png (ou logo_ifs.png).
 */
function generateOgCover(outDir, meta, stats, slides) {
  const destPath = path.join(outDir, 'og-cover.png');
  const customOgPath = path.join(webDir, 'og-cover.png');
  if (fs.existsSync(customOgPath)) {
    try {
      fs.copyFileSync(customOgPath, destPath);
      return { file: 'og-cover.png', source: 'custom (web/og-cover.png)' };
    } catch (e) {}
  }

  const logoIfsPath = path.join(srcDir, 'logo_ifs.png');
  const svgContent = buildDynamicOgSvg(meta, stats, slides, logoIfsPath);
  const svgBuf = Buffer.from(svgContent, 'utf-8');

  // 1. Tentativa via Python + PyMuPDF (fitz) — dimensões exatas 1200x630
  const pyCode = [
    'import sys, fitz',
    'data = sys.stdin.buffer.read()',
    'doc = fitz.open(stream=data, filetype="svg")',
    'mat = fitz.Matrix(1200 / doc[0].rect.width, 630 / doc[0].rect.height)',
    'pix = doc[0].get_pixmap(matrix=mat, alpha=False)',
    'pix.save(sys.argv[1])'
  ].join('; ');

  for (const pyBin of ['python', 'python3']) {
    try {
      const res = spawnSync(pyBin, ['-c', pyCode, destPath], {
        input: svgBuf,
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 15000
      });
      if (!res.error && res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
        return { file: 'og-cover.png', source: `dinâmico 1200×630 (${pyBin}/PyMuPDF)` };
      }
    } catch (e) {}
  }

  // 2. Tentativa via rsvg-convert
  try {
    const res = spawnSync('rsvg-convert', ['-w', '1200', '-h', '630', '-o', destPath], {
      input: svgBuf,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 15000
    });
    if (!res.error && res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
      return { file: 'og-cover.png', source: 'dinâmico 1200×630 (rsvg-convert)' };
    }
  } catch (e) {}

  // 3. Tentativa via ImageMagick
  for (const imBin of ['magick', 'convert']) {
    try {
      const res = spawnSync(imBin, ['svg:-', '-resize', '1200x630!', destPath], {
        input: svgBuf,
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 15000
      });
      if (!res.error && res.status === 0 && fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
        return { file: 'og-cover.png', source: `dinâmico 1200×630 (${imBin})` };
      }
    } catch (e) {}
  }

  // 4. Fallback estático versionado em assets/og-cover-default.png
  const defaultOgPath = path.join(assetsDir, 'og-cover-default.png');
  if (fs.existsSync(defaultOgPath)) {
    try {
      fs.copyFileSync(defaultOgPath, destPath);
      return { file: 'og-cover.png', source: 'fallback (assets/og-cover-default.png)' };
    } catch (e) {}
  }

  return { file: 'logo_ifs.png', source: 'fallback (logo_ifs.png)' };
}

/**
 * Gera metatags Google Scholar / HighWire Press e JSON-LD Thesis enriquecido (SEO + AEO + GEO).
 */
function buildAcademicSeoBlock(meta, preTextuais, repo, ogImageUrl, stats = null, words = null, slides = null, citedRefs = []) {
  const tags = [
    `<meta name="citation_title" content="${escapeHtmlAttr(meta.titulo)}">`,
    `<meta name="citation_author" content="${escapeHtmlAttr(meta.autor)}">`,
    `<meta name="citation_publication_date" content="${escapeHtmlAttr(meta.data)}">`,
    `<meta name="citation_dissertation_institution" content="${escapeHtmlAttr(`${meta.instituicaoNome} – ${meta.campusNome}`)}">`,
    `<meta name="citation_pdf_url" content="${escapeHtmlAttr(`${repo.pagesUrl}main.pdf`)}">`,
    `<meta name="citation_abstract_html_url" content="${escapeHtmlAttr(repo.pagesUrl)}">`,
    `<meta name="citation_language" content="pt-BR">`
  ];
  if (meta.orientador) {
    tags.push(`<meta name="citation_advisor" content="${escapeHtmlAttr(meta.orientador)}">`);
  }
  const seenKw = new Set();
  const combinedKeywords = [
    ...(preTextuais.palavrasChave || []),
    ...(preTextuais.keywords || [])
  ].filter(kw => {
    const norm = String(kw || '').trim().toLowerCase();
    if (!norm || seenKw.has(norm)) return false;
    seenKw.add(norm);
    return true;
  });
  if (combinedKeywords.length > 0) {
    tags.push(`<meta name="citation_keywords" content="${escapeHtmlAttr(combinedKeywords.join('; '))}">`);
  }
  for (const ref of citedRefs || []) {
    const refParts = [
      ref.authors ? `citation_author=${ref.authors}` : '',
      ref.title ? `citation_title=${ref.title}` : '',
      ref.venue ? `citation_journal_title=${ref.venue}` : '',
      ref.year ? `citation_publication_date=${ref.year}` : '',
      ref.doi ? `citation_doi=${ref.doi}` : ''
    ].filter(Boolean);
    if (refParts.length > 0) {
      tags.push(`<meta name="citation_reference" content="${escapeHtmlAttr(refParts.join('; '))}">`);
    }
  }

  const authorSameAs = [meta.autorLattes, meta.autorOrcid, meta.autorSite].map(sanitizeHttpUrl).filter(Boolean);
  const advisorMember = (meta.banca || []).find(m => m.papel === 'orientador');
  const advisorSameAs = advisorMember
    ? [advisorMember.lattes, advisorMember.orcid, advisorMember.scholar].map(sanitizeHttpUrl).filter(Boolean)
    : [];
  const otherMembers = (meta.banca || []).filter(m => m.papel !== 'orientador');

  const hasPart = [];
  if (slides && slides.hasSlides) {
    hasPart.push({
      '@type': 'PresentationDigitalDocument',
      name: `Slides da Defesa — ${meta.titulo}`,
      url: `${repo.pagesUrl}apresentacao.pdf`,
      encoding: {
        '@type': 'MediaObject',
        encodingFormat: 'application/pdf',
        contentUrl: `${repo.pagesUrl}apresentacao.pdf`
      }
    });
  }
  for (const art of meta.artefatos || []) {
    const safeUrl = sanitizeHttpUrl(art.url);
    if (!safeUrl) continue;
    if (art.tipo === 'inpi' || art.tipo === 'registro') {
      hasPart.push({
        '@type': 'SoftwareApplication',
        name: art.rotulo,
        url: safeUrl,
        applicationCategory: 'Registro de Programa de Computador (INPI)'
      });
      continue;
    }
    const typeMap = { software: 'SoftwareSourceCode', dataset: 'Dataset' };
    hasPart.push({
      '@type': typeMap[art.tipo] || 'CreativeWork',
      name: art.rotulo,
      url: safeUrl
    });
  }

  const citationItems = (citedRefs || []).map(ref => {
    const sameAs = [ref.doiUrl, ref.arxivUrl, ref.url].filter(Boolean);
    return {
      '@type': ref.schemaType || 'CreativeWork',
      name: ref.title,
      ...(ref.authors ? { author: ref.authors } : {}),
      ...(ref.year ? { datePublished: ref.year } : {}),
      ...(ref.doi ? { identifier: { '@type': 'PropertyValue', propertyID: 'DOI', value: ref.doi } } : {}),
      ...(sameAs.length > 0 ? { sameAs: sameAs.length === 1 ? sameAs[0] : sameAs } : {}),
      ...(ref.abstract ? { abstract: ref.abstract } : {})
    };
  });

  const contributors = [];
  if (meta.orientador) {
    contributors.push({
      '@type': 'Person',
      name: meta.orientador,
      jobTitle: advisorMember ? advisorMember.rotuloPapel : (meta.rotuloOrientador || 'Orientador'),
      ...(advisorSameAs.length > 0 ? { sameAs: advisorSameAs } : {})
    });
  }
  for (const m of otherMembers) {
    const sameAs = [m.lattes, m.orcid, m.scholar].map(sanitizeHttpUrl).filter(Boolean);
    contributors.push({
      '@type': 'Person',
      name: m.nome,
      jobTitle: m.rotuloPapel,
      ...(sameAs.length > 0 ? { sameAs } : {})
    });
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Thesis',
    '@id': repo.pagesUrl,
    mainEntityOfPage: repo.pagesUrl,
    name: meta.titulo,
    inLanguage: 'pt-BR',
    datePublished: meta.data,
    inSupportOf: `${meta.tipotrabalho} (${meta.cursoNome})`,
    author: {
      '@type': 'Person',
      name: meta.autor,
      ...(authorSameAs.length > 0 ? { sameAs: authorSameAs } : {})
    },
    ...(contributors.length > 0 ? { contributor: contributors } : {}),
    sourceOrganization: {
      '@type': 'CollegeOrUniversity',
      name: `${meta.instituicaoNome} – ${meta.campusNome}`,
      logo: `${repo.pagesUrl}logo_ifs.png`
    },
    ...(words && words.textualWords > 0 ? { wordCount: words.textualWords } : {}),
    ...(preTextuais.resumo ? { abstract: preTextuais.resumo } : {}),
    ...(combinedKeywords.length > 0 ? { keywords: combinedKeywords.join(', ') } : {}),
    ...(hasPart.length > 0 ? { hasPart } : {}),
    ...(citationItems.length > 0 ? { citation: citationItems } : {}),
    image: ogImageUrl,
    url: repo.pagesUrl,
    encoding: {
      '@type': 'MediaObject',
      encodingFormat: 'application/pdf',
      contentUrl: `${repo.pagesUrl}main.pdf`
    }
  };

  tags.push(`<script type="application/ld+json">${safeJsonForScript(jsonLd)}</script>`);
  return tags.join('\n  ');
}

function buildHeroBadgesHtml(meta, defenseState) {
  const ds = defenseState || resolveDefenseState(meta);
  const badges = [
    `<span class="brand-badge badge-phase">${meta.modotcc === 'projeto' ? 'Projeto de Pesquisa • TCC 1' : 'Trabalho Final • TCC 2'}</span>`
  ];
  if (ds.isAprovado) {
    badges.push(`<span class="brand-badge badge-approved">${escapeHtml(ds.badgeLabel || 'Aprovado')}</span>`);
    if (ds.notaDisplay) {
      badges.push(`<span class="brand-badge badge-grade">${escapeHtml(`Nota: ${ds.notaDisplay}`)}</span>`);
    }
  } else if (ds.isAgendada) {
    badges.push(`<span class="brand-badge badge-scheduled">${escapeHtml(ds.badgeLabel || 'Agendada')}</span>`);
  } else if (meta.defesaStatus) {
    badges.push(`<span class="brand-badge badge-status">${escapeHtml(meta.defesaStatus)}</span>`);
  }
  return badges.join('\n          ');
}

function buildDefenseBannerHtml(meta, defenseState, shareKit) {
  const ds = defenseState || resolveDefenseState(meta);
  if (ds.isElaboracao) return '';

  const details = [];
  if (ds.isAgendada) {
    if (ds.dataDefesa) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Data</dt><dd class="defense-detail-value"><time>${escapeHtml(ds.dataDefesa)}</time></dd></div>`);
    if (ds.horarioDefesa) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Horário</dt><dd class="defense-detail-value">${escapeHtml(ds.horarioDefesa)}</dd></div>`);
    if (ds.modalidadeDefesa) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Modalidade</dt><dd class="defense-detail-value">${escapeHtml(ds.modalidadeDefesa)}</dd></div>`);
    if (ds.localDefesa) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Local / Sala</dt><dd class="defense-detail-value">${escapeHtml(ds.localDefesa)}</dd></div>`);

    const actions = [];
    if (ds.hasLiveLink) {
      actions.push(`<a href="${escapeHtmlAttr(ds.liveLinkUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Acessar Sala (${escapeHtml(ds.platformLabel)}) ↗</a>`);
    }
    if (shareKit && shareKit.enabled) {
      actions.push(`<button type="button" class="btn btn-secondary btn-sm" data-open-share>Compartilhar</button>`);
    }

    const headingText = ds.dataDefesa
      ? `<time>${escapeHtml(ds.dataDefesa)}</time>${ds.horarioDefesa ? ` às ${escapeHtml(ds.horarioDefesa)}` : ''}`
      : escapeHtml(ds.statusDisplay);

    return `<section class="defense-banner is-scheduled" aria-labelledby="defenseBannerHeading">
        <div class="defense-banner-top">
          <div class="defense-banner-head">
            <span class="defense-kicker">Defesa Pública Agendada</span>
            <h2 class="defense-banner-title" id="defenseBannerHeading">${headingText}</h2>
          </div>
          ${actions.length > 0 ? `<div class="defense-banner-side">${actions.join('')}</div>` : ''}
        </div>
        ${details.length > 0 ? `<dl class="defense-details-grid">${details.join('')}</dl>` : ''}
      </section>`;
  }

  // Modo Aprovado (oculta CTA da sala ao vivo e destaca Nota Final se preenchida)
  if (ds.effectiveDate) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Data</dt><dd class="defense-detail-value"><time>${escapeHtml(ds.effectiveDate)}</time></dd></div>`);
  if (ds.modalidadeDefesa) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Modalidade</dt><dd class="defense-detail-value">${escapeHtml(ds.modalidadeDefesa)}</dd></div>`);
  if (ds.localDefesa) details.push(`<div class="defense-detail"><dt class="defense-detail-label">Local</dt><dd class="defense-detail-value">${escapeHtml(ds.localDefesa)}</dd></div>`);

  const gradeBadge = ds.notaDisplay
    ? `<div class="defense-grade-box"><span class="defense-grade-label">Nota Final</span><strong class="defense-grade-value">${escapeHtml(ds.notaDisplay)}</strong></div>`
    : '';
  const actions = [];
  if (shareKit && shareKit.enabled) {
    actions.push(`<button type="button" class="btn btn-primary btn-sm" data-open-share>Compartilhar</button>`);
  }

  return `<section class="defense-banner is-approved" aria-labelledby="defenseBannerHeading">
        <div class="defense-banner-top">
          <div class="defense-banner-head">
            <span class="defense-kicker">Trabalho Aprovado pela Banca</span>
            <h2 class="defense-banner-title" id="defenseBannerHeading">${escapeHtml(ds.effectiveDate || 'Aprovação confirmada')}</h2>
          </div>
          ${(gradeBadge || actions.length > 0) ? `<div class="defense-banner-side">${gradeBadge}${actions.join('')}</div>` : ''}
        </div>
        ${details.length > 0 ? `<dl class="defense-details-grid">${details.join('')}</dl>` : ''}
      </section>`;
}

function buildShareDialogHtml(meta, defenseState, shareKit) {
  if (!shareKit || !shareKit.enabled || !shareKit.texts) return '';
  const modalTitle = defenseState.isAprovado ? 'Compartilhar Aprovação do TCC' : 'Compartilhar Convite da Defesa';

  const imgSpecs = [
    {
      key: 'post',
      tabLabel: 'Post 4:5',
      file: shareKit.postFile,
      w: 1080,
      h: 1350,
      alt: 'Card vertical 4:5 (1080×1350) para Feed do Instagram, LinkedIn e grupos de WhatsApp',
      caption: 'Feed Instagram, LinkedIn e WhatsApp (1080×1350)'
    },
    {
      key: 'feed',
      tabLabel: 'Horizontal',
      file: shareKit.feedFile,
      w: 1200,
      h: 630,
      alt: 'Card horizontal 1200×630 para LinkedIn horizontal, apresentações e banner',
      caption: 'LinkedIn horizontal e apresentações (1200×630)'
    },
    {
      key: 'story',
      tabLabel: 'Story 9:16',
      file: shareKit.storyFile,
      w: 1080,
      h: 1920,
      alt: 'Card vertical 9:16 (1080×1920) para WhatsApp Status e Instagram Stories',
      caption: 'WhatsApp Status e Instagram Stories (1080×1920)'
    }
  ].filter(s => Boolean(s.file));

  let mediaSection = '';
  if (imgSpecs.length > 0) {
    const imgTabs = imgSpecs.map((s, idx) => {
      const selected = idx === 0;
      return `<button type="button" class="doc-switch-btn" id="tab-share-img-${s.key}" role="tab" aria-selected="${selected ? 'true' : 'false'}" tabindex="${selected ? '0' : '-1'}" data-share-img-tab="${s.key}">${escapeHtml(s.tabLabel)}</button>`;
    }).join('\n          ');

    const imgPanels = imgSpecs.map((s, idx) => {
      const hiddenAttr = idx === 0 ? '' : ' hidden';
      return `<div class="share-img-panel" role="tabpanel" aria-labelledby="tab-share-img-${s.key}" data-share-img-panel="${s.key}"${hiddenAttr}>
          <figure class="share-preview-card">
            <div class="share-preview-stage">
              <img src="${escapeHtmlAttr(s.file)}" alt="${escapeHtmlAttr(s.alt)}" width="${s.w}" height="${s.h}" loading="lazy" fetchpriority="low" decoding="async">
            </div>
            <figcaption class="share-preview-meta">
              <span>${escapeHtml(s.caption)}</span>
              <a href="${escapeHtmlAttr(s.file)}" download="${escapeHtmlAttr(s.file)}" class="btn btn-secondary btn-sm">Baixar PNG</a>
            </figcaption>
          </figure>
        </div>`;
    }).join('\n        ');

    mediaSection = `<section class="share-media-section" aria-label="Cartões de divulgação">
        <div class="share-section-head">
          <span class="share-section-label">Cartão</span>
          <div class="doc-switcher" role="tablist" aria-label="Formato da imagem de compartilhamento">
          ${imgTabs}
          </div>
        </div>
        ${imgPanels}
      </section>`;
  }

  return `<dialog class="cite-dialog share-dialog" id="shareDialog" closedby="any" aria-labelledby="shareModalTitle">
    <div class="modal-header">
      <h1 id="shareModalTitle">${escapeHtml(modalTitle)}</h1>
      <form method="dialog">
        <button type="submit" class="btn-icon" aria-label="Fechar modal de compartilhamento">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </form>
    </div>
    <div class="modal-body share-modal-body">
      ${mediaSection}
      <section class="share-texts-section" aria-label="Textos prontos por canal">
        <div class="share-section-head">
          <span class="share-section-label">Texto</span>
          <div class="doc-switcher" role="tablist" aria-label="Canal do texto para compartilhamento">
            <button type="button" class="doc-switch-btn" id="tab-share-txt-whatsapp" role="tab" aria-selected="true" tabindex="0" data-share-tab="whatsapp">WhatsApp</button>
            <button type="button" class="doc-switch-btn" id="tab-share-txt-story" role="tab" aria-selected="false" tabindex="-1" data-share-tab="story">Stories</button>
            <button type="button" class="doc-switch-btn" id="tab-share-txt-linkedin" role="tab" aria-selected="false" tabindex="-1" data-share-tab="linkedin">LinkedIn</button>
          </div>
        </div>
        <div class="share-txt-panel" role="tabpanel" aria-labelledby="tab-share-txt-whatsapp" data-share-panel="whatsapp" tabindex="0">
          <div class="cite-box share-text-box">${escapeHtml(shareKit.texts.whatsapp)}</div>
        </div>
        <div class="share-txt-panel" role="tabpanel" aria-labelledby="tab-share-txt-story" data-share-panel="story" hidden="until-found">
          <div class="cite-box share-text-box">${escapeHtml(shareKit.texts.story)}</div>
        </div>
        <div class="share-txt-panel" role="tabpanel" aria-labelledby="tab-share-txt-linkedin" data-share-panel="linkedin" hidden="until-found">
          <div class="cite-box share-text-box">${escapeHtml(shareKit.texts.linkedin)}</div>
        </div>
        <div class="modal-footer share-modal-footer">
          <div class="share-footer-left">
            <button type="button" class="btn btn-secondary btn-sm btn-copy" id="copyShareLinkBtn">Copiar link</button>
            ${shareKit.markdownFile ? `<a href="${escapeHtmlAttr(shareKit.markdownFile)}" download="${escapeHtmlAttr(shareKit.markdownFile)}" class="btn btn-secondary btn-sm">Baixar .md</a>` : ''}
            <button type="button" class="btn btn-secondary btn-sm" id="nativeShareCardBtn" title="Compartilhar via dispositivo" hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg><span>Enviar</span></button>
          </div>
          <button type="button" class="btn btn-primary btn-sm btn-copy" id="copyShareTextBtn" data-copy-share="whatsapp">Copiar texto</button>
        </div>
      </section>
    </div>
  </dialog>`;
}

function buildHeroActionsHtml(meta, stats, slides, repo) {
  const primaryLabel = slides.hasSlides
    ? 'Ler Monografia &amp; Slides'
    : `Ler Monografia (${stats.pages} págs)`;
  const actions = [
    `<a href="#leitor" class="btn btn-primary" data-doc-action="mono">${primaryLabel}</a>`,
    `<a href="main.pdf" download class="btn btn-secondary" id="heroDownloadBtn">Baixar PDF (${escapeHtml(stats.sizeFormatted)})</a>`,
    `<button type="button" class="btn btn-secondary" id="heroCiteBtn">Citar (ABNT / BibTeX)</button>`,
    `<a href="${escapeHtmlAttr(repo.repoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Repositório GitHub ↗</a>`
  ];
  return actions.join('\n          ');
}

function buildAuthorLinksHtml(meta) {
  const links = [];
  if (meta.autorLattes) {
    links.push(`<a class="mini-link" href="${escapeHtmlAttr(meta.autorLattes)}" target="_blank" rel="noopener noreferrer" aria-label="Currículo Lattes de ${escapeHtmlAttr(meta.autor)}">${ICONS.lattes}<span>Lattes ↗</span></a>`);
  }
  if (meta.autorOrcid) {
    links.push(`<a class="mini-link" href="${escapeHtmlAttr(meta.autorOrcid)}" target="_blank" rel="noopener noreferrer" aria-label="Perfil ORCID de ${escapeHtmlAttr(meta.autor)}">${ICONS.orcid}<span>ORCID ↗</span></a>`);
  }
  if (meta.autorSite) {
    links.push(`<a class="mini-link" href="${escapeHtmlAttr(meta.autorSite)}" target="_blank" rel="noopener noreferrer" aria-label="Site ou demonstração de ${escapeHtmlAttr(meta.autor)}">${ICONS.globe}<span>Site ↗</span></a>`);
  }
  if (links.length === 0) return '';
  return `<div class="author-links" aria-label="Perfis e links públicos do autor">\n            ${links.join('\n            ')}\n          </div>`;
}

function buildArtifactsBarHtml(meta) {
  if (!meta.artefatos || meta.artefatos.length === 0) return '';
  const typeLabels = { software: 'Software', demo: 'Demo', dataset: 'Dados', inpi: 'INPI', registro: 'INPI', docs: 'Docs', outro: 'Link' };
  const links = meta.artefatos.map(art => {
    const isInpi = art.tipo === 'inpi' || art.tipo === 'registro';
    const label = typeLabels[art.tipo] || 'Link';
    const icon = ICONS[art.tipo] || ICONS.link;
    const pillClass = isInpi ? 'artifact-pill is-inpi' : 'artifact-pill';
    const typeClass = isInpi ? 'artifact-type is-inpi' : 'artifact-type';
    return `<a href="${escapeHtmlAttr(art.url)}" target="_blank" rel="noopener noreferrer" class="${pillClass}"><span class="${typeClass}">${icon}<span>${escapeHtml(label)}</span></span><span>${escapeHtml(art.rotulo)} ↗</span></a>`;
  }).join('\n          ');
  return `<div class="artifacts-bar" aria-label="Artefatos e links públicos do projeto">
          <span class="artifacts-bar-label">Artefatos:</span>
          ${links}
        </div>`;
}

function buildResumoSectionHtml(preTextuais) {
  const hasPt = Boolean(preTextuais.resumo);
  const hasEn = Boolean(preTextuais.abstract);

  if (!hasPt && !hasEn) {
    return `<section id="resumo" class="content-card" aria-labelledby="heading-resumo">
          <div class="card-header">
            <h2 class="card-title" id="heading-resumo">Resumo</h2>
          </div>
          <p class="abstract-prose">Resumo ainda não cadastrado em <code>src/pre-textuais/resumo.tex</code>.</p>
        </section>`;
  }

  const ptKeywords = (preTextuais.palavrasChave || []).length > 0
    ? `<div class="chip-row"><span class="chip-label">Palavras-chave:</span><ul class="chip-list" role="list" aria-label="Palavras-chave">\n            ${preTextuais.palavrasChave.map(kw => `<li class="chip">${escapeHtml(kw)}</li>`).join('\n            ')}\n          </ul></div>`
    : '';

  const enKeywords = (preTextuais.keywords || []).length > 0
    ? `<div class="chip-row"><span class="chip-label">Keywords:</span><ul class="chip-list" role="list" aria-label="Keywords">\n              ${preTextuais.keywords.map(kw => `<li class="chip">${escapeHtml(kw)}</li>`).join('\n              ')}\n            </ul></div>`
    : '';

  if (hasPt && hasEn) {
    return `<section id="resumo" class="content-card" aria-labelledby="heading-resumo">
          <div class="card-header">
            <h2 class="card-title" id="heading-resumo">Resumo</h2>
            <div class="doc-switcher" role="tablist" aria-label="Idioma do resumo">
              <button type="button" class="doc-switch-btn active" id="tab-resumo-pt" role="tab" aria-selected="true" aria-controls="panel-resumo-pt" tabindex="0" data-abstract-tab="pt">Resumo (PT-BR)</button>
              <button type="button" class="doc-switch-btn" id="tab-resumo-en" role="tab" aria-selected="false" aria-controls="panel-resumo-en" tabindex="-1" data-abstract-tab="en">Abstract (EN)</button>
            </div>
          </div>
          <div id="panel-resumo-pt" class="abstract-panel" role="tabpanel" aria-labelledby="tab-resumo-pt">
            <p class="abstract-prose">${escapeHtml(preTextuais.resumo)}</p>
            ${ptKeywords}
          </div>
          <div id="panel-resumo-en" class="abstract-panel" role="tabpanel" aria-labelledby="tab-resumo-en" lang="en" hidden="until-found">
            <p class="abstract-prose">${escapeHtml(preTextuais.abstract)}</p>
            ${enKeywords}
          </div>
        </section>`;
  }

  return `<section id="resumo" class="content-card" aria-labelledby="heading-resumo">
          <div class="card-header">
            <h2 class="card-title" id="heading-resumo">${hasPt ? 'Resumo' : 'Abstract'}</h2>
          </div>
          ${hasPt
            ? `<p class="abstract-prose">${escapeHtml(preTextuais.resumo)}</p>\n          ${ptKeywords}`
            : `<div lang="en"><p class="abstract-prose">${escapeHtml(preTextuais.abstract)}</p>\n          ${enKeywords}</div>`}
        </section>`;
}

function buildViewerSwitcherHtml(stats, slides) {
  if (!slides.hasSlides) {
    return `<span class="count-badge">Monografia &bull; ${stats.pages} págs</span>`;
  }
  return `<div class="doc-switcher" role="tablist" aria-label="Alternar documento">
                <button type="button" class="doc-switch-btn active" id="tab-doc-mono" role="tab" aria-selected="true" tabindex="0" data-doc-switch="mono">Monografia (${stats.pages})</button>
                <button type="button" class="doc-switch-btn" id="tab-doc-slides" role="tab" aria-selected="false" tabindex="-1" data-doc-switch="slides">Slides (${slides.pages})</button>
              </div>`;
}

function buildMobileSlidesBtnHtml(slides) {
  if (!slides.hasSlides) return '';
  return `<a href="apresentacao.pdf" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Abrir Slides da Defesa (${slides.pages}, ${escapeHtml(slides.sizeFormatted)})</a>`;
}

function buildCitationSectionHtml(citation) {
  return `<section id="citacao" class="content-card" aria-labelledby="heading-citacao">
          <div class="card-header">
            <h2 class="card-title" id="heading-citacao">Como Citar este Trabalho</h2>
          </div>
          <div class="cite-grid">
            <div>
              <div class="cite-block-head">
                <span class="cite-block-label">ABNT (NBR 6023)</span>
                <button type="button" class="btn btn-secondary btn-sm" data-copy-cite="abnt">Copiar ABNT</button>
              </div>
              <div class="cite-box">${escapeHtml(citation.abnt)}</div>
            </div>
            <div>
              <div class="cite-block-head">
                <span class="cite-block-label">BibTeX (LaTeX)</span>
                <button type="button" class="btn btn-secondary btn-sm" data-copy-cite="bibtex">Copiar BibTeX</button>
              </div>
              <pre class="cite-box mono" role="region" aria-label="Entrada BibTeX deste trabalho" tabindex="0"><code>${escapeHtml(citation.bibtex)}</code></pre>
            </div>
          </div>
        </section>`;
}

function buildBancaSectionHtml(meta) {
  if (!meta.banca || meta.banca.length === 0) return '';
  const cards = meta.banca.map(m => {
    const links = [];
    const safeLattes = sanitizeHttpUrl(m.lattes);
    const safeOrcid = sanitizeHttpUrl(m.orcid);
    const safeScholar = sanitizeHttpUrl(m.scholar);
    if (safeLattes) links.push(`<a class="mini-link" href="${escapeHtmlAttr(safeLattes)}" target="_blank" rel="noopener noreferrer" aria-label="Currículo Lattes de ${escapeHtmlAttr(m.nome)}">${ICONS.lattes}<span>Lattes ↗</span></a>`);
    if (safeOrcid) links.push(`<a class="mini-link" href="${escapeHtmlAttr(safeOrcid)}" target="_blank" rel="noopener noreferrer" aria-label="Perfil ORCID de ${escapeHtmlAttr(m.nome)}">${ICONS.orcid}<span>ORCID ↗</span></a>`);
    if (safeScholar) links.push(`<a class="mini-link" href="${escapeHtmlAttr(safeScholar)}" target="_blank" rel="noopener noreferrer" aria-label="Perfil Google Scholar de ${escapeHtmlAttr(m.nome)}">${ICONS.scholar}<span>Google Scholar ↗</span></a>`);
    return `<article class="member-card">
            <div class="member-top">
              <span class="member-name">${escapeHtml(m.nome)}</span>
              <span class="member-role">${escapeHtml(m.rotuloPapel)}</span>
            </div>
            ${m.instituicao ? `<span class="member-meta">${escapeHtml(m.instituicao)}</span>` : ''}
            ${m.area ? `<span class="member-area">${escapeHtml(m.area)}</span>` : ''}
            ${links.length > 0 ? `<div class="member-links">${links.join('')}</div>` : ''}
          </article>`;
  }).join('\n          ');

  return `<section id="banca" class="sidebar-card" aria-labelledby="heading-banca">
          <div class="card-header">
            <h2 class="sidebar-title" id="heading-banca">Banca Examinadora</h2>
            <span class="count-badge">${meta.banca.length} membro(s)</span>
          </div>
          <div class="banca-grid" data-member-count="${meta.banca.length}">
            ${cards}
          </div>
        </section>`;
}

function buildReferencesSectionHtml(citedRefs) {
  if (!citedRefs || citedRefs.length === 0) return '';
  const catCounts = new Map();
  let doiCount = 0;
  for (const r of citedRefs) {
    if (!catCounts.has(r.cat)) catCounts.set(r.cat, { label: r.filterLabel || r.label, count: 0 });
    catCounts.get(r.cat).count++;
    if (r.doiUrl) doiCount++;
  }

  const filterBtns = [
    `<button type="button" class="filter-chip" data-ref-filter="all" aria-pressed="true">Todas (${citedRefs.length})</button>`
  ];
  for (const [cat, info] of catCounts.entries()) {
    filterBtns.push(`<button type="button" class="filter-chip" data-ref-filter="${escapeHtmlAttr(cat)}" aria-pressed="false">${escapeHtml(`${info.label} (${info.count})`)}</button>`);
  }
  if (doiCount > 0) {
    filterBtns.push(`<button type="button" class="filter-chip" data-ref-filter="doi" aria-pressed="false">${escapeHtml(`Com DOI (${doiCount})`)}</button>`);
  }

  const cards = citedRefs.map(ref => {
    const links = [];
    if (ref.doiUrl) {
      links.push(`<a class="mini-link" href="${escapeHtmlAttr(ref.doiUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir DOI de ${escapeHtmlAttr(ref.title)}"><span>DOI ↗</span></a>`);
    }
    if (ref.arxivUrl) {
      links.push(`<a class="mini-link" href="${escapeHtmlAttr(ref.arxivUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir arXiv de ${escapeHtmlAttr(ref.title)}"><span>arXiv ↗</span></a>`);
    }
    if (ref.url) {
      links.push(`<a class="mini-link" href="${escapeHtmlAttr(ref.url)}" target="_blank" rel="noopener noreferrer" aria-label="Acessar fonte de ${escapeHtmlAttr(ref.title)}"><span>Fonte ↗</span></a>`);
    }
    links.push(`<button type="button" class="mini-link ref-detail-btn" data-open-ref="${escapeHtmlAttr(ref.key)}" aria-haspopup="dialog">Detalhes</button>`);

    const searchHay = escapeHtmlAttr([
      ref.key, ref.type, ref.label, ref.title, ref.authors, ref.shortAuthor, ref.year,
      ref.month, ref.venue, ref.organization, ref.publisher, ref.school, ref.degreeType,
      ref.details, ref.isbn, ref.issn, ref.doi, ref.note, ref.abstract, ref.keywords.join(' ')
    ].filter(Boolean).join(' '));

    const venuePrimary = ref.venue || ref.school || ref.organization || ref.publisher || '';
    const venueLine = [venuePrimary, ref.details].filter(Boolean).join(' — ');
    const abstractPill = ref.abstract ? `<span class="ref-hint-pill">Resumo</span>` : '';
    const notePill = ref.note ? `<span class="ref-hint-pill">Nota</span>` : '';

    return `<li class="ref-card" data-ref-cat="${escapeHtmlAttr(ref.cat)}" data-has-doi="${ref.doiUrl ? '1' : '0'}" data-ref-key="${escapeHtmlAttr(ref.key)}" data-search="${searchHay}">
            <div class="ref-card-top">
              <div class="ref-badges">
                <span class="ref-type-badge">${escapeHtml(ref.label)}</span>
                ${ref.year ? `<span class="ref-year">${escapeHtml(ref.year)}</span>` : ''}
                <span class="ref-key-chip">${escapeHtml(`@${ref.type} · ${ref.key}`)}</span>
                ${abstractPill}${notePill}
              </div>
              <div class="ref-links">${links.join('')}</div>
            </div>
            <h3 class="ref-title"><cite>${escapeHtml(ref.title)}</cite></h3>
            ${ref.authorsPreview ? `<p class="ref-authors">${escapeHtml(ref.authorsPreview)}</p>` : ''}
            ${venueLine ? `<p class="ref-venue">${escapeHtml(venueLine)}</p>` : ''}
          </li>`;
  }).join('\n          ');

  return `<section id="referencias" class="content-card" aria-labelledby="heading-referencias">
          <div class="card-header">
            <h2 class="card-title" id="heading-referencias">Referências Utilizadas</h2>
            <span class="count-badge" id="refsCountBadge">${citedRefs.length} obra(s) citada(s)</span>
          </div>
          <search class="refs-toolbar" aria-label="Pesquisar e filtrar referências utilizadas">
            <div class="refs-search-wrap">
              <label for="refsSearchInput" class="visually-hidden">Filtrar referências utilizadas</label>
              <svg class="toc-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input type="search" id="refsSearchInput" class="toc-search-input" placeholder="Filtrar por autor, título, ano, DOI, veículo ou resumo..." autocomplete="off">
              <button type="button" id="refsSearchClear" class="toc-search-clear" aria-label="Limpar busca de referências">&times;</button>
            </div>
            <div class="refs-filter-chips" role="toolbar" aria-label="Filtrar referências por tipo">
              ${filterBtns.join('\n              ')}
            </div>
          </search>
          <div class="refs-scroll-shell" id="refsScrollShell">
            <ol class="refs-list" id="refsList" role="list">
              ${cards}
            </ol>
          </div>
        </section>`;
}

function buildTocListHtml(toc) {
  if (!toc || toc.length === 0) {
    return `<li class="toc-empty">Nenhum capítulo ou seção encontrado em <code>src/</code>.</li>`;
  }
  return toc.map(item => {
    if (item.type === 'part') {
      return `<li class="toc-part" data-toc-type="part">${escapeHtml(item.title)}</li>`;
    }
    const prefix = item.number ? `${item.number} ` : '';
    const fullLabel = `${prefix}${item.title}`;
    const hasPage = Number.isFinite(item.page) && item.page > 0;
    const searchAttr = escapeHtmlAttr(hasPage ? `${fullLabel} p. ${item.page}` : fullLabel);
    const href = hasPage ? `main.pdf#page=${item.page}` : '#leitor';
    const dataPageAttr = hasPage ? ` data-page="${item.page}"` : '';
    const pageSpan = hasPage ? `<span class="toc-page">p. ${item.page}</span>` : '';
    return `<li data-toc-type="${escapeHtmlAttr(item.type)}" data-search="${searchAttr}"><a class="toc-item ${escapeHtmlAttr(item.type)}" href="${href}"${dataPageAttr}><span>${escapeHtml(fullLabel)}</span>${pageSpan}</a></li>`;
  }).join('\n            ');
}

function formatIsoDate(filePath) {
  try {
    return fs.statSync(filePath).mtime.toISOString().slice(0, 10);
  } catch (e) {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Gera public/llms.txt em Markdown limpo para GEO/AEO (motores de resposta e IAs).
 * Estritamente público: nunca lê docs/banca/privado/ nem docs/banca/lattes/.
 */
function buildLlmsTxt({ meta, preTextuais, toc, stats, words, slides, repo, citation, citedRefs }) {
  const lines = [];
  lines.push(`# ${meta.titulo}`);
  lines.push('');
  lines.push(`> ${meta.modotcc === 'projeto' ? 'Projeto de Pesquisa (TCC 1)' : 'Trabalho de Conclusão de Curso (TCC 2)'} de **${meta.autor}**, sob orientação de **${meta.orientador}** (${meta.instituicaoNome} – ${meta.campusNome}, ${meta.cursoNome}, ${meta.data}).`);
  lines.push('');
  lines.push('## Acesso Direto');
  lines.push('');
  lines.push(`- Portal Web: ${repo.pagesUrl}`);
  lines.push(`- Monografia (PDF, ${stats.pages} págs, ${stats.sizeFormatted}): ${repo.pagesUrl}main.pdf`);
  if (slides && slides.hasSlides) {
    lines.push(`- Slides da Defesa (PDF, ${slides.pages} slides, ${slides.sizeFormatted}): ${repo.pagesUrl}apresentacao.pdf`);
  }
  lines.push(`- Repositório: ${repo.repoUrl}`);
  if (words && words.textualWords > 0) {
    lines.push(`- Extensão: ${words.textualWords.toLocaleString('pt-BR')} palavras textuais (${words.readingTimeFormatted})`);
  }
  lines.push('');
  if (preTextuais.resumo) {
    lines.push('## Resumo (PT-BR)');
    lines.push('');
    lines.push(preTextuais.resumo);
    if ((preTextuais.palavrasChave || []).length > 0) {
      lines.push('');
      lines.push(`**Palavras-chave:** ${preTextuais.palavrasChave.join('; ')}.`);
    }
    lines.push('');
  }
  if (preTextuais.abstract) {
    lines.push('## Abstract (EN)');
    lines.push('');
    lines.push(preTextuais.abstract);
    if ((preTextuais.keywords || []).length > 0) {
      lines.push('');
      lines.push(`**Keywords:** ${preTextuais.keywords.join('; ')}.`);
    }
    lines.push('');
  }
  if (toc && toc.length > 0) {
    lines.push('## Sumário');
    lines.push('');
    for (const item of toc) {
      if (item.type === 'part') {
        lines.push(`- **${item.title}**`);
      } else {
        const indent = item.type === 'subsection' ? '    ' : (item.type === 'section' ? '  ' : '');
        const prefix = item.number ? `${item.number} ` : '';
        const pg = Number.isFinite(item.page) && item.page > 0 ? ` (p. ${item.page})` : '';
        lines.push(`${indent}- ${prefix}${item.title}${pg}`);
      }
    }
    lines.push('');
  }
  if ((meta.banca || []).length > 0) {
    lines.push('## Banca Examinadora');
    lines.push('');
    for (const m of meta.banca) {
      const parts = [m.nome, m.rotuloPapel, m.instituicao].filter(Boolean);
      const links = [m.lattes, m.orcid, m.scholar].map(sanitizeHttpUrl).filter(Boolean);
      lines.push(`- ${parts.join(' — ')}${links.length > 0 ? ` (${links.join(' · ')})` : ''}`);
    }
    lines.push('');
  }
  if ((meta.artefatos || []).length > 0) {
    lines.push('## Artefatos Públicos');
    lines.push('');
    for (const art of meta.artefatos) {
      const safe = sanitizeHttpUrl(art.url);
      if (!safe) continue;
      const tipoLabel = (art.tipo === 'inpi' || art.tipo === 'registro') ? 'Registro de Software — INPI' : art.tipo;
      lines.push(`- [${art.rotulo}](${safe}) (${tipoLabel})`);
    }
    lines.push('');
  }
  lines.push('## Como Citar (ABNT NBR 6023)');
  lines.push('');
  lines.push(citation.abnt);
  lines.push('');
  lines.push('```bibtex');
  lines.push(citation.bibtex);
  lines.push('```');
  lines.push('');
  if (citedRefs && citedRefs.length > 0) {
    lines.push(`## Referências Utilizadas (${citedRefs.length})`);
    lines.push('');
    for (const ref of citedRefs) {
      const link = ref.doiUrl || ref.arxivUrl || ref.url;
      const metaLine = [ref.authors, ref.year ? `(${ref.year})` : '', ref.venue].filter(Boolean).join(' ');
      lines.push(`- **${ref.title}** — ${metaLine}${link ? ` · ${link}` : ''}`);
      if (ref.abstract) {
        lines.push(`  - *Resumo:* ${ref.abstract}`);
      }
    }
    lines.push('');
  }
  // Crédito ESTÁTICO do criador do template (separado do autor/pesquisador do TCC)
  lines.push('## Sobre o Template');
  lines.push('');
  lines.push('- Estrutura gerada com o **Template TCC IFS em LaTeX (ABNT)**: https://github.com/JGustavoCN/template-tcc-ifs-latex');
  lines.push('- Desenvolvido por **José Gustavo** (GitHub: https://github.com/JGustavoCN · LinkedIn: https://www.linkedin.com/in/jgustavocn/ · Lattes: http://lattes.cnpq.br/8772961299363602)');
  lines.push('');
  return lines.join('\n');
}

/**
 * Emite .nojekyll, robots.txt, llms.txt e sitemap.xml em public/ (compatíveis com force_orphan: true no gh-pages).
 */
function writeDiscoveryFiles(outDir, repo, slides, ogResult, extra = null) {
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf-8');

  const robotsTxt = [
    '# Gerado por Template TCC IFS (LaTeX) — https://github.com/JGustavoCN/template-tcc-ifs-latex',
    'User-agent: *',
    'Allow: /',
    'Allow: /llms.txt',
    '',
    `Sitemap: ${repo.pagesUrl}sitemap.xml`,
    `# Sumário estruturado para IAs / AEO / GEO: ${repo.pagesUrl}llms.txt`,
    ''
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'robots.txt'), robotsTxt, 'utf-8');

  if (extra && extra.meta) {
    const llmsContent = buildLlmsTxt({ ...extra, repo, slides });
    fs.writeFileSync(path.join(outDir, 'llms.txt'), llmsContent, 'utf-8');
  }

  const today = new Date().toISOString().slice(0, 10);
  const ogFile = ogResult && ogResult.file ? String(ogResult.file).trim() : '';
  const hasOgFile = Boolean(ogFile && fs.existsSync(path.join(outDir, ogFile)));
  const urls = [
    {
      loc: repo.pagesUrl,
      lastmod: today,
      imageLoc: hasOgFile ? `${repo.pagesUrl}${ogFile}` : ''
    }
  ];

  const mainPdfOut = path.join(outDir, 'main.pdf');
  if (fs.existsSync(mainPdfOut)) {
    urls.push({ loc: `${repo.pagesUrl}main.pdf`, lastmod: formatIsoDate(mainPdfOut) });
  }

  const slidesPdfOut = path.join(outDir, 'apresentacao.pdf');
  if (slides.hasSlides && fs.existsSync(slidesPdfOut)) {
    urls.push({ loc: `${repo.pagesUrl}apresentacao.pdf`, lastmod: formatIsoDate(slidesPdfOut) });
  }

  const sitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...urls.map(u => {
      const imageBlock = u.imageLoc
        ? `\n    <image:image>\n      <image:loc>${escapeXml(u.imageLoc)}</image:loc>\n    </image:image>`
        : '';
      return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>${imageBlock}\n  </url>`;
    }),
    '</urlset>',
    ''
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemapXml, 'utf-8');

  return { robots: 'public/robots.txt', sitemap: 'public/sitemap.xml', llms: 'public/llms.txt', urlsCount: urls.length };
}

function buildPortal(options = {}) {
  const noBuild = Boolean(options.noBuild || process.argv.includes('--no-build'));
  console.log('----------------------------------------------------');
  console.log('🚀 Iniciando Geração do Portal Web Acadêmico (v3.1)');
  console.log('----------------------------------------------------');

  const templatePath = path.join(webDir, 'template.html');
  if (!fs.existsSync(templatePath)) {
    console.error(`[ERRO] Arquivo modelo não encontrado em: ${templatePath}`);
    process.exit(1);
  }

  // 0. Garante main.pdf, main.toc e main.bbl atualizados (auto-build se necessário)
  ensurePortalLatexArtifacts({ noBuild });

  // 1. Extração 100% real a partir de src/metadados.tex + pre-textuais + referencias.bib + build/
  const meta = parseMainTex();
  const preTextuais = parsePreTextuais(meta.modotcc);
  const config = parseConfigTex();
  const toc = parseToc();
  const stats = parsePdfStats();
  const slides = parseSlidesStats();
  const { totalBibEntries, citedRefs } = extractCitedReferences(meta.modotcc);
  const refs = { totalBibEntries, totalCitedEntries: citedRefs.length };
  const words = countProjectWords(rootDir);
  const repo = getRepoMetadata();
  const citation = generateCitationData(meta, stats, repo);
  const logos = resolveInstitutionalLogos(meta);
  const defenseState = resolveDefenseState(meta);

  // 2. Preparação do diretório de saída (public/)
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  // Gera kit de compartilhamento social (PNGs 1080x1350 / 1200x630 / 1080x1920 + textos) apenas em Agendada/Aprovado
  const shareKit = generateShareKit(outputDir, {
    meta,
    preTextuais,
    repo,
    logoIfsPath: logos.verticalSrc
  });

  // Payload mínimo em #tcc-portal-data (apenas campos realmente consumidos pelo <script>)
  const portalData = {
    defenseState: { state: defenseState.state },
    shareKit: { enabled: Boolean(shareKit.enabled), state: shareKit.state },
    stats: {
      pages: stats.pages,
      sizeFormatted: stats.sizeFormatted
    },
    slides: {
      hasSlides: slides.hasSlides,
      pages: slides.pages,
      sizeFormatted: slides.sizeFormatted
    },
    citedRefs,
    citation
  };

  // Remove logo.svg legado de public/ (órfão: o portal usa favicon.png e logo-instituicao-horizontal.png)
  const staleLogoSvg = path.join(outputDir, 'logo.svg');
  if (fs.existsSync(staleLogoSvg)) {
    try { fs.unlinkSync(staleLogoSvg); } catch (e) {}
  }

  if (logos.hasVertical && logos.verticalSrc) {
    try { fs.copyFileSync(logos.verticalSrc, path.join(outputDir, logos.verticalOutName)); } catch (e) {}
  }
  if (logos.hasHorizontal && logos.horizSrc) {
    try { fs.copyFileSync(logos.horizSrc, path.join(outputDir, logos.horizOutName)); } catch (e) {}
  } else {
    const staleHoriz = path.join(outputDir, 'logo-instituicao-horizontal.png');
    if (fs.existsSync(staleHoriz)) {
      try { fs.unlinkSync(staleHoriz); } catch (e) {}
    }
  }

  const faviconPath = path.join(assetsDir, 'favicon.png');
  let brandIconFile = 'favicon.png';
  if (fs.existsSync(faviconPath)) {
    try { fs.copyFileSync(faviconPath, path.join(outputDir, 'favicon.png')); } catch (e) {}
    brandIconFile = generateBrandIcon(faviconPath, outputDir);
  }

  const ogResult = generateOgCover(outputDir, meta, stats, slides);
  const ogImageUrl = `${repo.pagesUrl}${ogResult.file}`;
  const metaDescription = buildMetaDescription(meta, preTextuais, stats, words);

  if (stats.pdfPath && fs.existsSync(stats.pdfPath)) {
    const destPdfPath = path.join(outputDir, 'main.pdf');
    try {
      if (path.resolve(stats.pdfPath) !== path.resolve(destPdfPath)) {
        fs.copyFileSync(stats.pdfPath, destPdfPath);
      }
      console.log(`[OK] PDF sincronizado em: ${destPdfPath}`);
    } catch (e) {
      console.warn(`[AVISO] Não foi possível copiar PDF para public/:`, e.message);
    }
  }

  const destSlidesPath = path.join(outputDir, 'apresentacao.pdf');
  if (slides.hasSlides && slides.slidesPath && fs.existsSync(slides.slidesPath)) {
    try {
      if (path.resolve(slides.slidesPath) !== path.resolve(destSlidesPath)) {
        fs.copyFileSync(slides.slidesPath, destSlidesPath);
      }
      console.log(`[OK] Slides sincronizados em: ${destSlidesPath} (${slides.pages} slides, ${slides.sizeFormatted})`);
    } catch (e) {
      console.warn(`[AVISO] Não foi possível copiar slides para public/:`, e.message);
    }
  } else if (!slides.hasSlides && fs.existsSync(destSlidesPath)) {
    try {
      fs.unlinkSync(destSlidesPath);
      console.log(`[OK] Slides obsoletos removidos de: ${destSlidesPath}`);
    } catch (e) {}
  }

  const cnameInfo = resolveCnameInfo();
  const destCnamePath = path.join(outputDir, 'CNAME');
  if (cnameInfo.sourcePath) {
    try {
      fs.copyFileSync(cnameInfo.sourcePath, destCnamePath);
      console.log(`[OK] CNAME sincronizado em: ${destCnamePath} (${cnameInfo.host})`);
    } catch (e) {
      console.warn(`[AVISO] Não foi possível copiar CNAME para public/:`, e.message);
    }
  } else if (fs.existsSync(destCnamePath)) {
    try {
      fs.unlinkSync(destCnamePath);
    } catch (e) {}
  }

  // 3. Emissão dos arquivos de descoberta técnica (robots.txt, llms.txt, sitemap.xml, .nojekyll)
  const discovery = writeDiscoveryFiles(outputDir, repo, slides, ogResult, {
    meta,
    preTextuais,
    toc,
    stats,
    words,
    citation,
    citedRefs
  });

  // 4. Renderização do HTML estático (SSR completo + dados estruturados + anti-XSS)
  let templateHtml = fs.readFileSync(templatePath, 'utf-8');
  const academicSeo = buildAcademicSeoBlock(meta, preTextuais, repo, ogImageUrl, stats, words, slides, citedRefs);

  const badgeLabel = `${meta.instituicaoSigla} • ${meta.campusBadge}`;
  const faseLabel = meta.modotcc === 'projeto' ? 'Projeto (TCC 1)' : 'Trabalho Final (TCC 2)';
  const navBancaLink = meta.banca.length > 0 ? '<a href="#banca">Banca</a>' : '';
  const navRefsLink = citedRefs.length > 0 ? '<a href="#referencias">Referências</a>' : '';
  const coorientadorHtml = meta.coorientador
    ? `<span><strong>${escapeHtml(meta.rotuloCoorientador)}:</strong> ${escapeHtml(meta.coorientador)}</span>`
    : '';
  const slidesMetricPill = slides.hasSlides
    ? `<li class="metric-pill"><strong>${slides.pages}</strong> slides de defesa</li>`
    : '';

  const heroLogoDims = logos.heroLogoFile ? readPngDimensions(path.join(outputDir, logos.heroLogoFile)) : null;
  const heroLogoDimAttrs = heroLogoDims ? ` width="${heroLogoDims.width}" height="${heroLogoDims.height}"` : '';
  const heroInstitutionLogoHtml = logos.heroLogoFile
    ? `<span class="hero-inst-logo-wrap"><img src="${escapeHtmlAttr(logos.heroLogoFile)}" alt="Identidade visual ${escapeHtmlAttr(meta.instituicaoNome)}" class="hero-inst-logo${logos.hasHorizontal ? ' is-horizontal' : ''}"${heroLogoDimAttrs} loading="eager" decoding="async"></span>`
    : '';

  const tocNavigableCount = toc.filter(it => it.type !== 'part').length;
  const tocCountLabel = toc.length > 0 ? `${tocNavigableCount} tópico(s)` : 'Sem tópicos';

  const heroBadgesHtml = buildHeroBadgesHtml(meta, defenseState);
  const defenseBannerHtml = buildDefenseBannerHtml(meta, defenseState, shareKit);
  const shareDialogHtml = buildShareDialogHtml(meta, defenseState, shareKit);
  const authorLinksHtml = buildAuthorLinksHtml(meta);
  const heroActionsHtml = buildHeroActionsHtml(meta, stats, slides, repo);
  const rawGoogleVerification = String(process.env.GOOGLE_SITE_VERIFICATION || '').trim();
  const googleVerificationMeta = rawGoogleVerification
    ? `<meta name="google-site-verification" content="${escapeHtmlAttr(rawGoogleVerification)}">`
    : '';
  const artifactsBarHtml = buildArtifactsBarHtml(meta);
  const resumoSectionHtml = buildResumoSectionHtml(preTextuais);
  const viewerSwitcherHtml = buildViewerSwitcherHtml(stats, slides);
  const mobileSlidesBtnHtml = buildMobileSlidesBtnHtml(slides);
  const citationSectionHtml = buildCitationSectionHtml(citation);
  const bancaSectionHtml = buildBancaSectionHtml(meta);
  const referencesSectionHtml = buildReferencesSectionHtml(citedRefs);
  const tocListHtml = buildTocListHtml(toc);
  const citeAbntHtml = escapeHtml(citation.abnt);

  templateHtml = templateHtml
    .replace(/<style>([\s\S]*?)<\/style>/, (_, css) => `<style>${minifyInlineCss(css)}</style>`)
    .replace(/\{\{BRAND_ICON_FILE\}\}/g, () => brandIconFile)
    .replace('  <!-- {{GOOGLE_VERIFICATION_META}} -->\n', () => (googleVerificationMeta ? `  ${googleVerificationMeta}\n` : ''))
    .replace('<!-- {{GOOGLE_VERIFICATION_META}} -->', () => googleVerificationMeta)
    .replace('<!-- {{ACADEMIC_SEO_META}} -->', () => academicSeo)
    .replace('<!-- {{SSR_HERO_INSTITUTION_LOGO}} -->', () => heroInstitutionLogoHtml)
    .replace('<!-- {{NAV_BANCA_LINK}} -->', () => navBancaLink)
    .replace('<!-- {{NAV_REFS_LINK}} -->', () => navRefsLink)
    .replace('<!-- {{SSR_HERO_BADGES}} -->', () => heroBadgesHtml)
    .replace('<!-- {{SSR_DEFENSE_BANNER}} -->', () => defenseBannerHtml)
    .replace('<!-- {{SSR_SHARE_DIALOG}} -->', () => shareDialogHtml)
    .replace('<!-- {{SSR_AUTHOR_LINKS}} -->', () => authorLinksHtml)
    .replace('<!-- {{COORIENTADOR_HTML}} -->', () => coorientadorHtml)
    .replace('<!-- {{SLIDES_METRIC_PILL}} -->', () => slidesMetricPill)
    .replace('<!-- {{SSR_HERO_ACTIONS}} -->', () => heroActionsHtml)
    .replace('<!-- {{SSR_ARTIFACTS_BAR}} -->', () => artifactsBarHtml)
    .replace('<!-- {{SSR_RESUMO_SECTION}} -->', () => resumoSectionHtml)
    .replace('<!-- {{SSR_VIEWER_SWITCHER}} -->', () => viewerSwitcherHtml)
    .replace('<!-- {{SSR_MOBILE_SLIDES_BTN}} -->', () => mobileSlidesBtnHtml)
    .replace('<!-- {{SSR_CITATION_SECTION}} -->', () => citationSectionHtml)
    .replace('<!-- {{SSR_BANCA_SECTION}} -->', () => bancaSectionHtml)
    .replace('<!-- {{SSR_REFERENCES_SECTION}} -->', () => referencesSectionHtml)
    .replace('<!-- {{SSR_TOC_LIST}} -->', () => tocListHtml)
    .replace('<!-- {{SSR_CITE_ABNT}} -->', () => citeAbntHtml)
    .replace(/\{\{SSR_TOC_COUNT\}\}/g, () => escapeHtml(tocCountLabel))
    .replace(/\{\{BADGE_INSTITUCIONAL\}\}/g, () => escapeHtml(badgeLabel))
    .replace(/\{\{FASE_LABEL\}\}/g, () => escapeHtml(faseLabel))
    .replace(/\{\{TITULO\}\}/g, () => escapeHtmlAttr(meta.titulo))
    .replace(/\{\{AUTOR\}\}/g, () => escapeHtmlAttr(meta.autor))
    .replace(/\{\{ROTULO_ORIENTADOR\}\}/g, () => escapeHtmlAttr(meta.rotuloOrientador))
    .replace(/\{\{ORIENTADOR\}\}/g, () => escapeHtmlAttr(meta.orientador))
    .replace(/\{\{INSTITUICAO_SIGLA\}\}/g, () => escapeHtmlAttr(meta.instituicaoSigla))
    .replace(/\{\{INSTITUICAO_COMPLETA\}\}/g, () => escapeHtmlAttr(meta.instituicaoCompleta))
    .replace(/\{\{INSTITUICAO_NOME\}\}/g, () => escapeHtmlAttr(meta.instituicaoNome))
    .replace(/\{\{CAMPUS_NOME\}\}/g, () => escapeHtmlAttr(meta.campusNome))
    .replace(/\{\{CURSO_NOME\}\}/g, () => escapeHtmlAttr(meta.cursoNome))
    .replace(/\{\{LOCAL\}\}/g, () => escapeHtmlAttr(meta.local))
    .replace(/\{\{DATA\}\}/g, () => escapeHtmlAttr(meta.data))
    .replace(/\{\{PAGINAS\}\}/g, () => stats.pages.toString())
    .replace(/\{\{TAMANHO\}\}/g, () => escapeHtml(stats.sizeFormatted))
    .replace(/\{\{DATA_COMPILACAO\}\}/g, () => escapeHtml(repo.buildTimestamp))
    .replace(/\{\{DATA_COMPILACAO_CURTA\}\}/g, () => escapeHtml(repo.buildDate))
    .replace(/\{\{COMMIT_SHA\}\}/g, () => escapeHtml(repo.commitSha))
    .replace(/\{\{REPO_URL\}\}/g, () => escapeHtmlAttr(repo.repoUrl))
    .replace(/\{\{PAGES_URL\}\}/g, () => escapeHtmlAttr(repo.pagesUrl))
    .replace(/\{\{OG_IMAGE_URL\}\}/g, () => escapeHtmlAttr(ogImageUrl))
    .replace(/\{\{META_DESCRIPTION\}\}/g, () => escapeHtmlAttr(metaDescription))
    .replace(/\{\{TOTAL_REFS_BIB\}\}/g, () => refs.totalBibEntries.toString())
    .replace(/\{\{TOTAL_REFS_CITADAS\}\}/g, () => refs.totalCitedEntries.toString())
    .replace(/\{\{PALAVRAS_TEXTUAIS\}\}/g, () => words.textualWords.toLocaleString('pt-BR'))
    .replace(/\{\{TEMPO_LEITURA\}\}/g, () => escapeHtml(words.readingTimeFormatted));

  const jsonPayload = `<script id="tcc-portal-data" type="application/json">${safeJsonForScript(portalData)}</script>`;
  templateHtml = templateHtml.replace('<!-- {{PORTAL_DATA_INJECTION}} -->', () => jsonPayload);

  const outHtmlPath = path.join(outputDir, 'index.html');
  fs.writeFileSync(outHtmlPath, templateHtml, 'utf-8');

  console.log(`[OK] Portal gerado com sucesso em: ${outHtmlPath}`);
  console.log(`     📄 Título:       ${meta.titulo}`);
  console.log(`     🏷️  Fase/Modo:    ${faseLabel}`);
  console.log(`     👤 Autor:        ${meta.autor}`);
  console.log(`     🎓 ${meta.rotuloOrientador}:   ${meta.orientador}`);
  console.log(`     👥 Banca:        ${meta.banca.length} membro(s) extraído(s) de src/metadados.tex`);
  console.log(`     🔗 Artefatos:    ${meta.artefatos.length} link(s) público(s)`);
  console.log(`     📣 Defesa/Kit:   ${defenseState.statusDisplay}${shareKit.enabled ? ` (${[shareKit.postFile, shareKit.feedFile, shareKit.storyFile, shareKit.markdownFile].filter(Boolean).join(', ')})` : ' (kit social inativo em Em elaboração)'}`);
  console.log(`     🖼️  OG Cover:     ${ogResult.file} (${ogResult.source})`);
  console.log(`     🕷️  Descoberta:   robots.txt + llms.txt + sitemap.xml (${discovery.urlsCount} URLs) + .nojekyll`);
  console.log(`     🖥️  Slides:       ${slides.hasSlides ? `${slides.pages} slides (${slides.sizeFormatted})` : 'não compilados'}`);
  console.log(`     📑 Páginas:      ${stats.pages} (${stats.sizeFormatted})`);
  console.log(`     ✍️  Extensão:     ${words.textualWords.toLocaleString('pt-BR')} palavras textuais (${words.readingTimeFormatted})`);
  console.log(`     📚 Referências:  ${refs.totalCitedEntries} citadas / ${refs.totalBibEntries} cadastradas`);
  console.log(`     📌 Sumário:      ${toc.length} tópicos`);
  console.log('----------------------------------------------------');
}

if (require.main === module) {
  if (process.argv.includes('--sync-assets')) {
    syncBrandAssets();
  } else {
    buildPortal();
  }
}

module.exports = {
  sanitizeHttpUrl,
  safeJsonForScript,
  wrapTextLines,
  resolveCnameInfo,
  resolveInstitutionalLogos,
  buildDefaultOgSvg,
  buildDynamicOgSvg,
  buildAcademicSeoBlock,
  buildLlmsTxt,
  writeDiscoveryFiles,
  buildViewerSwitcherHtml,
  buildHeroBadgesHtml,
  buildDefenseBannerHtml,
  buildShareDialogHtml,
  parseTocFallbackFromTex,
  extractCitedReferences,
  cleanLatex,
  parseSlidesStats,
  getRepoMetadata,
  buildPortal
};
