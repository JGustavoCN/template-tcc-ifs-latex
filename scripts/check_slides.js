#!/usr/bin/env node
/**
 * check_slides.js - Auditor específico para apresentações Beamer (16:9).
 *
 * 100% Node.js nativo + utilitários já existentes no repositório (latexmk e scripts/preview_page.js).
 * Funciona de forma genérica para qualquer TCC estruturado com slides/apresentacao.tex.
 *
 * Uso:
 *   node scripts/check_slides.js
 *   node scripts/check_slides.js --json
 *   node scripts/check_slides.js --no-build
 *   node scripts/check_slides.js --strict
 *   node scripts/check_slides.js --roteiro
 *   node scripts/check_slides.js --roteiro=slides/build/meu-roteiro.md
 *   node scripts/check_slides.js --preview --dpi=150
 *   node scripts/check_slides.js --help
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const isColor = process.stdout.isTTY && !process.env.NO_COLOR && !process.argv.includes('--no-color');
const C = {
  reset: isColor ? '\x1b[0m' : '',
  bold: isColor ? '\x1b[1m' : '',
  green: isColor ? '\x1b[32m' : '',
  yellow: isColor ? '\x1b[33m' : '',
  red: isColor ? '\x1b[31m' : '',
  blue: isColor ? '\x1b[34m' : '',
  cyan: isColor ? '\x1b[36m' : '',
  gray: isColor ? '\x1b[90m' : ''
};

const HUMAN_VERIFICATION_CHECKLIST = [
  'Testar o clique real em eventuais links/vídeos dentro do leitor PDF da máquina da banca.',
  'Revisar a projeção em tela cheia 16:9 (contraste, margens e legibilidade de gráficos/tabelas à distância).',
  'Manter cópia local dos vídeos e capturas estáticas fora do PDF como Plano B offline.'
];

function parseArgs(argv = process.argv.slice(2)) {
  let dpi = 150;
  let roteiro = false;
  let roteiroPath = 'slides/build/roteiro-fala.md';
  for (const arg of argv) {
    if (arg.startsWith('--dpi=')) {
      dpi = Math.max(72, Math.min(300, parseInt(arg.slice(6), 10) || 150));
    } else if (arg === '--roteiro') {
      roteiro = true;
    } else if (arg.startsWith('--roteiro=')) {
      roteiro = true;
      const custom = arg.slice(10).trim();
      if (custom) roteiroPath = custom;
    }
  }
  return {
    json: argv.includes('--json'),
    noBuild: argv.includes('--no-build'),
    strict: argv.includes('--strict'),
    preview: argv.includes('--preview'),
    roteiro,
    roteiroPath,
    dpi,
    help: argv.includes('--help') || argv.includes('-h')
  };
}

function printHelp() {
  console.log(`
Uso: node scripts/check_slides.js [opcoes]

Audita a apresentacao Beamer em slides/apresentacao.tex (compilacao, logs, ativos,
links internos/videos, metadados compartilhados, rastreabilidade de \\slidefonte e
extracao do roteiro de fala a partir de \\note{...}).

Opcoes:
  --json            Emite relatorio estruturado em JSON (ideal para IAs e CI)
  --no-build        Audita o ultimo log existente sem disparar latexmk
  --strict          Trata Overfull/Underfull, avisos acionaveis e divergencias de metadados como erro (exit 1)
  --roteiro         Gera roteiro de fala em slides/build/roteiro-fala.md a partir de \\note{...}
  --roteiro=<arq>   Gera o roteiro de fala no caminho informado
  --preview         Renderiza paginas recomendadas via scripts/preview_page.js em slides/build/previews/
  --dpi=<N>         Resolucao das previas PNG com --preview (padrao: 150, faixa: 72-300)
  --help, -h        Exibe esta ajuda
`);
}

function stripLatexCommentsPreserveLines(content) {
  return String(content || '')
    .split(/\r?\n/)
    .map(line => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '%') {
          let bs = 0;
          let j = i - 1;
          while (j >= 0 && line[j] === '\\') { bs++; j--; }
          if (bs % 2 === 0) return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
}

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

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function decodeLatexAccents(str) {
  if (!str) return '';
  return str
    .replace(/\\c\{c\}/gi, m => (m[3] === 'C' ? 'Ç' : 'ç'))
    .replace(/\\\^[eE]/g, m => (m[2] === 'E' ? 'Ê' : 'ê'))
    .replace(/\\\^\{([eE])\}/g, (_, p) => (p === 'E' ? 'Ê' : 'ê'))
    .replace(/\\\^[aA]/g, m => (m[2] === 'A' ? 'Â' : 'â'))
    .replace(/\\\^\{([aA])\}/g, (_, p) => (p === 'A' ? 'Â' : 'â'))
    .replace(/\\\^[oO]/g, m => (m[2] === 'O' ? 'Ô' : 'ô'))
    .replace(/\\\^\{([oO])\}/g, (_, p) => (p === 'O' ? 'Ô' : 'ô'))
    .replace(/\\'([aAeEiIoOuU])/g, (_, p) => ({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' }[p] || p))
    .replace(/\\'\{([aAeEiIoOuU])\}/g, (_, p) => ({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' }[p] || p))
    .replace(/\\`([aAeEiIoOuU])/g, (_, p) => ({ a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù', A: 'À', E: 'È', I: 'Ì', O: 'Ò', U: 'Ù' }[p] || p))
    .replace(/\\`\{([aAeEiIoOuU])\}/g, (_, p) => ({ a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù', A: 'À', E: 'È', I: 'Ì', O: 'Ò', U: 'Ù' }[p] || p))
    .replace(/\\~([aAoOnN])/g, (_, p) => ({ a: 'ã', o: 'õ', n: 'ñ', A: 'Ã', O: 'Õ', N: 'Ñ' }[p] || p))
    .replace(/\\~\{([aAoOnN])\}/g, (_, p) => ({ a: 'ã', o: 'õ', n: 'ñ', A: 'Ã', O: 'Õ', N: 'Ñ' }[p] || p));
}

function normalizeMetadataText(raw) {
  if (!raw) return '';
  return decodeLatexAccents(stripLatexCommentsPreserveLines(raw))
    .replace(/\\textordmasculine\b/g, 'º')
    .replace(/\\textordfeminine\b/g, 'ª')
    .replace(/\\par\b/g, ' ')
    .replace(/\\\\(?:\[[^\]]*\])?/g, ' ')
    .replace(/\\(?:textbf|textit|emph|textsc|texttt|underline|normalfont|footnotesize|scriptsize|small|large)\b/g, ' ')
    .replace(/\\(?:ifstitulo|ifsautor|ifsorientador)\b/g, m => m)
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/~/g, ' ')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractLatexMacro(textWithoutComments, macroName, { allowOptional = false } = {}) {
  const opt = allowOptional ? '(?:\\s*\\[[^\\]]*\\])?' : '';
  const re = new RegExp('\\\\' + macroName + opt + '\\s*\\{', 'g');
  const matches = [];
  let m;
  while ((m = re.exec(textWithoutComments)) !== null) {
    const openIdx = m.index + m[0].length - 1;
    const grp = readBalancedGroup(textWithoutComments, openIdx);
    if (grp) {
      matches.push({
        content: grp.content,
        line: lineNumberAt(textWithoutComments, m.index),
        endIndex: grp.endIndex
      });
    }
  }
  return matches;
}

function collectSlidesInputFiles(rootDir, slidesDir) {
  const files = [
    path.join(slidesDir, 'apresentacao.tex'),
    path.join(slidesDir, 'tema-ifs.sty'),
    path.join(rootDir, 'src', 'metadados.tex'),
    path.join(rootDir, 'src', 'referencias.bib')
  ].filter(f => fs.existsSync(f));

  const fdbPath = path.join(slidesDir, 'build', 'apresentacao.fdb_latexmk');
  if (fs.existsSync(fdbPath)) {
    try {
      const fdb = fs.readFileSync(fdbPath, 'utf-8');
      const re = /^\s+"([^"]+)"\s+\d+/gm;
      let m;
      while ((m = re.exec(fdb)) !== null) {
        const entry = m[1];
        if (path.isAbsolute(entry) || /^build[/\\]/i.test(entry)) continue;
        const full = path.resolve(slidesDir, entry);
        if (fs.existsSync(full)) files.push(full);
      }
    } catch (e) {}
  }

  return [...new Set(files)];
}

function ensureFreshSlidesBuild(rootDir, options) {
  const slidesDir = path.join(rootDir, 'slides');
  const buildDir = path.join(slidesDir, 'build');
  const logPath = path.join(buildDir, 'apresentacao.log');
  const pdfPath = path.join(buildDir, 'apresentacao.pdf');
  const runXmlPath = path.join(buildDir, 'apresentacao.run.xml');

  if (options.noBuild) return { autoBuilt: false, reason: null, buildOk: fs.existsSync(logPath) };

  let reason = null;
  if (!fs.existsSync(logPath) || !fs.existsSync(pdfPath)) {
    reason = 'arquivos de build ausentes em slides/build/';
  } else {
    const logMtime = fs.statSync(logPath).mtimeMs;
    const inputs = collectSlidesInputFiles(rootDir, slidesDir);
    for (const inp of inputs) {
      try {
        if (fs.statSync(inp).mtimeMs > logMtime + 1500) {
          reason = `arquivo alterado após último build (${path.relative(rootDir, inp).replace(/\\/g, '/')})`;
          break;
        }
      } catch (e) {}
    }
    if (!reason && fs.existsSync(runXmlPath)) {
      try {
        if (/active="1"/.test(fs.readFileSync(runXmlPath, 'utf-8'))) {
          reason = 'compilação anterior não convergiu (apresentacao.run.xml ativo)';
        }
      } catch (e) {}
    }
  }

  if (!reason) return { autoBuilt: false, reason: null, buildOk: true };

  const probe = spawnSync('latexmk', ['--version'], { cwd: rootDir, stdio: 'pipe', encoding: 'utf-8' });
  if (probe.error) {
    return { autoBuilt: false, reason, buildOk: fs.existsSync(logPath), compilerMissing: true };
  }

  if (!options.json) {
    console.log(`\n${C.cyan}⚙️  Auto-build dos slides acionado:${C.reset} ${reason}`);
    console.log(`${C.gray}   Executando latexmk -outdir=build -cd slides/apresentacao.tex...${C.reset}`);
  }

  const res = spawnSync(
    'latexmk',
    ['-pdf', '-silent', '-interaction=nonstopmode', '-outdir=build', '-cd', path.join('slides', 'apresentacao.tex')],
    {
      cwd: rootDir,
      env: { ...process.env, max_print_line: '10000' },
      stdio: 'pipe',
      encoding: 'utf-8',
      timeout: 180000
    }
  );

  return {
    autoBuilt: true,
    reason,
    buildOk: !res.error && res.status === 0,
    exitCode: res.status
  };
}

function classifyWarning(pkg, message) {
  const full = `${pkg ? `Package ${pkg} Warning` : 'LaTeX Warning'}: ${message}`;
  if (pkg === 'babel' && /Name ['`]?brazil['`]? is deprecated/i.test(message)) {
    return { code: 'BABEL_BRAZIL_DEPRECATED', known: true, pkg, message: full, hint: 'Troque [brazil] por [brazilian] na chamada do babel.' };
  }
  if (pkg === 'hyperref' && /Token not allowed in a PDF string/i.test(message)) {
    return { code: 'HYPERREF_PDF_STRING', known: true, pkg, message: full, hint: 'Use \\texorpdfstring{...}{...} nos metadados passados ao Beamer/hyperref.' };
  }
  if (pkg === 'biblatex' && /Ignoring mapping ['`]?brazilian-abnt['`]?/i.test(message)) {
    return { code: 'BIBLATEX_ABNT_MAPPING', known: true, pkg, message: full, hint: 'Aviso informativo padrão do biblatex-abnt.' };
  }
  return { code: pkg ? `PKG_${pkg.toUpperCase()}_WARNING` : 'LATEX_WARNING', known: false, pkg: pkg || 'latex', message: full };
}

function extractPageMarkersFromLine(line) {
  const pages = [];
  // Marcadores de shipout do pdflatex: ex. "[1{...}]", "[2]", "[11]" — exclui datas "[2026/...]" e "[10pt]"
  const re = /\[(\d{1,4})(?=\s*(?:\{|\]|<|$))/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    const num = parseInt(m[1], 10);
    if (num >= 1 && num <= 500) {
      const prevChar = m.index > 0 ? line[m.index - 1] : '';
      if (prevChar === '\\' || prevChar === '=') continue;
      const before = line.slice(Math.max(0, m.index - 20), m.index);
      if (/\b(?:line|lines|page|version|rev)\s*$/i.test(before)) continue;
      pages.push(num);
    }
  }
  return pages;
}

/**
 * Analisa slides/build/apresentacao.log cobrindo TODAS as variantes de Overfull/Underfull,
 * erros fatais, citações/referências indefinidas e separação de avisos conhecidos vs. acionáveis.
 */
