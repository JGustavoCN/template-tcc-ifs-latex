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

const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const buildDir = path.join(srcDir, 'build');
const slidesDir = path.join(rootDir, 'slides');
const webDir = path.join(rootDir, 'web');
const assetsDir = path.join(rootDir, 'assets');
const outputDir = path.join(rootDir, 'public');

/**
 * Regenera web/favicon.png (192x192) e assets/readme-banner.png (1200x260 @2x)
 * a partir de assets/logo-template.svg (fallback logo.svg) e src/logo_ifs.png via Python/PyMuPDF.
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

  const pyScript = `
import re, base64, sys, fitz
from pathlib import Path

tpl_path = Path(sys.argv[1])
ifs_path = Path(sys.argv[2])
fav_out = Path(sys.argv[3])
banner_out = Path(sys.argv[4])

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
  <rect x="2" y="2" width="188" height="188" rx="34" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
  <image x="14" y="14" width="164" height="164" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{logo_b64}"/>
</svg>'''
fav_doc = fitz.open(stream=fav_svg.encode('utf-8'), filetype='svg')
fav_doc[0].get_pixmap(alpha=True).save(str(fav_out))

if ifs_path.exists():
    ifs_b64 = base64.b64encode(ifs_path.read_bytes()).decode('ascii')
    banner_svg = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="260" viewBox="0 0 1200 260">
  <rect x="4" y="4" width="1192" height="252" rx="36" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
  <image x="200" y="30" width="200" height="200" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{ifs_b64}"/>
  <line x1="600" y1="48" x2="600" y2="212" stroke="#e2e8f0" stroke-width="3" stroke-linecap="round"/>
  <image x="802" y="32" width="196" height="196" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{logo_b64}"/>
</svg>'''
    banner_out.parent.mkdir(parents=True, exist_ok=True)
    bdoc = fitz.open(stream=banner_svg.encode('utf-8'), filetype='svg')
    bdoc[0].get_pixmap(alpha=True).save(str(banner_out))
`;

  const favDest = path.join(webDir, 'favicon.png');
  const bannerDest = path.join(assetsDir, 'readme-banner.png');
  const oldBannerSvg = path.join(assetsDir, 'readme-banner.svg');
  for (const pyBin of ['python', 'python3']) {
    const res = spawnSync(pyBin, ['-c', pyScript, resolvedTemplateLogo, logoIfsPath, favDest, bannerDest], {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 20000
    });
    if (!res.error && res.status === 0) {
      if (fs.existsSync(oldBannerSvg)) {
        try { fs.unlinkSync(oldBannerSvg); } catch (e) {}
      }
      console.log(`[OK] Assets sincronizados via ${pyBin}/PyMuPDF:`);
      console.log(`     • ${favDest}`);
      if (fs.existsSync(logoIfsPath)) console.log(`     • ${bannerDest}`);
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
    .replace(/\\\^/g, '')
    .replace(/\\'/g, '')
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
  registro: '<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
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
      localDefesa: '',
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
  const localDefesa = cleanLatex(extractBracedCommand(content, 'localdefesa'), modotcc);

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
    localDefesa,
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
 * Extrai o sumário hierárquico com capítulos, seções, apêndices e anexos de main.toc.
 */
function parseToc() {
  let tocPath = path.join(buildDir, 'main.toc');
  if (!fs.existsSync(tocPath)) tocPath = path.join(srcDir, 'main.toc');
  if (!fs.existsSync(tocPath)) return [];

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

  return items;
}

function readPdfMetrics(pdfPath) {
  const stat = fs.statSync(pdfPath);
  const sizeBytes = stat.size;
  let pages = null;
  try {
    const buf = fs.readFileSync(pdfPath);
    const latinText = buf.toString('latin1');
    const pageMarkers = latinText.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
    if (pageMarkers && pageMarkers.length > 0) pages = pageMarkers.length;
  } catch (e) {}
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
      return { hasSlides: true, slidesPath: p, pages: m.pages || 1, sizeBytes: m.sizeBytes, sizeFormatted: m.sizeFormatted };
    }
  }
  return { hasSlides: false, slidesPath: null, pages: 0, sizeBytes: 0, sizeFormatted: '' };
}