function parseSlidesLog(logContent, blgContent = '') {
  const lines = String(logContent || '').split(/\r?\n/);
  let currentPage = 0;

  const result = {
    pages: null,
    compilationErrors: [],
    boxIssues: [],
    overfullHbox: [],
    underfullHbox: [],
    overfullVbox: [],
    underfullVbox: [],
    undefinedCitations: [],
    undefinedReferences: [],
    knownStructuralWarnings: [],
    actionableWarnings: []
  };

  const seenKnown = new Set();
  const seenActionable = new Set();
  const seenMissingCit = new Set();
  const seenMissingRef = new Set();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Erros fatais
    if (/^!\s+/.test(line)) {
      const detail = (lines[i + 1] || '').trim();
      result.compilationErrors.push({ line: i + 1, message: line.trim(), detail });
      continue;
    }
    if (/Emergency stop\.|Fatal error occurred/i.test(line)) {
      result.compilationErrors.push({ line: i + 1, message: line.trim(), detail: '' });
      continue;
    }

    // Overfull / Underfull (\hbox e \vbox)
    const boxMatch = line.match(/^(Overfull|Underfull)\s+\\(hbox|vbox)\s+\(([^)]+)\)(.*)$/);
    if (boxMatch) {
      const sevWord = boxMatch[1];
      const boxType = boxMatch[2];
      const metricStr = boxMatch[3];
      const rest = boxMatch[4] || '';
      const combined = `${line} ${lines[i + 1] || ''}`;

      let lineStart = null;
      let lineEnd = null;
      const paraLines = rest.match(/at lines?\s+(\d+)(?:--(\d+))?/i) || combined.match(/at lines?\s+(\d+)(?:--(\d+))?/i);
      const detectedLine = rest.match(/detected at line\s+(\d+)/i);
      if (detectedLine) {
        lineStart = parseInt(detectedLine[1], 10);
        lineEnd = lineStart;
      } else if (paraLines) {
        lineStart = parseInt(paraLines[1], 10);
        lineEnd = paraLines[2] ? parseInt(paraLines[2], 10) : lineStart;
      }

      const explicitPageMatch = rest.match(/\[(\d+)\]\s*$/) || (lines[i + 1] || '').match(/^\s*\[(\d+)\]\s*$/);
      const page = explicitPageMatch ? parseInt(explicitPageMatch[1], 10) : (currentPage > 0 ? currentPage + 1 : null);

      const amountMatch = metricStr.match(/([\d.]+)\s*pt\s+too\s+(wide|high)/i);
      const badnessMatch = metricStr.match(/badness\s+(\d+)/i);
      const kind = `${sevWord.toLowerCase()}${boxType === 'hbox' ? 'Hbox' : 'Vbox'}`;

      const item = {
        kind,
        severity: sevWord.toLowerCase(),
        box: boxType,
        metric: metricStr.trim(),
        amountPt: amountMatch ? parseFloat(amountMatch[1]) : null,
        badness: badnessMatch ? parseInt(badnessMatch[1], 10) : null,
        page,
        lineStart,
        lineEnd,
        raw: line.trim()
      };
      result.boxIssues.push(item);
      result[kind].push(item);
      continue;
    }

    // Citações e referências indefinidas
    const citMatch = line.match(/Citation [`']([^'`]+)['`].*undefined/i);
    if (citMatch && !seenMissingCit.has(citMatch[1])) {
      seenMissingCit.add(citMatch[1]);
      result.undefinedCitations.push({ key: citMatch[1], raw: line.trim() });
    }
    const refMatch = line.match(/Reference [`']([^'`]+)['`].*undefined/i);
    if (refMatch && !seenMissingRef.has(refMatch[1])) {
      seenMissingRef.add(refMatch[1]);
      result.undefinedReferences.push({ label: refMatch[1], raw: line.trim() });
    }

    // Avisos LaTeX / Package
    const warnMatch = line.match(/^(?:Package\s+([^\s]+)\s+Warning|LaTeX\s+(?:Font\s+)?Warning):\s*(.*)$/);
    if (warnMatch) {
      const pkg = warnMatch[1] || null;
      let msg = warnMatch[2].trim();
      const contRe = pkg ? new RegExp(`^\\(${pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s+(.*)$`) : /^\s{4,}(.*)$/;
      let j = i + 1;
      while (j < lines.length && j <= i + 6) {
        const cm = lines[j].match(contRe);
        if (!cm) break;
        msg += ' ' + cm[1].trim();
        j++;
      }
      if (/Citation [`'][^'`]+['`].*undefined|Reference [`'][^'`]+['`].*undefined|There were undefined references/i.test(msg)) {
        i = j - 1;
        continue;
      }
      const classified = classifyWarning(pkg, msg);
      if (classified.known) {
        if (!seenKnown.has(classified.code)) {
          seenKnown.add(classified.code);
          result.knownStructuralWarnings.push(classified);
        }
      } else {
        const key = `${classified.pkg}:${msg.slice(0, 80)}`;
        if (!seenActionable.has(key)) {
          seenActionable.add(key);
          result.actionableWarnings.push(classified);
        }
      }
      i = j - 1;
      continue;
    }

    // Atualiza página atual (shipout) após processar o conteúdo da linha
    const pageMarkers = extractPageMarkersFromLine(line);
    if (pageMarkers.length > 0 && !/^(?:Package|Class|File|Document Class|\(|\*)/.test(line.trim())) {
      const last = pageMarkers[pageMarkers.length - 1];
      if (last === currentPage + 1 || (currentPage === 0 && last === 1)) {
        currentPage = last;
      }
    }
  }

  // Checa .blg (Biber) se fornecido
  if (blgContent) {
    const blgRe = /I didn't find a database entry for '([^']+)'/gi;
    let bm;
    while ((bm = blgRe.exec(blgContent)) !== null) {
      if (!seenMissingCit.has(bm[1])) {
        seenMissingCit.add(bm[1]);
        result.undefinedCitations.push({ key: bm[1], raw: `biber: I didn't find a database entry for '${bm[1]}'` });
      }
    }
  }

  const outMatch = String(logContent || '').match(/Output written on [\s\S]*?\([\s\r\n]*(\d+)\s+pages?/i);
  if (outMatch) result.pages = parseInt(outMatch[1], 10);

  return result;
}

function resolveGraphicsPaths(cleanTex, slidesDir) {
  const paths = [slidesDir];
  const gpMatches = extractLatexMacro(cleanTex, 'graphicspath');
  for (const gp of gpMatches) {
    const innerRe = /\{([^}]+)\}/g;
    let im;
    while ((im = innerRe.exec(gp.content)) !== null) {
      const rel = im[1].trim();
      if (rel) paths.push(path.resolve(slidesDir, rel));
    }
  }
  return [...new Set(paths)];
}

function resolveImageFile(target, searchPaths) {
  if (!target || target.includes('#') || target.includes('\\')) return null;
  const exts = path.extname(target) ? [''] : ['', '.pdf', '.png', '.jpg', '.jpeg'];
  for (const base of searchPaths) {
    for (const ext of exts) {
      const candidate = path.resolve(base, target + ext);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return null;
}

/**
 * Audita ativos (\includegraphics, vídeos run:/macros), links internos (\hyperlink/\hypertarget),
 * ações /Launch no PDF e contagem de quadros (principais vs. backups).
 */
function auditSlidesSource(texContent, { slidesDir, rootDir, temaStyContent = '', auxContent = '', pdfBuffer = null }) {
  const cleanTex = stripLatexCommentsPreserveLines(texContent);
  const cleanSty = stripLatexCommentsPreserveLines(temaStyContent);
  const searchPaths = resolveGraphicsPaths(cleanTex, slidesDir);

  // 1. Figuras (\includegraphics)
  const images = { found: [], missing: [] };
  const incMatches = extractLatexMacro(cleanTex, 'includegraphics\\*?', { allowOptional: true });
  for (const inc of incMatches) {
    const target = inc.content.trim();
    if (!target || /#1/.test(target)) continue;
    const resolved = resolveImageFile(target, searchPaths);
    if (resolved) {
      images.found.push({ target, line: inc.line, resolved: path.relative(rootDir, resolved).replace(/\\/g, '/') });
    } else {
      images.missing.push({ target, line: inc.line });
    }
  }

  // 2. Vídeos locais (run:... e macros como \demoVideoTarget)
  const videoMacros = new Map();
  const cmdRe = /\\(?:newcommand|renewcommand|providecommand)\*?\s*\{\\([a-zA-Z@]+)\}\s*\{([^}]*)\}/g;
  let cm;
  while ((cm = cmdRe.exec(cleanTex)) !== null) {
    const name = cm[1];
    const val = cm[2].trim();
    if (/^run:/i.test(val) || /video/i.test(name)) {
      videoMacros.set(`\\${name}`, { name: `\\${name}`, value: val, line: lineNumberAt(cleanTex, cm.index) });
    }
  }
  const defRe = /\\def\s*\\([a-zA-Z@]+)\s*\{([^}]*)\}/g;
  while ((cm = defRe.exec(cleanTex)) !== null) {
    const name = cm[1];
    const val = cm[2].trim();
    if (/^run:/i.test(val) || /video/i.test(name)) {
      videoMacros.set(`\\${name}`, { name: `\\${name}`, value: val, line: lineNumberAt(cleanTex, cm.index) });
    }
  }

  const videoRefs = [];
  const hrefMatches = extractLatexMacro(cleanTex, 'href');
  for (const hm of hrefMatches) {
    const rawTarget = hm.content.trim();
    if (/^run:/i.test(rawTarget)) {
      videoRefs.push({ raw: rawTarget, line: hm.line, viaMacro: null });
    } else if (videoMacros.has(rawTarget)) {
      const m = videoMacros.get(rawTarget);
      videoRefs.push({ raw: m.value, line: hm.line, viaMacro: m.name });
    }
  }
  const urlMatches = extractLatexMacro(cleanTex, 'url');
  for (const um of urlMatches) {
    const rawTarget = um.content.trim();
    if (/^run:/i.test(rawTarget)) {
      videoRefs.push({ raw: rawTarget, line: um.line, viaMacro: null });
    }
  }
  // Inclui macros declaradas com run: mesmo que não referenciadas diretamente por \href
  for (const m of videoMacros.values()) {
    if (/^run:/i.test(m.value) && !videoRefs.some(r => r.viaMacro === m.name)) {
      videoRefs.push({ raw: m.value, line: m.line, viaMacro: m.name, unused: true });
    }
  }

  const videos = {
    found: [],
    missing: [],
    launchActionsCount: 0,
    launchActionMissing: false
  };
  const buildDir = path.join(slidesDir, 'build');
  for (const vr of videoRefs) {
    const filePart = vr.raw.replace(/^run:/i, '').trim();
    if (!filePart) continue;
    const candidates = [
      path.resolve(buildDir, filePart),
      path.resolve(slidesDir, filePart),
      path.resolve(rootDir, filePart)
    ];
    const hit = candidates.find(c => fs.existsSync(c) && fs.statSync(c).isFile());
    if (hit) {
      videos.found.push({ target: vr.raw, line: vr.line, viaMacro: vr.viaMacro, resolved: path.relative(rootDir, hit).replace(/\\/g, '/') });
    } else {
      videos.missing.push({ target: vr.raw, line: vr.line, viaMacro: vr.viaMacro });
    }
  }

  const activeRunRefs = videoRefs.filter(v => /^run:/i.test(v.raw) && !v.unused);
  if (pdfBuffer) {
    const latin = pdfBuffer.toString('latin1');
    const launchMatches = latin.match(/\/S\s*\/Launch(?![a-zA-Z])/g);
    videos.launchActionsCount = launchMatches ? launchMatches.length : 0;
    if (activeRunRefs.length > 0 && videos.launchActionsCount === 0) {
      videos.launchActionMissing = true;
    }
  }

  // 3. Hyperlinks internos (\hyperlink <-> \hypertarget)
  const targets = new Set();
  for (const ht of extractLatexMacro(cleanTex, 'hypertarget')) {
    const id = ht.content.trim();
    if (id) targets.add(id);
  }
  // Alvos fornecidos por macros de tema efetivamente invocadas (ex.: \ifsslideencerramento -> fim)
  if (/\\ifsslideencerramento\b/.test(cleanTex)) {
    const macroBlock = cleanSty.match(/\\newcommand\{\\ifsslideencerramento\}[\s\S]*?\n\}/);
    const searchTarget = macroBlock ? macroBlock[0] : cleanSty;
    for (const ht of extractLatexMacro(searchTarget, 'hypertarget')) {
      const id = ht.content.trim();
      if (id) targets.add(id);
    }
  }

  const hyperlinks = { total: 0, targetsCount: targets.size, broken: [] };
  for (const hl of extractLatexMacro(cleanTex, 'hyperlink')) {
    const id = hl.content.trim();
    hyperlinks.total++;
    if (!targets.has(id)) {
      hyperlinks.broken.push({ target: id, line: hl.line });
    }
  }
  for (const navMacro of ['ifsnavbutton', 'ifsreturnbutton']) {
    for (const hl of extractLatexMacro(cleanTex, navMacro)) {
      const id = hl.content.trim();
      hyperlinks.total++;
      if (!targets.has(id)) {
        hyperlinks.broken.push({ target: id, line: hl.line, viaMacro: `\\${navMacro}` });
      }
    }
  }

  // 4. Contagem de quadros principais vs. referências vs. backups e detecção de quadros vazios
  const tokenRe = /\\backupbegin\b|\\refsbegin\b|\\backupend\b|\\begin\{frame\}|\\ifsslideencerramento\b/g;
  let inBackup = false;
  let inRefs = false;
  let mainFrames = 0;
  let backupFrames = 0;
  let refFrames = 0;
  let tm;
  while ((tm = tokenRe.exec(cleanTex)) !== null) {
    const tok = tm[0];
    if (tok === '\\backupbegin') { inBackup = true; inRefs = false; }
    else if (tok === '\\refsbegin') { inRefs = true; }
    else if (tok === '\\backupend') { inBackup = false; inRefs = false; }
    else if (tok === '\\begin{frame}' || tok === '\\ifsslideencerramento') {
      if (inBackup && inRefs) refFrames++;
      else if (inBackup) backupFrames++;
      else mainFrames++;
    }
  }

  // Detecta quadros vazios (\begin{frame}...\end{frame} sem conteúdo textual, visual, diagrama ou macro)
  const emptyFrames = [];
  const stripMacroWithGroups = (input, macroName, groupCount) => {
    let out = input;
    const re = new RegExp('\\\\' + macroName + '\\*?\\s*(?=\\{|\\[)', 'g');
    let safety = 0;
    let match;
    while ((match = re.exec(out)) !== null && safety < 200) {
      safety++;
      let cursor = match.index + match[0].length;
      // Consome eventual argumento opcional [...]
      while (cursor < out.length && /\s/.test(out[cursor])) cursor++;
      if (out[cursor] === '[') {
        let bDepth = 1;
        cursor++;
        while (cursor < out.length && bDepth > 0) {
          if (out[cursor] === '\\') { cursor += 2; continue; }
          if (out[cursor] === '[') bDepth++;
          else if (out[cursor] === ']') bDepth--;
          cursor++;
        }
      }
      let consumedAll = true;
      for (let g = 0; g < groupCount; g++) {
        while (cursor < out.length && /\s/.test(out[cursor])) cursor++;
        if (out[cursor] !== '{') { consumedAll = false; break; }
        const grp = readBalancedGroup(out, cursor);
        if (!grp) { consumedAll = false; break; }
        cursor = grp.endIndex;
      }
      if (consumedAll) {
        out = out.slice(0, match.index) + out.slice(cursor);
        re.lastIndex = match.index;
      } else {
        re.lastIndex = match.index + 1;
      }
    }
    return out;
  };

  const frameStartRe = /\\begin\{frame\}/g;
  let fm;
  let frameIndex = 0;
  while ((fm = frameStartRe.exec(cleanTex)) !== null) {
    const endIdx = cleanTex.indexOf('\\end{frame}', fm.index + fm[0].length);
    if (endIdx === -1) break;
    frameIndex++;
    const line = lineNumberAt(cleanTex, fm.index);
    let cursor = fm.index + fm[0].length;
    // Pula overlay spec <...> e opções [...]
    while (cursor < endIdx && /\s/.test(cleanTex[cursor])) cursor++;
    if (cleanTex[cursor] === '<') {
      const closeAng = cleanTex.indexOf('>', cursor);
      if (closeAng !== -1 && closeAng < endIdx) cursor = closeAng + 1;
    }
    while (cursor < endIdx && /\s/.test(cleanTex[cursor])) cursor++;
    if (cleanTex[cursor] === '[') {
      let bDepth = 1;
      cursor++;
      while (cursor < endIdx && bDepth > 0) {
        if (cleanTex[cursor] === '\\') { cursor += 2; continue; }
        if (cleanTex[cursor] === '[') bDepth++;
        else if (cleanTex[cursor] === ']') bDepth--;
        cursor++;
      }
    }
    // Extrai título e subtítulo da assinatura \begin{frame}{Título}{Subtítulo}
    let title = '';
    for (let argIdx = 0; argIdx < 2; argIdx++) {
      while (cursor < endIdx && /\s/.test(cleanTex[cursor])) cursor++;
      if (cleanTex[cursor] === '{') {
        const grp = readBalancedGroup(cleanTex, cursor);
        if (grp && grp.endIndex <= endIdx) {
          if (argIdx === 0) title = normalizeMetadataText(grp.content);
          cursor = grp.endIndex;
        } else {
          break;
        }
      } else {
        break;
      }
    }

    let body = cleanTex.slice(cursor, endIdx);
    body = stripMacroWithGroups(body, 'framesubtitle', 1);
    body = stripMacroWithGroups(body, 'frametitle', 1);
    body = stripMacroWithGroups(body, 'hypertarget', 2);
    body = stripMacroWithGroups(body, 'label', 1);
    body = stripMacroWithGroups(body, 'note', 1);
    body = stripMacroWithGroups(body, 'vspace', 1);
    body = stripMacroWithGroups(body, 'hspace', 1);
    body = body
      .replace(/\\(?:vfill|hfill|centering|raggedright|raggedleft|noindent|par|small|scriptsize|footnotesize|tiny|normalsize|large|Large|LARGE|bfseries|mdseries|itshape|normalfont|allowbreak|medskip|bigskip|smallskip)\b/g, ' ')
      .replace(/\\\\(?:\[[^\]]*\])?/g, ' ')
      .replace(/[~{}\s]+/g, '');

    if (body.length === 0) {
      emptyFrames.push({ frameIndex, line, title: title || '(sem título)' });
    }
    frameStartRe.lastIndex = endIdx + '\\end{frame}'.length;
  }

  let auxMainFrames = null;
  if (auxContent) {
    const m = auxContent.match(/\\gdef\s*\\ifsmainframenumber\{(\d+)\}/);
    if (m) auxMainFrames = parseInt(m[1], 10);
  }

  return {
    images,
    videos,
    hyperlinks,
    frames: {
      mainFrames,
      backupFrames,
      refFrames,
      totalEstimated: mainFrames + backupFrames + refFrames,
      auxMainFrames,
      emptyFrames
    }
  };
}

/**
 * Audita sincronia entre metadados dos slides e src/metadados.tex
 * (sem confundir ano de entrega \data com \dataaprovacao).
 */
function auditSharedMetadata(texContent, metaTexContent) {
  const cleanTex = stripLatexCommentsPreserveLines(texContent);
  const cleanMeta = stripLatexCommentsPreserveLines(metaTexContent || '');

  const usesSharedMetadata = /\\carregarmetadadostcc\s*\{/.test(cleanTex);
  const manualOverrides = [];
  for (const name of ['title', 'author', 'institute', 'date', 'setifsfootline']) {
    const found = extractLatexMacro(cleanTex, name, { allowOptional: name !== 'setifsfootline' });
    if (found.length > 0) {
      manualOverrides.push({ macro: `\\${name}`, line: found[0].line, value: normalizeMetadataText(found[0].content) });
    }
  }

  const divergences = [];
  const metaPairs = [
    { slideMacro: 'title', metaMacro: 'titulo', label: 'Título' },
    { slideMacro: 'author', metaMacro: 'autor', label: 'Autor' },
    { slideMacro: 'institute', metaMacro: 'instituicao', label: 'Instituição' }
  ];

  for (const pair of metaPairs) {
    const slideHit = extractLatexMacro(cleanTex, pair.slideMacro, { allowOptional: true })[0];
    const metaHit = extractLatexMacro(cleanMeta, pair.metaMacro)[0];
    if (!slideHit || !metaHit) continue;
    const rawSlide = slideHit.content.trim();
    // Ignora se o override reutiliza helper dinâmico do tema (ex.: \title[Curto]{\ifstitulo})
    if (/\\(?:ifstitulo|ifsautor|ifsorientador)\b/.test(rawSlide)) continue;
    const slideVal = normalizeMetadataText(rawSlide);
    const metaVal = normalizeMetadataText(metaHit.content);
    const slideLower = slideVal.toLowerCase();
    const metaLower = metaVal.toLowerCase();
    const isMatch = pair.slideMacro === 'author'
      ? (slideLower === metaLower || (metaLower.length >= 3 && (slideLower.startsWith(metaLower) || slideLower.includes(metaLower))))
      : (slideLower === metaLower);
    if (slideVal && metaVal && !isMatch) {
      divergences.push({
        field: pair.label,
        slidesValue: slideVal,
        metadadosValue: metaVal,
        line: slideHit.line
      });
    }
  }

  return {
    usesSharedMetadata,
    manualOverrides,
    divergences,
    metadadosFound: Boolean(metaTexContent)
  };
}

function cleanLatexInlineText(raw) {
  if (!raw) return '';
  let out = decodeLatexAccents(stripLatexCommentsPreserveLines(raw));
  out = out
    .replace(/\\textordmasculine\b/g, 'º')
    .replace(/\\textordfeminine\b/g, 'ª')
    .replace(/\\citeonline\s*(?:\[[^\]]*\])*\s*\{([^}]+)\}/g, '($1)')
    .replace(/\\textcite\s*(?:\[[^\]]*\])*\s*\{([^}]+)\}/g, '($1)')
    .replace(/\\cite\s*(?:\[[^\]]*\])*\s*\{([^}]+)\}/g, '($1)')
    .replace(/\\textbf\s*\{([^}]*)\}/g, '$1')
    .replace(/\\textit\s*\{([^}]*)\}/g, '$1')
    .replace(/\\emph\s*\{([^}]*)\}/g, '$1')
    .replace(/\\texttt\s*\{([^}]*)\}/g, '`$1`')
    .replace(/\\textcolor\s*\{[^}]*\}\s*\{([^}]*)\}/g, '$1')
    .replace(/\\hyperlink\s*\{[^}]*\}\s*\{([^}]*)\}/g, '$1')
    .replace(/\\(?:ifsnavbutton|ifsreturnbutton)\s*\{[^}]*\}\s*\{([^}]*)\}/g, '$1')
    .replace(/\\href\s*\{([^}]*)\}\s*\{([^}]*)\}/g, '$2 ($1)')
    .replace(/\\par\b/g, ' ')
    .replace(/\\\\(?:\[[^\]]*\])?/g, ' ')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\ldots\b/g, '...')
    .replace(/\\%/g, '%')
    .replace(/\\&/g, '&')
    .replace(/\\_/g, '_')
    .replace(/\\,/g, ' ')
    .replace(/\\\s+/g, ' ')
    .replace(/~/g, ' ')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}