/**
 * Contabiliza referências do arquivo .bib e citações compiladas no .bbl.
 */
function parseReferencesStats() {
  let totalBibEntries = 0;
  let totalCitedEntries = 0;

  const bibPath = path.join(srcDir, 'referencias.bib');
  if (fs.existsSync(bibPath)) {
    const bibContent = fs.readFileSync(bibPath, 'utf-8');
    const matches = bibContent.match(/@\w+\s*\{/g);
    totalBibEntries = matches ? matches.length : 0;
  }

  const candidateBblPaths = [path.join(buildDir, 'main.bbl'), path.join(srcDir, 'main.bbl')];
  for (const bblPath of candidateBblPaths) {
    if (fs.existsSync(bblPath)) {
      const bblContent = fs.readFileSync(bblPath, 'utf-8');
      const matches = bblContent.match(/\\entry\{/g);
      if (matches) { totalCitedEntries = matches.length; break; }
    }
  }

  return { totalBibEntries, totalCitedEntries };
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
 * Constrói SVG 1200x630 institucional personalizado com os metadados reais do TCC.
 */
function buildDynamicOgSvg(meta, stats, slides, logoIfsPath) {
  let logoBlock = '';
  if (fs.existsSync(logoIfsPath)) {
    try {
      const b64 = fs.readFileSync(logoIfsPath).toString('base64');
      logoBlock = `
        <rect x="944" y="60" width="184" height="184" rx="18" fill="#ffffff"/>
        <image x="960" y="76" width="152" height="152" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,${b64}"/>
      `;
    } catch (e) {}
  }

  const badgeText = meta.modotcc === 'projeto'
    ? 'PROJETO DE PESQUISA · TCC 1'
    : 'TRABALHO DE CONCLUSÃO DE CURSO · TCC 2';
  const badgeW = Math.round(badgeText.length * 11.2 + 46);

  const titleRaw = meta.titulo || 'Trabalho de Conclusão de Curso';
  let fontSize = 48;
  let maxChars = 30;
  if (titleRaw.length > 100) { fontSize = 36; maxChars = 40; }
  else if (titleRaw.length > 72) { fontSize = 40; maxChars = 36; }
  else if (titleRaw.length > 52) { fontSize = 44; maxChars = 32; }

  const titleLines = wrapTextLines(titleRaw, maxChars, 4);
  const lineHeight = Math.round(fontSize * 1.18);
  const startY = titleLines.length <= 2 ? 248 : 222;
  const titleSvg = titleLines
    .map((line, i) => `<text x="86" y="${startY + i * lineHeight}" fill="#f8fafc" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="bold">${escapeXml(line)}</text>`)
    .join('\n  ');

  const dividerY = Math.min(430, startY + (titleLines.length - 1) * lineHeight + 34);
  const authorY = dividerY + 46;
  const advisorY = authorY + 34;

  const instLine = `${meta.instituicaoSigla} · ${meta.campusNome} · ${meta.cursoNome}`;
  const metricsRight = slides.hasSlides
    ? `${stats.pages} págs · ${slides.pages} slides · ${meta.data}`
    : `${stats.pages} págs · ${meta.data}`;
  const footerLeft = `${meta.local} · ${meta.instituicaoSigla}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#161d19"/>
  <rect x="0" y="0" width="26" height="630" fill="#359830"/>
  <polygon points="840,0 1200,0 1200,360" fill="#359830" fill-opacity="0.22"/>
  <polygon points="990,0 1200,0 1200,210" fill="#79dd6b" fill-opacity="0.14"/>
  <rect x="0" y="618" width="1200" height="12" fill="#359830" fill-opacity="0.72"/>
  ${logoBlock}
  <rect x="86" y="64" width="${badgeW}" height="38" rx="19" fill="#005306" stroke="#79dd6b" stroke-width="1.5"/>
  <text x="${(86 + badgeW / 2).toFixed(1)}" y="89" text-anchor="middle" fill="#caffbb" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" font-weight="bold">${escapeXml(badgeText)}</text>

  <text x="86" y="148" fill="#c0c9c1" font-family="DejaVu Sans, Arial, sans-serif" font-size="21">${escapeXml(instLine)}</text>

  ${titleSvg}

  <rect x="86" y="${dividerY}" width="160" height="5" rx="2.5" fill="#79dd6b"/>

  <text x="86" y="${authorY}" fill="#fafbf9" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="bold">${escapeXml(meta.autor)}</text>
  <text x="86" y="${advisorY}" fill="#c0c9c1" font-family="DejaVu Sans, Arial, sans-serif" font-size="19">${escapeXml(`${meta.rotuloOrientador}: ${meta.orientador}`)}</text>

  <line x1="86" y1="538" x2="1128" y2="538" stroke="#414943" stroke-width="1.5"/>
  <text x="86" y="576" fill="#c0c9c1" font-family="DejaVu Sans, Arial, sans-serif" font-size="19">${escapeXml(footerLeft)}</text>
  <text x="1128" y="576" text-anchor="end" fill="#79dd6b" font-family="DejaVu Sans, Arial, sans-serif" font-size="19" font-weight="bold">${escapeXml(metricsRight)}</text>
</svg>`;
}

/**
 * Gera public/og-cover.png (1200x630):
 *   1. Respeita override manual em web/og-cover.png;
 *   2. Renderiza SVG dinâmico via PyMuPDF (fitz), rsvg-convert ou ImageMagick;
 *   3. Cai em fallback limpo para web/og-cover-default.png (ou logo_ifs.png).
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

  // 1. Tentativa via Python + PyMuPDF (fitz) — sem criar arquivos temporários
  const pyCode = [
    'import sys, fitz',
    'data = sys.stdin.buffer.read()',
    'doc = fitz.open(stream=data, filetype="svg")',
    'pix = doc[0].get_pixmap(alpha=False)',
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

  // 4. Fallback estático versionado em web/og-cover-default.png
  const defaultOgPath = path.join(webDir, 'og-cover-default.png');
  if (fs.existsSync(defaultOgPath)) {
    try {
      fs.copyFileSync(defaultOgPath, destPath);
      return { file: 'og-cover.png', source: 'fallback (web/og-cover-default.png)' };
    } catch (e) {}
  }

  return { file: 'logo_ifs.png', source: 'fallback (logo_ifs.png)' };
}

/**
 * Gera metatags Google Scholar / HighWire Press e JSON-LD Thesis (estritamente autoria do TCC).
 */
function buildAcademicSeoBlock(meta, preTextuais, repo, ogImageUrl) {
  const tags = [
    `<meta name="citation_title" content="${escapeHtmlAttr(meta.titulo)}">`,
    `<meta name="citation_author" content="${escapeHtmlAttr(meta.autor)}">`,
    `<meta name="citation_publication_date" content="${escapeHtmlAttr(meta.data)}">`,
    `<meta name="citation_dissertation_institution" content="${escapeHtmlAttr(`${meta.instituicaoNome} – ${meta.campusNome}`)}">`,
    `<meta name="citation_pdf_url" content="${escapeHtmlAttr(`${repo.pagesUrl}main.pdf`)}">`,
    `<meta name="citation_abstract_html_url" content="${escapeHtmlAttr(repo.pagesUrl)}">`,
    `<meta name="citation_language" content="pt-BR">`
  ];
  if (preTextuais.palavrasChave.length > 0) {
    tags.push(`<meta name="citation_keywords" content="${escapeHtmlAttr(preTextuais.palavrasChave.join('; '))}">`);
  }

  const authorSameAs = [meta.autorLattes, meta.autorOrcid, meta.autorSite].filter(Boolean);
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
    ...(meta.orientador ? { advisor: { '@type': 'Person', name: meta.orientador } } : {}),
    ...(meta.coorientador ? { contributor: { '@type': 'Person', name: meta.coorientador } } : {}),
    sourceOrganization: {
      '@type': 'CollegeOrUniversity',
      name: `${meta.instituicaoNome} – ${meta.campusNome}`
    },
    ...(preTextuais.resumo ? { abstract: preTextuais.resumo } : {}),
    ...(preTextuais.palavrasChave.length > 0 ? { keywords: preTextuais.palavrasChave.join(', ') } : {}),
    image: ogImageUrl,
    url: repo.pagesUrl,
    encoding: {
      '@type': 'MediaObject',
      encodingFormat: 'application/pdf',
      contentUrl: `${repo.pagesUrl}main.pdf`
    }
  };

  const safeJsonLd = JSON.stringify(jsonLd).replace(/<\//g, '<\\/');
  tags.push(`<script type="application/ld+json">${safeJsonLd}</script>`);
  return tags.join('\n  ');
}

function buildHeroBadgesHtml(meta) {
  const badges = [
    `<span class="brand-badge">${escapeHtml(`${meta.instituicaoSigla} • ${meta.campusBadge}`)}</span>`,
    `<span class="brand-badge badge-phase">${meta.modotcc === 'projeto' ? 'Projeto de Pesquisa • TCC 1' : 'Trabalho Final • TCC 2'}</span>`
  ];
  if (meta.dataAprovacao) {
    badges.push(`<span class="brand-badge badge-status">${escapeHtml(`Aprovado: ${meta.dataAprovacao}`)}</span>`);
  } else if (meta.defesaStatus) {
    badges.push(`<span class="brand-badge badge-status">${escapeHtml(meta.defesaStatus)}</span>`);
  }
  return badges.join('\n          ');
}

function buildHeroActionsHtml(meta, stats, slides, repo) {
  const actions = [
    `<a href="#leitor" class="btn btn-primary" data-doc-action="mono">Ler Monografia (${stats.pages} págs)</a>`
  ];
  if (slides.hasSlides) {
    actions.push(`<a href="apresentacao.pdf" class="btn btn-secondary" data-doc-action="slides">Ver Slides da Defesa (${slides.pages})</a>`);
  }
  actions.push(
    `<a href="main.pdf" download class="btn btn-secondary" id="heroDownloadBtn">Baixar PDF (${escapeHtml(stats.sizeFormatted)})</a>`,
    `<button type="button" class="btn btn-secondary" id="heroCiteBtn">Citar (ABNT / BibTeX)</button>`,
    `<a href="${escapeHtmlAttr(repo.repoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Repositório GitHub ↗</a>`
  );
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
  const typeLabels = { software: 'Software', demo: 'Demo', dataset: 'Dados', registro: 'INPI', docs: 'Docs', outro: 'Link' };
  const links = meta.artefatos.map(art => {
    const label = typeLabels[art.tipo] || 'Link';
    const icon = ICONS[art.tipo] || ICONS.link;
    return `<a href="${escapeHtmlAttr(art.url)}" target="_blank" rel="noopener noreferrer" class="artifact-pill"><span class="artifact-type">${icon}<span>${escapeHtml(label)}</span></span><span>${escapeHtml(art.rotulo)} ↗</span></a>`;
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
              <pre class="cite-box mono"><code>${escapeHtml(citation.bibtex)}</code></pre>
            </div>
          </div>
        </section>`;
}

function buildBancaSectionHtml(meta) {
  if (!meta.banca || meta.banca.length === 0) return '';
  const cards = meta.banca.map(m => {
    const links = [];
    if (m.lattes) links.push(`<a class="mini-link" href="${escapeHtmlAttr(m.lattes)}" target="_blank" rel="noopener noreferrer" aria-label="Currículo Lattes de ${escapeHtmlAttr(m.nome)}">${ICONS.lattes}<span>Lattes ↗</span></a>`);
    if (m.orcid) links.push(`<a class="mini-link" href="${escapeHtmlAttr(m.orcid)}" target="_blank" rel="noopener noreferrer" aria-label="Perfil ORCID de ${escapeHtmlAttr(m.nome)}">${ICONS.orcid}<span>ORCID ↗</span></a>`);
    if (m.scholar) links.push(`<a class="mini-link" href="${escapeHtmlAttr(m.scholar)}" target="_blank" rel="noopener noreferrer" aria-label="Perfil Google Scholar de ${escapeHtmlAttr(m.nome)}">${ICONS.scholar}<span>Google Scholar ↗</span></a>`);
    return `<div class="member-card">
            <div class="member-top">
              <span class="member-name">${escapeHtml(m.nome)}</span>
              <span class="member-role">${escapeHtml(m.rotuloPapel)}</span>
            </div>
            ${m.instituicao ? `<span class="member-meta">${escapeHtml(m.instituicao)}</span>` : ''}
            ${m.area ? `<span class="member-area">${escapeHtml(m.area)}</span>` : ''}
            ${links.length > 0 ? `<div class="member-links">${links.join('')}</div>` : ''}
          </div>`;
  }).join('\n          ');

  return `<section id="banca" class="sidebar-card" aria-labelledby="heading-banca">
          <div class="card-header">
            <h2 class="sidebar-title" id="heading-banca">Banca Examinadora</h2>
            <span class="count-badge">${meta.banca.length} membro(s)</span>
          </div>
          ${cards}
        </section>`;
}

function buildTocListHtml(toc) {
  if (!toc || toc.length === 0) {
    return `<li class="toc-empty">Sumário indisponível (compile o PDF para extrair <code>main.toc</code>).</li>`;
  }
  return toc.map(item => {
    if (item.type === 'part') {
      return `<li class="toc-part" data-toc-type="part">${escapeHtml(item.title)}</li>`;
    }
    const prefix = item.number ? `${item.number} ` : '';
    const fullLabel = `${prefix}${item.title}`;
    const searchAttr = escapeHtmlAttr(`${fullLabel} p. ${item.page}`);
    return `<li data-toc-type="${escapeHtmlAttr(item.type)}" data-search="${searchAttr}"><a class="toc-item ${escapeHtmlAttr(item.type)}" href="main.pdf#page=${item.page}" data-page="${item.page}"><span>${escapeHtml(fullLabel)}</span><span class="toc-page">p. ${item.page}</span></a></li>`;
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
 * Emite .nojekyll, robots.txt e sitemap.xml em public/ (compatíveis com force_orphan: true no gh-pages).
 */
function writeDiscoveryFiles(outDir, repo, slides, ogResult) {
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf-8');

  const robotsTxt = [
    '# Gerado por Template TCC IFS (LaTeX) — https://github.com/JGustavoCN/template-tcc-ifs-latex',
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${repo.pagesUrl}sitemap.xml`,
    ''
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'robots.txt'), robotsTxt, 'utf-8');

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

  return { robots: 'public/robots.txt', sitemap: 'public/sitemap.xml', urlsCount: urls.length };
}

function buildPortal() {
  console.log('----------------------------------------------------');
  console.log('🚀 Iniciando Geração do Portal Web Acadêmico (v3.0)');
  console.log('----------------------------------------------------');

  const templatePath = path.join(webDir, 'template.html');
  if (!fs.existsSync(templatePath)) {
    console.error(`[ERRO] Arquivo modelo não encontrado em: ${templatePath}`);
    process.exit(1);
  }

  // 1. Extração 100% real a partir de src/metadados.tex + pre-textuais.tex + build/
  const meta = parseMainTex();
  const preTextuais = parsePreTextuais(meta.modotcc);
  const config = parseConfigTex();
  const toc = parseToc();
  const stats = parsePdfStats();
  const slides = parseSlidesStats();
  const refs = parseReferencesStats();
  const words = countProjectWords(rootDir);
  const repo = getRepoMetadata();
  const citation = generateCitationData(meta, stats, repo);

  const portalData = {
    meta,
    preTextuais,
    config,
    toc,
    stats: {
      pages: stats.pages,
      sizeBytes: stats.sizeBytes,
      sizeFormatted: stats.sizeFormatted
    },
    slides: {
      hasSlides: slides.hasSlides,
      pages: slides.pages,
      sizeBytes: slides.sizeBytes,
      sizeFormatted: slides.sizeFormatted
    },
    refs,
    words,
    repo,
    citation
  };

  // 2. Preparação do diretório de saída (public/)
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const logoTemplatePath = path.join(assetsDir, 'logo-template.svg');
  const legacyLogoSvgPath = path.join(rootDir, 'logo.svg');
  const resolvedLogoSvg = fs.existsSync(logoTemplatePath) ? logoTemplatePath : legacyLogoSvgPath;
  if (fs.existsSync(resolvedLogoSvg)) {
    try { fs.copyFileSync(resolvedLogoSvg, path.join(outputDir, 'logo.svg')); } catch (e) {}
  }

  const logoIfsPath = path.join(srcDir, 'logo_ifs.png');
  if (fs.existsSync(logoIfsPath)) {
    try { fs.copyFileSync(logoIfsPath, path.join(outputDir, 'logo_ifs.png')); } catch (e) {}
  }

  const faviconPath = path.join(webDir, 'favicon.png');
  if (fs.existsSync(faviconPath)) {
    try { fs.copyFileSync(faviconPath, path.join(outputDir, 'favicon.png')); } catch (e) {}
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

  // 3. Emissão dos arquivos de descoberta técnica (robots.txt, sitemap.xml, .nojekyll)
  const discovery = writeDiscoveryFiles(outputDir, repo, slides, ogResult);

  // 4. Renderização do HTML estático (SSR completo + dados estruturados)
  let templateHtml = fs.readFileSync(templatePath, 'utf-8');
  const academicSeo = buildAcademicSeoBlock(meta, preTextuais, repo, ogImageUrl);

  const badgeLabel = `${meta.instituicaoSigla} • ${meta.campusBadge}`;
  const faseLabel = meta.modotcc === 'projeto' ? 'Projeto (TCC 1)' : 'Trabalho Final (TCC 2)';
  const navBancaLink = meta.banca.length > 0 ? '<a href="#banca">Banca</a>' : '';
  const coorientadorHtml = meta.coorientador
    ? `<span><strong>${escapeHtml(meta.rotuloCoorientador)}:</strong> ${escapeHtml(meta.coorientador)}</span>`
    : '';
  const slidesMetricPill = slides.hasSlides
    ? `<li class="metric-pill"><strong>${slides.pages}</strong> slides de defesa</li>`
    : '';

  const tocNavigableCount = toc.filter(it => it.type !== 'part').length;
  const tocCountLabel = toc.length > 0 ? `${tocNavigableCount} tópico(s)` : 'Sem tópicos';

  const heroBadgesHtml = buildHeroBadgesHtml(meta);
  const authorLinksHtml = buildAuthorLinksHtml(meta);
  const heroActionsHtml = buildHeroActionsHtml(meta, stats, slides, repo);
  const artifactsBarHtml = buildArtifactsBarHtml(meta);
  const resumoSectionHtml = buildResumoSectionHtml(preTextuais);
  const viewerSwitcherHtml = buildViewerSwitcherHtml(stats, slides);
  const mobileSlidesBtnHtml = buildMobileSlidesBtnHtml(slides);
  const citationSectionHtml = buildCitationSectionHtml(citation);
  const bancaSectionHtml = buildBancaSectionHtml(meta);
  const tocListHtml = buildTocListHtml(toc);
  const citeAbntHtml = escapeHtml(citation.abnt);

  templateHtml = templateHtml
    .replace('<!-- {{ACADEMIC_SEO_META}} -->', () => academicSeo)
    .replace('<!-- {{NAV_BANCA_LINK}} -->', () => navBancaLink)
    .replace('<!-- {{SSR_HERO_BADGES}} -->', () => heroBadgesHtml)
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

  const safePayload = JSON.stringify(portalData).replace(/<\//g, '<\\/');
  const jsonPayload = `<script id="tcc-portal-data" type="application/json">${safePayload}</script>`;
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
  console.log(`     🖼️  OG Cover:     ${ogResult.file} (${ogResult.source})`);
  console.log(`     🕷️  Descoberta:   robots.txt + sitemap.xml (${discovery.urlsCount} URLs) + .nojekyll`);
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
  wrapTextLines,
  resolveCnameInfo,
  buildAcademicSeoBlock,
  writeDiscoveryFiles,
  buildViewerSwitcherHtml,
  parseSlidesStats,
  getRepoMetadata,
  buildPortal
};