function parseDurationFromSegment(segment) {
  if (!segment) return null;
  const s = String(segment).replace(/--/g, '–').replace(/\\,/g, ' ');

  // 1) Minutos + segundos: 1m30s, 2 min 15 s
  const msMatch = s.match(/(\d+)\s*m(?:in(?:utos?)?)?\s*(\d+)\s*s(?:eg(?:undos?)?)?\b/i);
  if (msMatch) {
    return parseInt(msMatch[1], 10) * 60 + parseInt(msMatch[2], 10);
  }

  // 2) Faixa numérica: 60-75s, 60–75s, 1-1,5 min, 60 a 75 s (usa a média)
  const rangeMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:–|-|\ba\b)\s*(\d+(?:[.,]\d+)?)\s*(min(?:utos?)?|m|s(?:eg(?:undos?)?)?)\b/i);
  if (rangeMatch) {
    const n1 = parseFloat(rangeMatch[1].replace(',', '.'));
    const n2 = parseFloat(rangeMatch[2].replace(',', '.'));
    const unit = rangeMatch[3].toLowerCase();
    const mult = unit.startsWith('m') ? 60 : 1;
    return ((n1 + n2) / 2) * mult;
  }

  // 3) Valor único: 90s, 1,5 min, 2 minutos
  const singleMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(min(?:utos?)?|m|s(?:eg(?:undos?)?)?)\b/i);
  if (singleMatch) {
    const n = parseFloat(singleMatch[1].replace(',', '.'));
    const unit = singleMatch[2].toLowerCase();
    const mult = unit.startsWith('m') ? 60 : 1;
    return n * mult;
  }

  return null;
}

/**
 * Extrai duração estimada (em segundos) e origem opcional de uma \note{...}.
 * Exemplos: "[Tempo: 90s | Origem: Cap. 1]", "60--75s", "1m30s", "1,5 min".
 */
function parseNoteDurationSeconds(rawNote) {
  const cleaned = cleanLatexInlineText(rawNote || '');
  if (!cleaned) return { durationSeconds: null, originTag: null, speechText: '' };

  let originTag = null;
  let durationSeconds = null;

  const metaBracketMatch = cleaned.match(/^\s*\[([^\]]+)\]\s*/);
  const tempoExplicit = cleaned.match(/Tempo\s*:\s*([^\]|;\n]+)/i);
  if (tempoExplicit) {
    durationSeconds = parseDurationFromSegment(tempoExplicit[1]);
  } else {
    const fallbackZone = metaBracketMatch ? metaBracketMatch[1] : cleaned.slice(0, 80);
    durationSeconds = parseDurationFromSegment(fallbackZone);
  }

  const originMatch = cleaned.match(/Origem\s*:\s*([^\]|\n]+)/i);
  if (originMatch) {
    originTag = originMatch[1].trim();
  }

  let speechText = cleaned;
  if (metaBracketMatch && /(?:Tempo|Origem)\s*:/i.test(metaBracketMatch[1])) {
    speechText = cleaned.slice(metaBracketMatch[0].length).trim();
  }

  return { durationSeconds, originTag, speechText };
}

function formatDurationPt(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) return '—';
  const rounded = Math.round(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

function formatDurationWithMinutes(totalSeconds) {
  if (!totalSeconds) return '0s';
  const minDec = (totalSeconds / 60).toFixed(1).replace('.', ',');
  return `${formatDurationPt(totalSeconds)} (${minDec} min)`;
}

function isInstitutionalLogoTarget(target) {
  return /(?:^|[/\\])(?:logo_ifs|IFS-horizontal)(?:-\d+)?(?:\.(?:pdf|png|jpg|jpeg))?$/i.test(String(target || '').trim());
}

/**
 * Audita nativamente \note{...}, \slidefonte{...}, figuras e atalhos por frame.
 * Substitui qualquer manifesto externo (.yml/.json) usando o próprio .tex como fonte única.
 */
function auditNotesAndTraceability(texContent) {
  const cleanTex = stripLatexCommentsPreserveLines(texContent);
  const tokenRe = /\\backupbegin\b|\\refsbegin\b|\\backupend\b|\\begin\{frame\}|\\ifsslideencerramento\b|\\note\s*\{/g;

  let inBackup = false;
  let inRefs = false;
  let mainSeq = 0;
  let backupSeq = 0;
  const frames = [];
  let tm;

  while ((tm = tokenRe.exec(cleanTex)) !== null) {
    const tok = tm[0];
    if (tok === '\\backupbegin') { inBackup = true; inRefs = false; continue; }
    if (tok === '\\refsbegin') { inRefs = true; continue; }
    if (tok === '\\backupend') { inBackup = false; inRefs = false; continue; }

    if (/^\\note\s*\{/.test(tok)) {
      const openIdx = tm.index + tok.length - 1;
      const grp = readBalancedGroup(cleanTex, openIdx);
      if (grp) {
        if (frames.length > 0) {
          frames[frames.length - 1].notesRaw.push(grp.content);
        }
        tokenRe.lastIndex = grp.endIndex;
      }
      continue;
    }

    if (tok === '\\ifsslideencerramento') {
      const line = lineNumberAt(cleanTex, tm.index);
      let cursor = tm.index + tok.length;
      while (cursor < cleanTex.length && /[ \t]/.test(cleanTex[cursor])) cursor++;
      let optContent = '';
      if (cleanTex[cursor] === '[') {
        let bDepth = 1;
        const startOpt = cursor + 1;
        cursor++;
        while (cursor < cleanTex.length && bDepth > 0) {
          if (cleanTex[cursor] === '\\') { cursor += 2; continue; }
          if (cleanTex[cursor] === '[') bDepth++;
          else if (cleanTex[cursor] === ']') bDepth--;
          cursor++;
        }
        if (bDepth === 0) {
          optContent = cleanTex.slice(startOpt, cursor - 1);
          tokenRe.lastIndex = cursor;
        }
      }

      if (inBackup) backupSeq++;
      else mainSeq++;
      const code = inBackup ? (inRefs ? 'Ref' : `B${backupSeq}`) : String(mainSeq);
      const atalhos = [];
      for (const hl of extractLatexMacro(optContent, 'hyperlink')) {
        const lblGrp = optContent[hl.endIndex] === '{' ? readBalancedGroup(optContent, hl.endIndex) : null;
        atalhos.push({ target: hl.content.trim(), label: lblGrp ? cleanLatexInlineText(lblGrp.content) : hl.content.trim() });
      }
      frames.push({
        index: frames.length + 1,
        code,
        isBackup: inBackup,
        tipo: inBackup ? (inRefs ? 'referencias' : 'backup') : 'central',
        line,
        titulo: 'Encerramento',
        subtitulo: '',
        slidefontes: [],
        images: [],
        atalhos,
        notesRaw: [],
        missingImageFonte: false
      });
      continue;
    }

    if (tok === '\\begin{frame}') {
      const endIdx = cleanTex.indexOf('\\end{frame}', tm.index + tok.length);
      if (endIdx === -1) break;
      const line = lineNumberAt(cleanTex, tm.index);
      let cursor = tm.index + tok.length;

      while (cursor < endIdx && /\s/.test(cleanTex[cursor])) cursor++;
      if (cleanTex[cursor] === '<') {
        const closeAng = cleanTex.indexOf('>', cursor);
        if (closeAng !== -1 && closeAng < endIdx) cursor = closeAng + 1;
      }
      while (cursor < endIdx && /\s/.test(cleanTex[cursor])) cursor++;
      if (cleanTex[cursor] === '[') {
        let bDepth = 1;
        cursor++;
        while (cursor < endIdx && bDepth > 0) {
          if (cleanTex[cursor] === '\\') { cursor += 2; continue; }
          if (cleanTex[cursor] === '[') bDepth++;
          else if (cleanTex[cursor] === ']') bDepth--;
          cursor++;
        }
      }

      let titulo = '';
      let subtitulo = '';
      for (let argIdx = 0; argIdx < 2; argIdx++) {
        while (cursor < endIdx && /\s/.test(cleanTex[cursor])) cursor++;
        if (cleanTex[cursor] === '{') {
          const grp = readBalancedGroup(cleanTex, cursor);
          if (grp && grp.endIndex <= endIdx) {
            if (argIdx === 0) titulo = cleanLatexInlineText(grp.content);
            else subtitulo = cleanLatexInlineText(grp.content);
            cursor = grp.endIndex;
          } else break;
        } else break;
      }

      const body = cleanTex.slice(cursor, endIdx);
      if (!titulo) {
        const ft = extractLatexMacro(body, 'frametitle')[0];
        if (ft) titulo = cleanLatexInlineText(ft.content);
      }
      if (!subtitulo) {
        const fst = extractLatexMacro(body, 'framesubtitle')[0];
        if (fst) subtitulo = cleanLatexInlineText(fst.content);
      }
      const hasTitlePage = /\\titlepage\b/.test(body);
      const hasPrintBib = /\\printbibliography\b/.test(body);
      if (!titulo && hasTitlePage) titulo = 'Capa Institucional';
      if (!titulo && hasPrintBib) titulo = 'Referências';
      if (!titulo) titulo = '(sem título)';

      const slidefontes = extractLatexMacro(body, 'slidefonte').map(m => cleanLatexInlineText(m.content)).filter(Boolean);
      const images = extractLatexMacro(body, 'includegraphics\\*?', { allowOptional: true })
        .map(m => m.content.trim())
        .filter(t => t && !/#1/.test(t));

      const atalhos = [];
      for (const macroName of ['hyperlink', 'ifsnavbutton', 'ifsreturnbutton']) {
        for (const hl of extractLatexMacro(body, macroName)) {
          let labelPos = hl.endIndex;
          while (labelPos < body.length && /\s/.test(body[labelPos])) labelPos++;
          const lblGrp = body[labelPos] === '{' ? readBalancedGroup(body, labelPos) : null;
          atalhos.push({
            target: hl.content.trim(),
            label: lblGrp ? cleanLatexInlineText(lblGrp.content) : hl.content.trim()
          });
        }
      }

      const notesRaw = extractLatexMacro(body, 'note').map(m => m.content);
      const isRefsFrame = inRefs || hasPrintBib || /^refer[eê]ncias$/i.test(titulo.trim());
      const tipo = inBackup ? (isRefsFrame ? 'referencias' : 'backup') : (isRefsFrame ? 'referencias' : 'central');

      if (inBackup) backupSeq++;
      else mainSeq++;
      const code = inBackup ? (isRefsFrame ? 'Ref' : `B${backupSeq}`) : String(mainSeq);

      const nonLogoImages = images.filter(img => !(hasTitlePage && isInstitutionalLogoTarget(img)));
      const missingImageFonte = nonLogoImages.length > 0 && slidefontes.length === 0;

      frames.push({
        index: frames.length + 1,
        code,
        isBackup: inBackup,
        tipo,
        line,
        titulo,
        subtitulo,
        slidefontes,
        images,
        atalhos,
        notesRaw,
        missingImageFonte
      });

      tokenRe.lastIndex = endIdx + '\\end{frame}'.length;
    }
  }

  let mainFramesCount = 0;
  let mainNotesCount = 0;
  let backupFramesCount = 0;
  let backupNotesCount = 0;
  let estimatedMainSeconds = 0;
  let estimatedBackupSeconds = 0;
  let anyMainTime = false;
  const missingImageFonteFrames = [];

  const normalizedFrames = frames.map(fr => {
    const parsedNotes = fr.notesRaw.map(parseNoteDurationSeconds);
    const noteText = fr.notesRaw.map(cleanLatexInlineText).filter(Boolean).join('\n\n');
    const speechText = parsedNotes.map(p => p.speechText).filter(Boolean).join('\n\n');
    const durations = parsedNotes.map(p => p.durationSeconds).filter(d => d !== null);
    const durationSeconds = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) : null;
    const originTag = parsedNotes.map(p => p.originTag).find(Boolean) || null;

    if (fr.isBackup) {
      backupFramesCount++;
      if (noteText) backupNotesCount++;
      if (durationSeconds !== null) estimatedBackupSeconds += durationSeconds;
    } else {
      mainFramesCount++;
      if (noteText) mainNotesCount++;
      if (durationSeconds !== null) {
        anyMainTime = true;
        estimatedMainSeconds += durationSeconds;
      }
    }

    if (fr.missingImageFonte) {
      missingImageFonteFrames.push({
        code: fr.code,
        line: fr.line,
        titulo: fr.titulo,
        images: fr.images
      });
    }

    return {
      index: fr.index,
      code: fr.code,
      isBackup: fr.isBackup,
      tipo: fr.tipo,
      line: fr.line,
      titulo: fr.titulo,
      subtitulo: fr.subtitulo,
      slidefontes: fr.slidefontes,
      images: fr.images,
      atalhos: fr.atalhos,
      noteText,
      speechText,
      durationSeconds,
      durationFormatted: formatDurationPt(durationSeconds),
      originTag,
      missingImageFonte: fr.missingImageFonte
    };
  });

  const minSeconds = 900;  // 15 min (IN nº 06/2024)
  const maxSeconds = 1200; // 20 min (IN nº 06/2024)
  let status = 'UNSPECIFIED';
  let within15To20Min = null;
  if (anyMainTime) {
    if (estimatedMainSeconds < minSeconds) { status = 'UNDER'; within15To20Min = false; }
    else if (estimatedMainSeconds > maxSeconds) { status = 'OVER'; within15To20Min = false; }
    else { status = 'OK'; within15To20Min = true; }
  }

  return {
    frames: normalizedFrames,
    mainFramesCount,
    mainNotesCount,
    backupFramesCount,
    backupNotesCount,
    estimatedMainSeconds: anyMainTime ? Math.round(estimatedMainSeconds) : null,
    estimatedBackupSeconds: estimatedBackupSeconds > 0 ? Math.round(estimatedBackupSeconds) : null,
    estimatedMainFormatted: anyMainTime ? formatDurationWithMinutes(estimatedMainSeconds) : 'não especificado',
    estimatedBackupFormatted: estimatedBackupSeconds > 0 ? formatDurationWithMinutes(estimatedBackupSeconds) : '—',
    timeWindow: {
      minSeconds,
      maxSeconds,
      status,
      within15To20Min
    },
    missingImageFonteFrames
  };
}

function escapeMdCell(str) {
  return String(str || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function extractMetaSingle(cleanMeta, macroName) {
  const hit = extractLatexMacro(cleanMeta, macroName)[0];
  return hit ? cleanLatexInlineText(hit.content) : '';
}

function generateSpeechScriptMarkdown(notesAudit, metaTexContent = '') {
  const cleanMeta = stripLatexCommentsPreserveLines(metaTexContent || '');
  const modo = extractMetaSingle(cleanMeta, 'modotcc') || 'final';
  const titulo = extractMetaSingle(cleanMeta, 'titulo') || 'Trabalho de Conclusão de Curso';
  const autor = extractMetaSingle(cleanMeta, 'autor') || '—';
  const local = extractMetaSingle(cleanMeta, 'local');
  const data = extractMetaSingle(cleanMeta, 'data');
  const instituicao = extractMetaSingle(cleanMeta, 'instituicao');
  const orientador = extractMetaSingle(cleanMeta, 'orientador');
  const orientadorFem = /^sim$/i.test(extractMetaSingle(cleanMeta, 'orientadorfeminino'));
  const coorientador = extractMetaSingle(cleanMeta, 'coorientador');
  const coorientadorFem = /^sim$/i.test(extractMetaSingle(cleanMeta, 'coorientadorfeminino'));
  const banca = ['bancaum', 'bancadois', 'bancatres'].map(m => extractMetaSingle(cleanMeta, m)).filter(Boolean);

  const tw = notesAudit.timeWindow;
  const statusLabel = tw.status === 'OK'
    ? 'Dentro da janela recomendada (15–20 min — IN nº 06/2024)'
    : tw.status === 'UNDER'
      ? 'Abaixo de 15 min (verifique se resultados e discussão têm espaço suficiente)'
      : tw.status === 'OVER'
        ? 'Acima de 20 min (mova detalhes secundários para backups)'
        : 'Tempos ainda não informados nas notas';

  const lines = [];
  lines.push(`# Roteiro de Fala da Defesa — ${titulo}`);
  lines.push('');
  lines.push('> Gerado automaticamente a partir das macros `\\note{...}` e `\\slidefonte{...}` de `slides/apresentacao.tex` e dos metadados de `src/metadados.tex`.');
  lines.push('');
  lines.push('## Identificação Institucional');
  lines.push('');
  lines.push(`- **Modalidade:** ${modo === 'projeto' ? 'TCC 1 (Projeto)' : 'TCC 2 (Monografia Final)'}`);
  lines.push(`- **Autor(a):** ${autor}`);
  if (orientador) lines.push(`- **${orientadorFem ? 'Orientadora' : 'Orientador'}:** ${orientador}`);
  if (coorientador) lines.push(`- **${coorientadorFem ? 'Coorientadora' : 'Coorientador'}:** ${coorientador}`);
  if (instituicao) lines.push(`- **Instituição / Curso:** ${instituicao}`);
  if (local || data) lines.push(`- **Local / Ano:** ${[local, data].filter(Boolean).join(' · ')}`);
  if (banca.length > 0) lines.push(`- **Banca Examinadora:** ${banca.join(' · ')}`);
  lines.push('');
  lines.push('## Resumo de Quadros e Orçamento de Tempo');
  lines.push('');
  lines.push(`- **Slides principais:** ${notesAudit.mainFramesCount} (${notesAudit.mainNotesCount}/${notesAudit.mainFramesCount} com \`\\note{...}\`)`);
  lines.push(`- **Slides de backup:** ${notesAudit.backupFramesCount} (${notesAudit.backupNotesCount}/${notesAudit.backupFramesCount} com \`\\note{...}\`)`);
  lines.push(`- **Tempo total estimado (principais):** **${notesAudit.estimatedMainFormatted}** — ${statusLabel}`);
  if (notesAudit.estimatedBackupSeconds) {
    lines.push(`- **Tempo estimado de apoio (backups):** ${notesAudit.estimatedBackupFormatted} *(uso sob demanda na arguição)*`);
  }
  lines.push('');
  lines.push('## Mapa Geral dos Slides');
  lines.push('');
  lines.push('| Slide | Título | Tipo | Tempo | Fonte / Origem | Atalhos |');
  lines.push('| :--- | :--- | :--- | :---: | :--- | :--- |');
  for (const fr of notesAudit.frames) {
    const fonteOrigem = [fr.originTag, ...fr.slidefontes].filter(Boolean).join(' · ') || '—';
    const atalhosTxt = fr.atalhos.length > 0 ? fr.atalhos.map(a => `\`${a.target}\``).join(', ') : '—';
    lines.push(`| ${fr.code} | ${escapeMdCell(fr.titulo)} | ${fr.tipo} | ${fr.durationFormatted} | ${escapeMdCell(fonteOrigem)} | ${atalhosTxt} |`);
  }

  const mainFrames = notesAudit.frames.filter(f => !f.isBackup);
  const backupFrames = notesAudit.frames.filter(f => f.isBackup);

  lines.push('');
  lines.push('## Cartões de Fala — Slides Principais');
  for (const fr of mainFrames) {
    lines.push('');
    lines.push(`### Slide ${fr.code} — ${fr.titulo}`);
    const meta = [];
    meta.push(`**Tipo:** ${fr.tipo}`);
    meta.push(`**Tempo:** ${fr.durationFormatted}`);
    if (fr.originTag) meta.push(`**Origem:** ${fr.originTag}`);
    lines.push(`- ${meta.join(' · ')}`);
    if (fr.subtitulo) lines.push(`- **Subtítulo:** ${fr.subtitulo}`);
    if (fr.slidefontes.length > 0) lines.push(`- **Fonte exibida no slide:** ${fr.slidefontes.join(' | ')}`);
    if (fr.images.length > 0) lines.push(`- **Figuras:** ${fr.images.map(i => `\`${i}\``).join(', ')}`);
    if (fr.atalhos.length > 0) lines.push(`- **Atalhos:** ${fr.atalhos.map(a => `${a.label} (\`${a.target}\`)`).join(', ')}`);
    lines.push('');
    lines.push(fr.speechText ? `> ${fr.speechText}` : '> *(Sem `\\note{...}` registrada para este slide.)*');
  }

  if (backupFrames.length > 0) {
    lines.push('');
    lines.push('## Cartões de Fala — Slides de Backup (Arguição)');
    for (const fr of backupFrames) {
      lines.push('');
      lines.push(`### ${fr.code} — ${fr.titulo}`);
      const meta = [];
      meta.push(`**Tipo:** ${fr.tipo}`);
      meta.push(`**Tempo:** ${fr.durationFormatted}`);
      if (fr.originTag) meta.push(`**Origem:** ${fr.originTag}`);
      lines.push(`- ${meta.join(' · ')}`);
      if (fr.slidefontes.length > 0) lines.push(`- **Fonte exibida no slide:** ${fr.slidefontes.join(' | ')}`);
      if (fr.images.length > 0) lines.push(`- **Figuras:** ${fr.images.map(i => `\`${i}\``).join(', ')}`);
      if (fr.atalhos.length > 0) lines.push(`- **Atalhos:** ${fr.atalhos.map(a => `${a.label} (\`${a.target}\`)`).join(', ')}`);
      lines.push('');
      lines.push(fr.speechText ? `> ${fr.speechText}` : '> *(Sem `\\note{...}` registrada para este backup.)*');
    }
  }

  lines.push('');
  lines.push('## Checklist de Verificação Humana Antes da Defesa');
  lines.push('');
  for (const item of HUMAN_VERIFICATION_CHECKLIST) {
    lines.push(`- [ ] ${item}`);
  }
  lines.push('');

  return lines.join('\n');
}

function selectRecommendedPreviewPages(logAudit, totalPages) {
  const pages = new Set();
  if (totalPages && totalPages >= 1) pages.add(1);
  for (const b of logAudit.boxIssues || []) {
    if (b.page && (!totalPages || b.page <= totalPages)) pages.add(b.page);
  }
  if (totalPages && totalPages >= 2) pages.add(totalPages);
  return Array.from(pages).sort((a, b) => a - b).slice(0, 12);
}

function evaluateObjectiveFailures(report, strict, options = {}) {
  const failures = [];
  const skipBuildArtifacts = Boolean(options && options.noBuild && options.roteiro);
  if (report.build.autoBuilt === true && report.build.buildOk === false) {
    failures.push(`auto-build via latexmk falhou (exit ${report.build.exitCode ?? '?'}); PDF/log podem estar desatualizados`);
  }
  if (report.logAudit.compilationErrors.length > 0) failures.push(`${report.logAudit.compilationErrors.length} erro(s) de compilação`);
  if (!skipBuildArtifacts && !report.build.hasLog) failures.push('log de compilação ausente (slides/build/apresentacao.log)');
  if (!skipBuildArtifacts && !report.build.hasPdf) failures.push('PDF de slides ausente (slides/build/apresentacao.pdf)');
  if (report.logAudit.undefinedCitations.length > 0) failures.push(`${report.logAudit.undefinedCitations.length} citação(ões) indefinida(s)`);
  if (report.logAudit.undefinedReferences.length > 0) failures.push(`${report.logAudit.undefinedReferences.length} referência(s) indefinida(s)`);
  if ((report.sourceAudit.frames.emptyFrames || []).length > 0) failures.push(`${report.sourceAudit.frames.emptyFrames.length} quadro(s) vazio(s) detectado(s)`);
  if (report.sourceAudit.images.missing.length > 0) failures.push(`${report.sourceAudit.images.missing.length} imagem(ns) ausente(s)`);
  if (report.sourceAudit.videos.missing.length > 0) failures.push(`${report.sourceAudit.videos.missing.length} vídeo(s) local(is) ausente(s)`);
  if (report.sourceAudit.videos.launchActionMissing) failures.push('link run: ativo sem ação /Launch detectada no PDF');
  if (report.sourceAudit.hyperlinks.broken.length > 0) failures.push(`${report.sourceAudit.hyperlinks.broken.length} hyperlink(s) interno(s) quebrado(s)`);

  if (strict) {
    if (report.logAudit.boxIssues.length > 0) failures.push(`[--strict] ${report.logAudit.boxIssues.length} aviso(s) Overfull/Underfull`);
    if (report.logAudit.actionableWarnings.length > 0) failures.push(`[--strict] ${report.logAudit.actionableWarnings.length} aviso(s) acionável(is) no log/rastreabilidade`);
    if (report.metadataAudit.divergences.length > 0) failures.push(`[--strict] ${report.metadataAudit.divergences.length} divergência(s) de metadados com src/metadados.tex`);
  }

  return failures;
}

function runPreviewForPages(rootDir, pages, dpi) {
  if (!pages || pages.length === 0) return { ran: false, pages: [], output: '' };
  const previewScript = path.join(__dirname, 'preview_page.js');
  const res = spawnSync(
    process.execPath,
    [previewScript, pages.join(','), '--slides', `--dpi=${dpi}`],
    { cwd: rootDir, encoding: 'utf-8', timeout: 60000 }
  );
  return {
    ran: !res.error && res.status === 0,
    pages,
    outDir: 'slides/build/previews',
    output: (res.stdout || '').trim(),
    error: res.status !== 0 ? (res.stderr || res.stdout || '').trim() : null
  };
}

function printTextReport(report) {
  console.log(`\n${C.bold}${C.cyan}🖥️  Slides Checker — Auditoria Beamer 16:9${C.reset}`);
  console.log(`${C.cyan}───────────────────────────────────────────────────────────${C.reset}`);

  const totalPages = report.logAudit.pages || report.sourceAudit.frames.totalEstimated;
  const f = report.sourceAudit.frames;
  console.log(`  Status:   ${report.ok ? C.green + C.bold + 'APROVADO' : C.red + C.bold + 'FALHOU'}${C.reset} | Páginas: ${C.bold}${totalPages || '?'}${C.reset} (${f.mainFrames} principais, ${f.refFrames} ref., ${f.backupFrames} backups)`);
  if (f.auxMainFrames !== null) {
    console.log(`  Contador: \\ifsmainframenumber = ${f.auxMainFrames} (aux)`);
  }

  console.log(`\n${C.bold}${C.blue}=== 1. Diagnóstico do Log (Overfull / Underfull / Avisos) ===${C.reset}`);
  const la = report.logAudit;
  if (la.compilationErrors.length > 0) {
    la.compilationErrors.forEach(e => console.log(`  ${C.red}[ERRO]${C.reset} L${e.line}: ${e.message}`));
  }
  if (la.undefinedCitations.length > 0) {
    la.undefinedCitations.forEach(c => console.log(`  ${C.red}[CITAÇÃO INDEFINIDA]${C.reset} ${c.key}`));
  }
  if (la.undefinedReferences.length > 0) {
    la.undefinedReferences.forEach(r => console.log(`  ${C.red}[REFERÊNCIA INDEFINIDA]${C.reset} ${r.label}`));
  }
  if (la.boxIssues.length > 0) {
    console.log(`  ${C.yellow}[LAYOUT]${C.reset} ${la.boxIssues.length} ocorrência(s) Overfull/Underfull (Hbox: ${la.overfullHbox.length}O/${la.underfullHbox.length}U | Vbox: ${la.overfullVbox.length}O/${la.underfullVbox.length}U):`);
    la.boxIssues.forEach(b => {
      const loc = b.lineStart ? `linha ${b.lineStart}${b.lineEnd && b.lineEnd !== b.lineStart ? `--${b.lineEnd}` : ''}` : 'linha ?';
      const pg = b.page ? `pág. ${b.page}` : 'pág. ?';
      console.log(`    • [${b.kind}] ${pg}, ${loc} — ${b.metric}`);
    });
  }
  if (la.actionableWarnings.length > 0) {
    console.log(`  ${C.yellow}[AVISOS ACIONÁVEIS]${C.reset} ${la.actionableWarnings.length}:`);
    la.actionableWarnings.forEach(w => console.log(`    • ${w.message}`));
  }
  if (la.compilationErrors.length === 0 && la.undefinedCitations.length === 0 && la.undefinedReferences.length === 0 && la.boxIssues.length === 0 && la.actionableWarnings.length === 0) {
    console.log(`  ${C.green}[OK]${C.reset} Nenhuma falha objetiva ou aviso acionável no log/rastreabilidade.`);
  }
  if (la.knownStructuralWarnings.length > 0) {
    console.log(`  ${C.gray}[AVISOS ESTRUTURAIS CONHECIDOS — separados do ruído] (${la.knownStructuralWarnings.length}):${C.reset}`);
    la.knownStructuralWarnings.forEach(w => console.log(`    • ${C.gray}${w.code}: ${w.hint || w.message}${C.reset}`));
  }

  console.log(`\n${C.bold}${C.blue}=== 2. Ativos, Vídeos e Hyperlinks ===${C.reset}`);
  const sa = report.sourceAudit;
  console.log(`  Figuras:    ${sa.images.found.length} ok | ${sa.images.missing.length > 0 ? C.red : C.green}${sa.images.missing.length} ausente(s)${C.reset}`);
  sa.images.missing.forEach(m => console.log(`    ${C.red}• L${m.line}: ${m.target}${C.reset}`));
  console.log(`  Vídeos:     ${sa.videos.found.length} ok | ${sa.videos.missing.length > 0 ? C.red : C.green}${sa.videos.missing.length} ausente(s)${C.reset} (ações /Launch no PDF: ${sa.videos.launchActionsCount})`);
  sa.videos.missing.forEach(m => console.log(`    ${C.red}• L${m.line}: ${m.target}${m.viaMacro ? ` (${m.viaMacro})` : ''}${C.reset}`));
  if (sa.videos.launchActionMissing) console.log(`    ${C.red}• Link run: ativo sem ação /Launch encontrada no PDF compilado.${C.reset}`);
  console.log(`  Hyperlinks: ${sa.hyperlinks.total} verificado(s) (${sa.hyperlinks.targetsCount} alvos) | ${sa.hyperlinks.broken.length > 0 ? C.red : C.green}${sa.hyperlinks.broken.length} quebrado(s)${C.reset}`);
  sa.hyperlinks.broken.forEach(b => console.log(`    ${C.red}• L${b.line}: \\hyperlink{${b.target}} sem \\hypertarget correspondente${C.reset}`));
  const emptyFrames = sa.frames.emptyFrames || [];
  console.log(`  Quadros:    ${emptyFrames.length > 0 ? C.red + emptyFrames.length + ' vazio(s)' : C.green + '0 vazio(s)'}${C.reset}`);
  emptyFrames.forEach(ef => console.log(`    ${C.red}• L${ef.line}: quadro #${ef.frameIndex} ("${ef.title}") sem conteúdo visível${C.reset}`));

  console.log(`\n${C.bold}${C.blue}=== 3. Metadados, Rastreabilidade e Roteiro (\\note) ===${C.reset}`);
  const ma = report.metadataAudit;
  if (ma.usesSharedMetadata) {
    console.log(`  Fonte única: ${C.green}[OK]${C.reset} \\carregarmetadadostcc ativo`);
    if (ma.manualOverrides.length > 0) {
      console.log(`  Sobrescritas manuais: ${ma.manualOverrides.map(o => `${o.macro} (L${o.line})`).join(', ')}`);
    }
  } else {
    console.log(`  Fonte única: ${C.yellow}[MANUAL]${C.reset} \\carregarmetadadostcc não detectado`);
  }
  ma.divergences.forEach(d => {
    console.log(`  ${C.yellow}[DIVERGÊNCIA]${C.reset} ${d.field} (L${d.line}): "${d.slidesValue}" ≠ "${d.metadadosValue}" (src/metadados.tex)`);
  });
  const na = report.notesAudit;
  if (na) {
    const tw = na.timeWindow;
    const twColor = tw.status === 'OK' ? C.green : (tw.status === 'UNSPECIFIED' ? C.gray : C.yellow);
    const twTag = tw.status === 'OK'
      ? 'OK — janela 15–20 min (IN nº 06/2024)'
      : tw.status === 'UNDER'
        ? 'abaixo de 15 min'
        : tw.status === 'OVER'
          ? 'acima de 20 min'
          : 'tempo não especificado';
    console.log(`  Notas \\note: ${na.mainNotesCount}/${na.mainFramesCount} principais | ${na.backupNotesCount}/${na.backupFramesCount} backups`);
    console.log(`  Tempo est.:  ${twColor}${na.estimatedMainFormatted} (${twTag})${C.reset}`);
    if (na.missingImageFonteFrames.length > 0) {
      console.log(`  ${C.yellow}[RASTREABILIDADE]${C.reset} ${na.missingImageFonteFrames.length} frame(s) com \\includegraphics sem \\slidefonte{...}`);
    }
  }
  if (report.roteiro && report.roteiro.generated) {
    console.log(`  Roteiro MD:  ${C.green}[OK]${C.reset} ${report.roteiro.path}`);
  }

  if (report.recommendedPreviewPages.length > 0) {
    console.log(`\n  ${C.cyan}Inspeção visual recomendada:${C.reset} páginas ${report.recommendedPreviewPages.join(', ')} (.\\make.bat preview ${report.recommendedPreviewPages.join(',')} --slides)`);
  }
  if (report.preview && report.preview.ran) {
    console.log(`\n${C.bold}${C.blue}=== 4. Prévias Geradas (${report.preview.outDir}) ===${C.reset}`);
    console.log(report.preview.output);
  }

  console.log(`\n${C.bold}${C.blue}=== Checklist de Verificação Humana ===${C.reset}`);
  report.humanVerificationChecklist.forEach(item => console.log(`  [ ] ${item}`));

  if (report.objectiveFailures.length > 0) {
    console.log(`\n${C.red}${C.bold}Falhas objetivas (${report.objectiveFailures.length}):${C.reset}`);
    report.objectiveFailures.forEach(fMsg => console.log(`  • ${fMsg}`));
  }
  console.log('');
}

function main() {
  const options = parseArgs();
  if (options.help) {
    printHelp();
    process.exit(0);
  }

  const rootDir = path.resolve(__dirname, '..');
  const slidesDir = path.join(rootDir, 'slides');
  const texPath = path.join(slidesDir, 'apresentacao.tex');
  const styPath = path.join(slidesDir, 'tema-ifs.sty');
  const metaPath = path.join(rootDir, 'src', 'metadados.tex');
  const buildDir = path.join(slidesDir, 'build');
  const logPath = path.join(buildDir, 'apresentacao.log');
  const blgPath = path.join(buildDir, 'apresentacao.blg');
  const auxPath = path.join(buildDir, 'apresentacao.aux');
  const pdfPath = path.join(buildDir, 'apresentacao.pdf');

  if (!fs.existsSync(texPath)) {
    const err = { ok: false, error: `Arquivo não encontrado: ${texPath}` };
    if (options.json) console.log(JSON.stringify(err, null, 2));
    else console.error(`${C.red}[ERRO]${C.reset} ${err.error}`);
    process.exit(1);
  }

  const buildInfo = ensureFreshSlidesBuild(rootDir, options);
  const texContent = fs.readFileSync(texPath, 'utf-8');
  const styContent = fs.existsSync(styPath) ? fs.readFileSync(styPath, 'utf-8') : '';
  const metaContent = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf-8') : '';
  const logContent = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf-8') : '';
  const blgContent = fs.existsSync(blgPath) ? fs.readFileSync(blgPath, 'utf-8') : '';
  const auxContent = fs.existsSync(auxPath) ? fs.readFileSync(auxPath, 'utf-8') : '';
  const pdfBuffer = fs.existsSync(pdfPath) ? fs.readFileSync(pdfPath) : null;

  const logAudit = parseSlidesLog(logContent, blgContent);
  const sourceAudit = auditSlidesSource(texContent, {
    slidesDir,
    rootDir,
    temaStyContent: styContent,
    auxContent,
    pdfBuffer
  });
  const metadataAudit = auditSharedMetadata(texContent, metaContent);
  const notesAudit = auditNotesAndTraceability(texContent);

  // Rastreabilidade nativa: \includegraphics ativo sem \slidefonte{...} gera aviso acionável (falha em --strict)
  for (const mf of notesAudit.missingImageFonteFrames) {
    logAudit.actionableWarnings.push({
      code: 'IMAGE_WITHOUT_SLIDEFONTE',
      known: false,
      pkg: 'rastreabilidade',
      message: `Slide ${mf.code} (L${mf.line}, "${mf.titulo}") possui \\includegraphics (${mf.images.join(', ')}) sem \\slidefonte{...}.`
    });
  }

  let roteiroInfo = null;
  if (options.roteiro) {
    const absRoteiroPath = path.resolve(rootDir, options.roteiroPath);
    fs.mkdirSync(path.dirname(absRoteiroPath), { recursive: true });
    const md = generateSpeechScriptMarkdown(notesAudit, metaContent);
    fs.writeFileSync(absRoteiroPath, md, 'utf-8');
    roteiroInfo = {
      generated: true,
      path: path.relative(rootDir, absRoteiroPath).replace(/\\/g, '/')
    };
  }

  const recommendedPreviewPages = selectRecommendedPreviewPages(logAudit, logAudit.pages);

  const report = {
    ok: true,
    strict: options.strict,
    build: {
      ...buildInfo,
      hasLog: fs.existsSync(logPath),
      hasPdf: fs.existsSync(pdfPath)
    },
    logAudit,
    sourceAudit,
    metadataAudit,
    notesAudit,
    roteiro: roteiroInfo,
    recommendedPreviewPages,
    preview: null,
    humanVerificationChecklist: HUMAN_VERIFICATION_CHECKLIST,
    objectiveFailures: []
  };

  report.objectiveFailures = evaluateObjectiveFailures(report, options.strict, options);
  report.ok = report.objectiveFailures.length === 0;

  if (options.preview && fs.existsSync(pdfPath)) {
    report.preview = runPreviewForPages(rootDir, recommendedPreviewPages, options.dpi);
  }

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printTextReport(report);
  }

  process.exit(report.ok ? 0 : 1);
}

if (require.main === module) {
  main();
}

module.exports = {
  parseArgs,
  stripLatexCommentsPreserveLines,
  cleanLatexInlineText,
  parseNoteDurationSeconds,
  parseSlidesLog,
  auditSlidesSource,
  auditSharedMetadata,
  auditNotesAndTraceability,
  generateSpeechScriptMarkdown,
  evaluateObjectiveFailures
};
