#!/usr/bin/env node
/**
 * check_slides.js - Auditor específico para apresentações Beamer (16:9).
 *
 * 100% Node.js nativo + utilitários já existentes no repositório (latexmk e scripts/preview_page.js).
 * Funciona de forma genérica para qualquer TCC estruturado com slides/apresentacao.tex.
 *
 * Uso:
 *   node scripts/check_slides.js
 *   node scripts/check_slides.js --notas
 *   node scripts/check_slides.js --secondscreen --strict
 *   node scripts/check_slides.js --intercalado --strict
 *   node scripts/check_slides.js --all --strict
 *   node scripts/check_slides.js --target=secondscreen --json
 *   node scripts/check_slides.js --no-build
 *   node scripts/check_slides.js --roteiro
 *   node scripts/check_slides.js --roteiro=slides/build/meu-roteiro.md
 *   node scripts/check_slides.js --preview --dpi=150
 *   node scripts/check_slides.js --help
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const {
  commandExists,
  detectPythonWithFitz,
  extractWithPoppler,
  extractWithPyMuPDF
} = require('./lib/pdf_geometry');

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

const VALID_TARGETS = ['normal', 'notas', 'secondscreen', 'intercalado', 'all'];

function normalizeTargetName(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'apresentacao' || clean === 'sem-notas' || clean === 'semnotas') return 'normal';
  if (clean === 'com-notas' || clean === 'comnotas') return 'notas';
  if (VALID_TARGETS.includes(clean)) return clean;
  return null;
}

function parseArgs(argv = process.argv.slice(2)) {
  let dpi = 150;
  let roteiro = false;
  let roteiroPath = 'slides/build/roteiro-fala.md';
  let target = 'normal';
  let isExplicitTarget = false;
  let targetError = null;

  for (const arg of argv) {
    if (arg.startsWith('--dpi=')) {
      dpi = Math.max(72, Math.min(300, parseInt(arg.slice(6), 10) || 150));
    } else if (arg === '--roteiro') {
      roteiro = true;
    } else if (arg.startsWith('--roteiro=')) {
      roteiro = true;
      const custom = arg.slice(10).trim();
      if (custom) roteiroPath = custom;
    } else if (arg.startsWith('--target=')) {
      const normalized = normalizeTargetName(arg.slice(9));
      if (!normalized) {
        targetError = `Alvo inválido em "${arg}". Use: normal, notas, secondscreen, intercalado ou all.`;
      } else {
        target = normalized;
        isExplicitTarget = true;
      }
    } else if (arg === '--normal' || arg === '--apresentacao') {
      target = 'normal';
      isExplicitTarget = true;
    } else if (arg === '--notas') {
      target = 'notas';
      isExplicitTarget = true;
    } else if (arg === '--secondscreen') {
      target = 'secondscreen';
      isExplicitTarget = true;
    } else if (arg === '--intercalado') {
      target = 'intercalado';
      isExplicitTarget = true;
    } else if (arg === '--all') {
      target = 'all';
      isExplicitTarget = true;
    }
  }
  return {
    target,
    isExplicitTarget,
    targetError,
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

Audita a apresentacao Beamer em slides/apresentacao.tex nas 3 versoes:
  normal       slides/build/apresentacao/apresentacao.* (16:9 sem notas)
  secondscreen slides/build/notas/apresentacao-notas.* (32:9 com notas a direita)
  intercalado  slides/build/notas/apresentacao-notas.* (16:9 slide/nota alternados)
  notas        auto-detecta o modo em slides/build/notas/ (padrao auto-build: secondscreen)
  all          audita normal e notas em sequencia

Opcoes:
  --target=<alvo>   Seleciona variante: normal | notas | secondscreen | intercalado | all
  --normal          Atalho para --target=normal (padrao)
  --notas           Atalho para --target=notas
  --secondscreen    Atalho para --target=secondscreen
  --intercalado     Atalho para --target=intercalado
  --all             Atalho para --target=all
  --json            Emite relatorio estruturado em JSON (ideal para IAs e CI)
  --no-build        Audita o ultimo build existente sem disparar latexmk (avisa se houver mudancas)
  --strict          Trata Overfull/Underfull, avisos acionaveis, divergencias e build desatualizado como erro (exit 1)
  --roteiro         Gera roteiro de fala em slides/build/roteiro-fala.md a partir de \\note/\\ifsnota
  --roteiro=<arq>   Gera o roteiro de fala no caminho informado
  --preview         Renderiza paginas recomendadas via scripts/preview_page.js na pasta de previews do alvo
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
  const preserved = [];
  let text = decodeLatexAccents(stripLatexCommentsPreserveLines(raw))
    .replace(/\\(?:ifstitulo|ifsautor|ifsorientador|ifsdatadefesa|ifshorariodefesa)\b/g, m => {
      const idx = preserved.length;
      preserved.push(m);
      return `__IFSTOK_${idx}__`;
    })
    .replace(/\$\s*\\cdot\s*\$/g, ' · ')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\textordmasculine\b/g, 'º')
    .replace(/\\textordfeminine\b/g, 'ª')
    .replace(/\\par\b/g, ' ')
    .replace(/\\\\(?:\[[^\]]*\])?/g, ' ')
    .replace(/\\(?:textbf|textit|emph|textsc|texttt|underline|normalfont|footnotesize|scriptsize|small|large)\b/g, ' ')
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/~/g, ' ')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/[{}]/g, '')
    .replace(/\$\s*\$/g, ' ')
    .replace(/\\\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (let i = 0; i < preserved.length; i++) {
    text = text.replace(`__IFSTOK_${i}__`, preserved[i]);
  }
  return text;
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

function computeFileMd5(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    return crypto.createHash('md5').update(buf).digest('hex').toLowerCase();
  } catch (e) {
    return null;
  }
}

function normalizeBufferCrlfToLf(buf) {
  const out = [];
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x0d && i + 1 < buf.length && buf[i + 1] === 0x0a) continue;
    out.push(buf[i]);
  }
  return Buffer.from(out);
}

function matchesFdbMd5(filePath, expectedMd5) {
  if (!expectedMd5) return null;
  try {
    const buf = fs.readFileSync(filePath);
    const target = expectedMd5.toLowerCase();
    const rawMd5 = crypto.createHash('md5').update(buf).digest('hex').toLowerCase();
    if (rawMd5 === target) return true;
    // latexmk (Perl no Windows) pode calcular digest com tradução CRLF -> LF
    const lfMd5 = crypto.createHash('md5').update(normalizeBufferCrlfToLf(buf)).digest('hex').toLowerCase();
    return lfMd5 === target;
  } catch (e) {
    return null;
  }
}

function resolveSlidesBuildDir(slidesDir) {
  const apresDir = path.join(slidesDir, 'build', 'apresentacao');
  const legacyDir = path.join(slidesDir, 'build');
  if (fs.existsSync(path.join(apresDir, 'apresentacao.pdf')) || fs.existsSync(path.join(apresDir, 'apresentacao.log'))) {
    return apresDir;
  }
  if (fs.existsSync(path.join(legacyDir, 'apresentacao.pdf')) || fs.existsSync(path.join(legacyDir, 'apresentacao.log'))) {
    return legacyDir;
  }
  return apresDir;
}

function resolveTargetProfile(rootDir, slidesDir, target = 'normal') {
  const norm = normalizeTargetName(target) || 'normal';
  if (norm === 'notas' || norm === 'secondscreen' || norm === 'intercalado') {
    const buildDir = path.join(slidesDir, 'build', 'notas');
    const expectedNotesMode = norm === 'notas' ? null : norm;
    const isIntercalado = norm === 'intercalado';
    const label = norm === 'secondscreen'
      ? 'Apresentação com notas — Segunda tela (32:9, pgfpages)'
      : (norm === 'intercalado'
        ? 'Apresentação com notas — Intercalado (16:9, slide/nota alternados)'
        : 'Apresentação com notas (auto-detectar secondscreen/intercalado)');
    return {
      id: norm,
      family: 'notas',
      label,
      expectedNotesMode,
      buildDir,
      jobName: 'apresentacao-notas',
      outDirArg: 'build/notas',
      previewFlag: isIntercalado ? '--slides-intercalado' : (norm === 'secondscreen' ? '--slides-secondscreen' : '--slides-notas'),
      previewOutDir: 'slides/build/notas/previews',
      buildCommandHint: isIntercalado ? '.\\make.bat slides-notas intercalado' : '.\\make.bat slides-notas'
    };
  }
  const buildDir = resolveSlidesBuildDir(slidesDir);
  return {
    id: 'normal',
    family: 'normal',
    label: 'Apresentação normal (16:9, sem notas)',
    expectedNotesMode: null,
    buildDir,
    jobName: 'apresentacao',
    outDirArg: 'build/apresentacao',
    previewFlag: '--slides',
    previewOutDir: 'slides/build/apresentacao/previews',
    buildCommandHint: '.\\make.bat slides'
  };
}

function parseFdbLatexmk(fdbContent, slidesDir) {
  const entries = new Map();
  let currentSection = null;
  const lines = String(fdbContent || '').split(/\r?\n/);
  for (const line of lines) {
    const secMatch = line.match(/^\["([^"]+)"\]/);
    if (secMatch) {
      currentSection = secMatch[1];
      continue;
    }
    if (!currentSection || !/^(?:pdflatex|biber\b)/i.test(currentSection)) continue;
    const m = line.match(/^\s+"([^"]+)"\s+(\d+)\s+(\d+)\s+([0-9a-fA-F]{32}|"")/);
    if (!m) continue;
    const rawEntry = m[1];
    if (path.isAbsolute(rawEntry) || /^build[/\\]/i.test(rawEntry)) continue;
    const absPath = path.resolve(slidesDir, rawEntry);
    const md5 = m[4] && m[4].length === 32 ? m[4].toLowerCase() : null;
    if (!entries.has(absPath) || (md5 && !entries.get(absPath).md5)) {
      entries.set(absPath, {
        rawEntry,
        absPath,
        mtimeSec: parseInt(m[2], 10),
        sizeBytes: parseInt(m[3], 10),
        md5,
        section: currentSection
      });
    }
  }
  return entries;
}

function collectActiveRunFiles(texContent) {
  const cleanTex = stripLatexCommentsPreserveLines(texContent || '');
  const videoMacros = new Map();
  const cmdRe = /\\(?:newcommand|renewcommand|providecommand)\*?\s*\{\\([a-zA-Z@]+)\}\s*\{([^}]*)\}/g;
  let cm;
  while ((cm = cmdRe.exec(cleanTex)) !== null) {
    if (/^run:/i.test(cm[2].trim()) || /video/i.test(cm[1])) {
      videoMacros.set(`\\${cm[1]}`, cm[2].trim());
    }
  }
  const defRe = /\\def\s*\\([a-zA-Z@]+)\s*\{([^}]*)\}/g;
  while ((cm = defRe.exec(cleanTex)) !== null) {
    if (/^run:/i.test(cm[2].trim()) || /video/i.test(cm[1])) {
      videoMacros.set(`\\${cm[1]}`, cm[2].trim());
    }
  }
  const files = new Set();
  for (const hm of extractLatexMacro(cleanTex, 'href')) {
    const raw = hm.content.trim();
    const resolved = /^run:/i.test(raw) ? raw : (videoMacros.get(raw) || '');
    if (/^run:/i.test(resolved)) {
      const f = resolved.replace(/^run:/i, '').trim();
      if (f) files.add(f);
    }
  }
  for (const um of extractLatexMacro(cleanTex, 'url')) {
    const raw = um.content.trim();
    if (/^run:/i.test(raw)) {
      const f = raw.replace(/^run:/i, '').trim();
      if (f) files.add(f);
    }
  }
  return Array.from(files);
}

function collectSlidesInputFiles(rootDir, slidesDir, buildDir = null, jobName = 'apresentacao', texContent = '') {
  const baseDir = buildDir || resolveSlidesBuildDir(slidesDir);
  const fdbPath = path.join(baseDir, `${jobName}.fdb_latexmk`);
  const fdbEntries = fs.existsSync(fdbPath)
    ? parseFdbLatexmk(fs.readFileSync(fdbPath, 'utf-8'), slidesDir)
    : new Map();

  const mandatory = [
    path.join(slidesDir, 'apresentacao.tex'),
    path.join(slidesDir, 'tema-ifs.sty'),
    path.join(rootDir, 'src', 'metadados.tex'),
    path.join(rootDir, 'src', 'referencias.bib')
  ];

  // Fallback de imagens quando .fdb_latexmk não existe (ex.: após slides-clean)
  if (texContent && fdbEntries.size === 0) {
    const cleanTex = stripLatexCommentsPreserveLines(texContent);
    const searchPaths = resolveGraphicsPaths(cleanTex, slidesDir);
    for (const inc of extractLatexMacro(cleanTex, 'includegraphics\\*?', { allowOptional: true })) {
      const target = inc.content.trim();
      if (!target || /#1/.test(target)) continue;
      const resolved = resolveImageFile(target, searchPaths);
      if (resolved) mandatory.push(resolved);
    }
  }

  const allPaths = new Set([...mandatory.filter(f => fs.existsSync(f)), ...fdbEntries.keys()]);
  return {
    hasFdb: fdbEntries.size > 0,
    fdbPath,
    fdbEntries,
    files: Array.from(allPaths)
  };
}

function inspectPdfBasicMetadata(pdfBuffer) {
  if (!pdfBuffer) {
    return {
      exists: false,
      sizeBytes: 0,
      widthPt: null,
      heightPt: null,
      aspectRatio: null,
      aspectLabel: null,
      pageCountEstimate: null
    };
  }
  const latin = pdfBuffer.toString('latin1');
  let widthPt = null;
  let heightPt = null;
  let aspectRatio = null;
  let aspectLabel = null;
  const mbMatch = latin.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
  if (mbMatch) {
    const x0 = parseFloat(mbMatch[1]);
    const y0 = parseFloat(mbMatch[2]);
    const x1 = parseFloat(mbMatch[3]);
    const y1 = parseFloat(mbMatch[4]);
    widthPt = Math.round(Math.abs(x1 - x0) * 100) / 100;
    heightPt = Math.round(Math.abs(y1 - y0) * 100) / 100;
    if (heightPt > 0) {
      aspectRatio = Math.round((widthPt / heightPt) * 1000) / 1000;
      if (aspectRatio >= 3.2 && aspectRatio <= 3.9) aspectLabel = '32:9';
      else if (aspectRatio >= 1.65 && aspectRatio <= 1.9) aspectLabel = '16:9';
      else if (aspectRatio >= 1.25 && aspectRatio <= 1.45) aspectLabel = '4:3';
      else aspectLabel = `${aspectRatio}:1`;
    }
  }
  const pageMatches = latin.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
  return {
    exists: true,
    sizeBytes: pdfBuffer.length,
    widthPt,
    heightPt,
    aspectRatio,
    aspectLabel,
    pageCountEstimate: pageMatches ? pageMatches.length : null
  };
}

function detectCompiledVariant({ profile, logContent = '', auxContent = '', navAudit = null, pdfMeta = null }) {
  const hasPgfPagesInLog = /(?:Package:\s*pgfpages|pgfpages\.sty|pgfpages@shipoutshipoutbox)/i.test(logContent);
  const aspectRatio = pdfMeta ? pdfMeta.aspectRatio : null;
  const isWide32x9 = aspectRatio !== null && aspectRatio > 2.6;
  const isAspect16x9 = aspectRatio !== null && aspectRatio >= 1.65 && aspectRatio <= 1.9;
  const auxAbsMatch = String(auxContent || '').match(/\\gdef\s*\\@abspage@last\{(\d+)\}/);
  const auxAbsPageLast = auxAbsMatch ? parseInt(auxAbsMatch[1], 10) : null;
  const logPagesMatch = String(logContent || '').match(/Output written on [\s\S]*?\([\s\r\n]*(\d+)\s+pages?/i);
  const logPages = logPagesMatch ? parseInt(logPagesMatch[1], 10) : null;
  const pdfPages = logPages || (pdfMeta ? pdfMeta.pageCountEstimate : null);
  const navDocPages = navAudit ? navAudit.documentPages : null;

  if (profile.family === 'normal') {
    return {
      compiledMode: 'normal',
      hasNotes: false,
      isSecondScreen: false,
      isIntercalado: false,
      aspectLabel: (pdfMeta && pdfMeta.aspectLabel) || '16:9',
      expectedAspectLabel: '16:9',
      aspectMismatch: Boolean(pdfMeta && pdfMeta.aspectRatio !== null && !isAspect16x9),
      modeMismatch: false,
      auxAbsPageLast,
      physicalPages: pdfPages
    };
  }

  let compiledMode = 'unknown';
  if (hasPgfPagesInLog || isWide32x9) {
    compiledMode = 'secondscreen';
  } else if (pdfMeta && pdfMeta.exists) {
    if (isAspect16x9 && ((pdfPages && navDocPages && pdfPages > navDocPages) || (auxAbsPageLast && navDocPages && auxAbsPageLast > navDocPages))) {
      compiledMode = 'intercalado';
    } else if (isAspect16x9 && logContent && !hasPgfPagesInLog && pdfPages && auxAbsPageLast && pdfPages === auxAbsPageLast) {
      // Caso de fallback caso .nav tenha sido limpo: sem pgfpages + 16:9 com log de notas
      compiledMode = 'intercalado';
    } else if (isAspect16x9 && !logContent && pdfPages && pdfMeta.sizeBytes > 0) {
      // Se só existe o PDF (pós slides-clean): compara com PDF normal se houver
      compiledMode = 'intercalado';
    }
  }

  const isSecondScreen = compiledMode === 'secondscreen';
  const isIntercalado = compiledMode === 'intercalado';
  const expectedMode = profile.expectedNotesMode;
  const modeMismatch = Boolean(expectedMode && compiledMode !== 'unknown' && compiledMode !== expectedMode);
  const expectedAspectLabel = (expectedMode === 'secondscreen' || (!expectedMode && isSecondScreen)) ? '32:9' : '16:9';
  const aspectMismatch = Boolean(
    pdfMeta && pdfMeta.aspectRatio !== null && compiledMode !== 'unknown' &&
    ((isSecondScreen && !isWide32x9) || (isIntercalado && !isAspect16x9))
  );

  return {
    compiledMode,
    hasNotes: isSecondScreen || isIntercalado,
    isSecondScreen,
    isIntercalado,
    aspectLabel: (pdfMeta && pdfMeta.aspectLabel) || null,
    expectedAspectLabel,
    aspectMismatch,
    modeMismatch,
    auxAbsPageLast,
    physicalPages: pdfPages
  };
}

function inspectTargetChanges(rootDir, slidesDir, profile, { texContent = '', compiledVariant = null } = {}) {
  const pdfPath = path.join(profile.buildDir, `${profile.jobName}.pdf`);
  const logPath = path.join(profile.buildDir, `${profile.jobName}.log`);
  const runXmlPath = path.join(profile.buildDir, `${profile.jobName}.run.xml`);
  const relPdf = path.relative(rootDir, pdfPath).replace(/\\/g, '/');
  const relLog = path.relative(rootDir, logPath).replace(/\\/g, '/');

  const reasons = [];
  const changedFiles = [];
  const videoSyncPending = [];
  const inputInfo = collectSlidesInputFiles(rootDir, slidesDir, profile.buildDir, profile.jobName, texContent);

  const hasPdf = fs.existsSync(pdfPath);
  const hasLog = fs.existsSync(logPath);
  const hasRunXml = fs.existsSync(runXmlPath);

  if (!hasPdf) reasons.push(`PDF ausente (${relPdf})`);
  if (!hasLog) reasons.push(`log ausente (${relLog})`);

  if (compiledVariant && compiledVariant.modeMismatch) {
    reasons.push(
      `modo compilado divergente: disco está em "${compiledVariant.compiledMode}", mas o alvo exige "${profile.expectedNotesMode}"`
    );
  }

  if (hasPdf && hasLog) {
    const refMtimeMs = Math.min(fs.statSync(pdfPath).mtimeMs, fs.statSync(logPath).mtimeMs);
    for (const absFile of inputInfo.files) {
      if (!fs.existsSync(absFile)) continue;
      const rel = path.relative(rootDir, absFile).replace(/\\/g, '/');
      const fdbEntry = inputInfo.fdbEntries.get(absFile);
      const stat = fs.statSync(absFile);
      const deltaSeconds = Math.round((stat.mtimeMs - refMtimeMs) / 1000);

      if (fdbEntry && fdbEntry.md5) {
        const md5Ok = matchesFdbMd5(absFile, fdbEntry.md5);
        if (md5Ok === false) {
          changedFiles.push({
            path: rel,
            reason: 'content_changed_md5',
            deltaSeconds
          });
        }
      } else if (stat.mtimeMs > refMtimeMs + 1500) {
        changedFiles.push({
          path: rel,
          reason: 'newer_mtime',
          deltaSeconds
        });
      }
    }

    if (changedFiles.length > 0) {
      const names = changedFiles.slice(0, 4).map(f => f.path).join(', ');
      const extra = changedFiles.length > 4 ? ` (+${changedFiles.length - 4})` : '';
      reasons.push(`arquivo(s) alterado(s) após último build: ${names}${extra}`);
    }
  }

  // Checa se algum vídeo run: existente em slides/resources/ não está sincronizado em buildDir
  const runFiles = collectActiveRunFiles(texContent);
  const resourcesDir = path.join(slidesDir, 'resources');
  for (const rf of runFiles) {
    const srcVid = path.resolve(resourcesDir, rf);
    const dstVid = path.resolve(profile.buildDir, rf);
    if (fs.existsSync(srcVid) && fs.statSync(srcVid).isFile()) {
      let needSync = false;
      let syncReason = 'missing_next_to_pdf';
      if (!fs.existsSync(dstVid)) {
        needSync = true;
      } else {
        const srcStat = fs.statSync(srcVid);
        const dstStat = fs.statSync(dstVid);
        if (srcStat.size !== dstStat.size) {
          needSync = true;
          syncReason = 'size_mismatch';
        } else if (srcStat.mtimeMs > dstStat.mtimeMs + 1500) {
          const sMd5 = computeFileMd5(srcVid);
          const dMd5 = computeFileMd5(dstVid);
          if (sMd5 && dMd5 && sMd5 !== dMd5) {
            needSync = true;
            syncReason = 'content_changed_md5';
          }
        }
      }
      if (needSync) {
        videoSyncPending.push({
          file: rf,
          reason: syncReason,
          source: path.relative(rootDir, srcVid).replace(/\\/g, '/'),
          target: path.relative(rootDir, dstVid).replace(/\\/g, '/')
        });
      }
    }
  }
  if (videoSyncPending.length > 0) {
    reasons.push(`vídeo(s) pendente(s) de cópia para ${path.relative(rootDir, profile.buildDir).replace(/\\/g, '/')}: ${videoSyncPending.map(v => v.file).join(', ')}`);
  }

  let runXmlUnconverged = false;
  if (hasRunXml) {
    try {
      runXmlUnconverged = /active="1"/.test(fs.readFileSync(runXmlPath, 'utf-8'));
      if (runXmlUnconverged) {
        reasons.push(`compilação anterior não convergiu (${profile.jobName}.run.xml ativo)`);
      }
    } catch (e) {}
  }

  const onlyVideoSync = hasPdf && hasLog && changedFiles.length === 0 && !runXmlUnconverged &&
    !(compiledVariant && compiledVariant.modeMismatch) && videoSyncPending.length > 0;

  const recommendedMode = profile.expectedNotesMode ||
    (compiledVariant && (compiledVariant.compiledMode === 'intercalado' || compiledVariant.compiledMode === 'secondscreen')
      ? compiledVariant.compiledMode
      : 'secondscreen');
  const recommendedCommand = profile.family === 'normal'
    ? '.\\make.bat slides'
    : (recommendedMode === 'intercalado' ? '.\\make.bat slides-notas intercalado' : '.\\make.bat slides-notas');

  return {
    target: profile.id,
    compiledMode: compiledVariant ? compiledVariant.compiledMode : 'unknown',
    expectedMode: profile.expectedNotesMode || (profile.family === 'normal' ? 'normal' : null),
    modeMismatch: Boolean(compiledVariant && compiledVariant.modeMismatch),
    hasFdb: inputInfo.hasFdb,
    hasPdf,
    hasLog,
    stale: reasons.length > 0,
    onlyVideoSync,
    reasons,
    changedFiles,
    videoSyncPending,
    runXmlUnconverged,
    recommendedCommand
  };
}

function syncLocalVideosToBuildDir(slidesDir, buildDir, texContent) {
  const synced = [];
  const resourcesDir = path.join(slidesDir, 'resources');
  const runFiles = collectActiveRunFiles(texContent);
  fs.mkdirSync(buildDir, { recursive: true });
  for (const rf of runFiles) {
    const srcVid = path.resolve(resourcesDir, rf);
    const dstVid = path.resolve(buildDir, rf);
    if (fs.existsSync(srcVid) && fs.statSync(srcVid).isFile()) {
      fs.mkdirSync(path.dirname(dstVid), { recursive: true });
      fs.copyFileSync(srcVid, dstVid);
      synced.push(rf);
    }
  }
  return synced;
}

function ensureFreshSlidesBuild(rootDir, slidesDir, profile, options, initialChanges, compiledVariant) {
  const logPath = path.join(profile.buildDir, `${profile.jobName}.log`);
  const pdfPath = path.join(profile.buildDir, `${profile.jobName}.pdf`);

  if (options.noBuild) {
    return {
      autoBuilt: false,
      videoSynced: [],
      reason: null,
      notesModeBuilt: null,
      buildOk: fs.existsSync(logPath) && fs.existsSync(pdfPath),
      buildDir: profile.buildDir,
      jobName: profile.jobName
    };
  }

  if (!initialChanges.stale) {
    return {
      autoBuilt: false,
      videoSynced: [],
      reason: null,
      notesModeBuilt: null,
      buildOk: true,
      buildDir: profile.buildDir,
      jobName: profile.jobName
    };
  }

  const texPath = path.join(slidesDir, 'apresentacao.tex');
  const texContent = fs.existsSync(texPath) ? fs.readFileSync(texPath, 'utf-8') : '';

  // Caso rápido: só faltava copiar vídeo(s) para buildDir
  if (initialChanges.onlyVideoSync) {
    const synced = syncLocalVideosToBuildDir(slidesDir, profile.buildDir, texContent);
    if (!options.json && synced.length > 0) {
      console.log(`\n${C.cyan}📦 Vídeo(s) sincronizado(s) para ${path.relative(rootDir, profile.buildDir).replace(/\\/g, '/')}:${C.reset} ${synced.join(', ')}`);
    }
    return {
      autoBuilt: false,
      videoSynced: synced,
      reason: initialChanges.reasons.join('; '),
      notesModeBuilt: null,
      buildOk: true,
      buildDir: profile.buildDir,
      jobName: profile.jobName
    };
  }

  const reason = initialChanges.reasons.join('; ');
  const probe = spawnSync('latexmk', ['--version'], { cwd: rootDir, stdio: 'pipe', encoding: 'utf-8' });
  if (probe.error) {
    return {
      autoBuilt: false,
      videoSynced: [],
      reason,
      notesModeBuilt: null,
      buildOk: fs.existsSync(logPath),
      compilerMissing: true,
      buildDir: profile.buildDir,
      jobName: profile.jobName
    };
  }

  fs.mkdirSync(profile.buildDir, { recursive: true });
  let notesModeBuilt = null;
  let latexArgs;
  let cmdLabel;

  if (profile.family === 'notas') {
    notesModeBuilt = profile.expectedNotesMode ||
      (compiledVariant && (compiledVariant.compiledMode === 'intercalado' || compiledVariant.compiledMode === 'secondscreen')
        ? compiledVariant.compiledMode
        : 'secondscreen');
    latexArgs = [
      '-pdf', '-silent', '-interaction=nonstopmode',
      ...(initialChanges.modeMismatch ? ['-g'] : []),
      `-usepretex=\\def\\ifscomnotas{1}\\def\\ifsnotamodo{${notesModeBuilt}}`,
      `-outdir=${profile.outDirArg}`,
      `-jobname=${profile.jobName}`,
      '-cd', path.join('slides', 'apresentacao.tex')
    ];
    cmdLabel = `latexmk${initialChanges.modeMismatch ? ' -g' : ''} -usepretex=...(${notesModeBuilt}) -outdir=${profile.outDirArg} -jobname=${profile.jobName} -cd slides/apresentacao.tex`;
  } else {
    latexArgs = [
      '-pdf', '-silent', '-interaction=nonstopmode',
      `-outdir=${profile.outDirArg}`,
      '-cd', path.join('slides', 'apresentacao.tex')
    ];
    cmdLabel = `latexmk -outdir=${profile.outDirArg} -cd slides/apresentacao.tex`;
  }

  if (!options.json) {
    console.log(`\n${C.cyan}⚙️  Auto-build (${profile.id}) acionado:${C.reset} ${reason}`);
    console.log(`${C.gray}   Executando ${cmdLabel}...${C.reset}`);
  }

  const res = spawnSync(
    'latexmk',
    latexArgs,
    {
      cwd: rootDir,
      env: { ...process.env, max_print_line: '10000' },
      stdio: 'pipe',
      encoding: 'utf-8',
      timeout: 180000
    }
  );

  const ok = !res.error && res.status === 0;
  if (ok && notesModeBuilt) {
    try {
      fs.writeFileSync(path.join(profile.buildDir, '.notes-mode'), `${notesModeBuilt}\n`, 'utf-8');
    } catch (e) {}
  }
  const synced = ok ? syncLocalVideosToBuildDir(slidesDir, profile.buildDir, texContent) : [];

  return {
    autoBuilt: true,
    videoSynced: synced,
    reason,
    notesModeBuilt,
    buildOk: ok,
    exitCode: res.status,
    buildDir: profile.buildDir,
    jobName: profile.jobName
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
  if (pkg === 'multimedia' && /movie file.*could not be found/i.test(message)) {
    return { code: 'MULTIMEDIA_MOVIE_EXTERNAL', known: true, pkg, message: full, hint: 'Aviso esperado quando o vídeo fica em slides/resources/ e é copiado ao lado do PDF compilado.' };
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
 * Analisa <jobName>.log e <jobName>.blg cobrindo Overfull/Underfull, erros fatais,
 * Missing character, pdfTeX warning (agrupando pgfpages em secondscreen),
 * citações/referências indefinidas e avisos/erros do Biber.
 */
function parseSlidesLog(logContent, blgContent = '', options = {}) {
  const logStr = String(logContent || '');
  const lines = logStr.split(/\r?\n/);
  const isSecondScreen = options.isSecondScreen !== undefined
    ? Boolean(options.isSecondScreen)
    : /(?:Package:\s*pgfpages|pgfpages\.sty|pgfpages@shipoutshipoutbox)/i.test(logStr);

  let currentPage = 0;

  const result = {
    pages: null,
    isSecondScreen,
    compilationErrors: [],
    boxIssues: [],
    overfullHbox: [],
    underfullHbox: [],
    overfullVbox: [],
    underfullVbox: [],
    missingCharacters: [],
    undefinedCitations: [],
    undefinedReferences: [],
    blgErrors: [],
    blgWarnings: [],
    knownStructuralWarnings: [],
    actionableWarnings: []
  };

  const seenKnown = new Map();
  const seenActionable = new Set();
  const seenMissingCit = new Set();
  const seenMissingRef = new Set();

  const recordKnown = (entry) => {
    if (seenKnown.has(entry.code)) {
      const existing = seenKnown.get(entry.code);
      existing.count = (existing.count || 1) + 1;
      if (entry.baseHint) {
        existing.hint = `${entry.baseHint} (${existing.count} ocorrência(s)).`;
      }
    } else {
      const cloned = { ...entry, count: 1 };
      if (cloned.baseHint) cloned.hint = `${cloned.baseHint} (1 ocorrência).`;
      seenKnown.set(entry.code, cloned);
      result.knownStructuralWarnings.push(cloned);
    }
  };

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

    // Missing character (ex.: emojis/glifos Unicode não suportados em pdflatex)
    const missingCharMatch = line.match(/^Missing character:\s*(.*)$/i);
    if (missingCharMatch) {
      const msg = missingCharMatch[1].trim();
      const page = currentPage > 0 ? currentPage + 1 : null;
      result.missingCharacters.push({ line: i + 1, page, message: msg });
      const key = `MISSING_CHARACTER:${msg.slice(0, 60)}`;
      if (!seenActionable.has(key)) {
        seenActionable.add(key);
        result.actionableWarnings.push({
          code: 'MISSING_CHARACTER',
          known: false,
          pkg: 'font',
          page,
          message: `Missing character${page ? ` (pág. ${page})` : ''}: ${msg}`
        });
      }
      continue;
    }

    // pdfTeX warning (multi-linha)
    const pdftexMatch = line.match(/^pdfTeX warning\s*\(([^)]+)\):\s*(.*)$/i);
    if (pdftexMatch) {
      const subPkg = pdftexMatch[1].trim();
      let msg = pdftexMatch[2].trim();
      let j = i + 1;
      while (j < lines.length && j <= i + 4) {
        const nextLine = lines[j];
        const nt = nextLine.trim();
        if (!nt || /^[\\\[\]{}]|^l\.\d+|^pdfTeX warning|^Package\s|^LaTeX\s|^(?:Overfull|Underfull)\s+\\(?:hbox|vbox)|^Missing character:|^!\s/i.test(nt)) break;
        const needsSpace = !msg.endsWith('-') && (nt.startsWith('(') || /[),.;:]$/.test(msg) || nextLine.startsWith(' '));
        msg += needsSpace ? ' ' + nt : nt;
        j++;
      }
      const isPgfDest = isSecondScreen && /destination with the same identifier\s*\(name\{(?:Navigation\d+|page\.\d+)\}\)/i.test(msg);
      if (isPgfDest) {
        recordKnown({
          code: 'PGFPAGES_DUPLICATE_DEST',
          known: true,
          pkg: 'pgfpages',
          message: `pdfTeX warning (${subPkg}): âncoras duplicadas Navigation/page no modo secondscreen`,
          baseHint: 'Aviso estrutural esperado do pgfpages em modo secondscreen (32:9)'
        });
      } else {
        const key = `PDFTEX:${subPkg}:${msg.slice(0, 80)}`;
        if (!seenActionable.has(key)) {
          seenActionable.add(key);
          result.actionableWarnings.push({
            code: `PDFTEX_${subPkg.toUpperCase()}_WARNING`,
            known: false,
            pkg: `pdftex:${subPkg}`,
            message: `pdfTeX warning (${subPkg}): ${msg}`
          });
        }
      }
      i = j - 1;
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
      let page;
      if (explicitPageMatch) {
        const rawP = parseInt(explicitPageMatch[1], 10);
        page = isSecondScreen ? Math.max(1, rawP - 1) : rawP;
      } else {
        page = currentPage > 0 ? currentPage + 1 : 1;
      }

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
        recordKnown(classified);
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

    // Atualiza página física atual (shipout) após processar o conteúdo da linha
    const pageMarkers = extractPageMarkersFromLine(line);
    if (pageMarkers.length > 0 && !/^(?:Package|Class|File|Document Class|\(|\*)/.test(line.trim())) {
      const lastRaw = pageMarkers[pageMarkers.length - 1];
      const phys = isSecondScreen ? lastRaw - 1 : lastRaw;
      if (phys === currentPage + 1 || (currentPage === 0 && phys === 1)) {
        currentPage = phys;
      }
    }
  }

  // Checa .blg (Biber): entradas ausentes + ERROR/WARN
  if (blgContent) {
    const blgLines = String(blgContent).split(/\r?\n/);
    for (const bl of blgLines) {
      const missingEntry = bl.match(/I didn't find a database entry for '([^']+)'/i);
      if (missingEntry && !seenMissingCit.has(missingEntry[1])) {
        seenMissingCit.add(missingEntry[1]);
        result.undefinedCitations.push({ key: missingEntry[1], raw: `biber: ${bl.trim()}` });
      }
      const ewMatch = bl.match(/^\[\d+\]\s+[^:]+:\d+>\s+(ERROR|WARN)\s*-\s*(.+)$/i);
      if (ewMatch) {
        const level = ewMatch[1].toUpperCase();
        const msg = ewMatch[2].trim();
        if (level === 'ERROR') {
          result.blgErrors.push({ message: msg, raw: bl.trim() });
        } else {
          result.blgWarnings.push({ message: msg, raw: bl.trim() });
          const key = `BIBER_WARN:${msg.slice(0, 80)}`;
          if (!seenActionable.has(key)) {
            seenActionable.add(key);
            result.actionableWarnings.push({
              code: 'BIBER_WARNING',
              known: false,
              pkg: 'biber',
              message: `Biber WARN: ${msg}`
            });
          }
        }
      }
    }
  }

  const outMatch = logStr.match(/Output written on [\s\S]*?\([\s\r\n]*(\d+)\s+pages?/i);
  if (outMatch) result.pages = parseInt(outMatch[1], 10);

  return result;
}

function parseNavFile(navContent) {
  const text = String(navContent || '');
  const frames = [];
  const sections = [];
  let currentSection = null;
  let documentPages = null;
  let insertTotalFrameNumber = null;

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const secMatch = line.match(/\\sectionentry\s*\{(\d+)\}\s*\{([^}]*)\}\s*\{(\d+)\}/);
    if (secMatch) {
      currentSection = {
        num: parseInt(secMatch[1], 10),
        title: secMatch[2].trim(),
        startPage: parseInt(secMatch[3], 10)
      };
      sections.push(currentSection);
      continue;
    }
    const fpMatch = line.match(/\\beamer@framepages\s*\{(\d+)\}\s*\{(\d+)\}/);
    if (fpMatch) {
      const startPage = parseInt(fpMatch[1], 10);
      const endPage = parseInt(fpMatch[2], 10);
      frames.push({
        frameIndex: frames.length + 1,
        startPage,
        endPage,
        pageCount: endPage - startPage + 1,
        sectionNum: currentSection ? currentSection.num : 0,
        sectionTitle: currentSection ? currentSection.title : null
      });
      continue;
    }
    const dpMatch = line.match(/\\beamer@documentpages\s*\{(\d+)\}/);
    if (dpMatch) documentPages = parseInt(dpMatch[1], 10);
    const tfMatch = line.match(/\\gdef\s*\\inserttotalframenumber\s*\{(\d+)\}/);
    if (tfMatch) insertTotalFrameNumber = parseInt(tfMatch[1], 10);
  }

  return {
    exists: Boolean(text.trim()),
    framesCount: frames.length,
    documentPages,
    insertTotalFrameNumber,
    sections,
    frames
  };
}

function mapPageToFrame(page, { navAudit = null, notesAudit = null, compiledMode = 'normal', totalPdfPages = null } = {}) {
  if (!page || page < 1) return null;
  let logicalPage = page;
  let isNotePage = false;

  if (compiledMode === 'intercalado') {
    const navDocPages = navAudit && navAudit.documentPages;
    if (navDocPages && totalPdfPages && totalPdfPages === navDocPages * 2) {
      isNotePage = page % 2 === 0;
      logicalPage = Math.ceil(page / 2);
    } else if (navDocPages && page <= navDocPages * 2) {
      isNotePage = page % 2 === 0;
      logicalPage = Math.ceil(page / 2);
    }
  }

  let frameIndex = null;
  let sectionTitle = null;
  if (navAudit && navAudit.frames && navAudit.frames.length > 0) {
    const hit = navAudit.frames.find(f => logicalPage >= f.startPage && logicalPage <= f.endPage);
    if (hit) {
      frameIndex = hit.frameIndex;
      sectionTitle = hit.sectionTitle;
    }
  }

  let frameCode = frameIndex ? String(frameIndex) : null;
  let frameTitle = null;
  if (frameIndex && notesAudit && Array.isArray(notesAudit.frames) && notesAudit.frames[frameIndex - 1]) {
    const nf = notesAudit.frames[frameIndex - 1];
    frameCode = nf.code;
    frameTitle = nf.titulo;
  }

  return {
    page,
    logicalPage,
    frameIndex,
    frameCode,
    frameTitle,
    sectionTitle,
    isNotePage
  };
}

function auditAuxAndBbl(auxContent = '', bblBuffer = null) {
  const auxStr = String(auxContent || '');
  const auxMainMatch = auxStr.match(/\\gdef\s*\\ifsmainframenumber\{(\d+)\}/);
  const auxAbsMatch = auxStr.match(/\\gdef\s*\\@abspage@last\{(\d+)\}/);
  const expectedBblMd5Match = auxStr.match(/\\abx@aux@read@bbl@mdfivesum\{([0-9A-Fa-f]{32})\}/);

  const citedSet = new Set();
  const citeRe = /\\abx@aux@cite\{\d+\}\{([^}]+)\}/g;
  let m;
  while ((m = citeRe.exec(auxStr)) !== null) {
    citedSet.add(m[1].trim());
  }
  const citedKeys = Array.from(citedSet).sort();

  const bblEntries = [];
  const bblSet = new Set();
  let actualBblMd5 = null;
  if (bblBuffer && bblBuffer.length > 0) {
    actualBblMd5 = crypto.createHash('md5').update(bblBuffer).digest('hex').toUpperCase();
    const bblStr = bblBuffer.toString('utf-8');
    const entryRe = /\\entry\{([^}]+)\}\{([^}]+)\}/g;
    let em;
    while ((em = entryRe.exec(bblStr)) !== null) {
      const key = em[1].trim();
      bblSet.add(key);
      bblEntries.push({ key, type: em[2].trim() });
    }
  }

  const expectedBblMd5 = expectedBblMd5Match ? expectedBblMd5Match[1].toUpperCase() : null;
  const bblHashMatch = (expectedBblMd5 && actualBblMd5) ? (expectedBblMd5 === actualBblMd5) : null;
  const missingInBbl = citedKeys.filter(k => bblSet.size > 0 && !bblSet.has(k));

  return {
    auxMainFrames: auxMainMatch ? parseInt(auxMainMatch[1], 10) : null,
    auxAbsPageLast: auxAbsMatch ? parseInt(auxAbsMatch[1], 10) : null,
    citedCount: citedKeys.length,
    citedKeys,
    bblCount: bblEntries.length,
    expectedBblMd5,
    actualBblMd5,
    bblHashMatch,
    missingInBbl
  };
}

function auditRunXml(runXmlContent = '') {
  const xml = String(runXmlContent || '');
  if (!xml.trim()) {
    return {
      exists: false,
      converged: null,
      needsLatexRerun: false,
      needsBiberRerun: false,
      activeRequests: []
    };
  }
  const activeRequests = [];
  let needsLatexRerun = false;
  let needsBiberRerun = false;
  const reqRe = /<(internal|external)\s+([^>]*active="1"[^>]*)>/gi;
  let rm;
  while ((rm = reqRe.exec(xml)) !== null) {
    const kind = rm[1].toLowerCase();
    const pkgMatch = rm[2].match(/package="([^"]+)"/i);
    const pkg = pkgMatch ? pkgMatch[1] : 'unknown';
    activeRequests.push({ kind, pkg });
    if (kind === 'internal') needsLatexRerun = true;
    if (kind === 'external' && /biblatex|biber/i.test(pkg)) needsBiberRerun = true;
  }
  return {
    exists: true,
    converged: activeRequests.length === 0,
    needsLatexRerun,
    needsBiberRerun,
    activeRequests
  };
}

function auditSlidesPdfGeometry(pdfPath, { compiledVariant = null, navAudit = null, notesAudit = null, totalPdfPages = null } = {}) {
  if (!pdfPath || !fs.existsSync(pdfPath)) {
    return { available: false, engine: null, reason: 'PDF ausente', overflows: [], pageStats: [] };
  }

  let pages = null;
  let engine = null;
  if (commandExists('pdftotext', ['-v'])) {
    pages = extractWithPoppler(pdfPath);
    if (pages) engine = 'pdftotext -bbox-layout';
  }
  if (!pages) {
    const pyCmd = detectPythonWithFitz();
    if (pyCmd) {
      pages = extractWithPyMuPDF(pyCmd, pdfPath);
      if (pages) engine = 'PyMuPDF (fitz)';
    }
  }
  if (!pages) {
    return {
      available: false,
      engine: null,
      reason: 'pdftotext/PyMuPDF indisponível ou não configurado neste ambiente',
      overflows: [],
      pageStats: []
    };
  }

  const tol = 1.5;
  const isSecondScreen = Boolean(compiledVariant && compiledVariant.isSecondScreen);
  const compiledMode = compiledVariant ? compiledVariant.compiledMode : 'normal';
  const overflows = [];
  const pageStats = [];

  for (const pg of pages) {
    const w = pg.width;
    const h = pg.height;
    const halfW = w / 2;
    const mapping = mapPageToFrame(pg.page, {
      navAudit,
      notesAudit,
      compiledMode,
      totalPdfPages: totalPdfPages || pages.length
    });
    let wordCount = 0;

    for (const blk of pg.blocks || []) {
      for (const ln of blk.lines || []) {
        const txt = String(ln.text || '').trim();
        if (!txt) continue;
        wordCount += txt.split(/\s+/).filter(Boolean).length;

        const outLeft = ln.xMin < -tol;
        const outRight = ln.xMax > w + tol;
        const outTop = ln.yMin < -tol;
        const outBottom = ln.yMax > h + tol;

        if (outLeft || outRight || outTop || outBottom) {
          const edges = [];
          if (outLeft) edges.push(`esquerda (${ln.xMin.toFixed(1)}pt)`);
          if (outRight) edges.push(`direita (${(ln.xMax - w).toFixed(1)}pt)`);
          if (outTop) edges.push(`topo (${ln.yMin.toFixed(1)}pt)`);
          if (outBottom) edges.push(`base (${(ln.yMax - h).toFixed(1)}pt)`);
          overflows.push({
            page: pg.page,
            kind: 'edge_overflow',
            edges,
            snippet: txt.slice(0, 70),
            frameCode: mapping ? mapping.frameCode : null,
            frameTitle: mapping ? mapping.frameTitle : null,
            isNotePage: mapping ? mapping.isNotePage : false
          });
        } else if (isSecondScreen && ln.xMin < halfW - 10 && ln.xMax > halfW + tol) {
          // Texto do slide (metade esquerda) invadindo painel de notas (metade direita)
          overflows.push({
            page: pg.page,
            kind: 'cross_pane_overflow',
            edges: [`divisória central (+${(ln.xMax - halfW).toFixed(1)}pt)`],
            snippet: txt.slice(0, 70),
            frameCode: mapping ? mapping.frameCode : null,
            frameTitle: mapping ? mapping.frameTitle : null,
            isNotePage: false
          });
        }
      }
    }

    pageStats.push({
      page: pg.page,
      widthPt: Math.round(w * 100) / 100,
      heightPt: Math.round(h * 100) / 100,
      wordCount,
      frameCode: mapping ? mapping.frameCode : null,
      isNotePage: mapping ? mapping.isNotePage : false
    });
  }

  return {
    available: true,
    engine,
    pagesInspected: pages.length,
    overflows,
    pageStats
  };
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
function auditSlidesSource(texContent, { slidesDir, rootDir, buildDir = null, temaStyContent = '', auxContent = '', pdfBuffer = null }) {
  const cleanTex = stripLatexCommentsPreserveLines(texContent);
  const cleanSty = stripLatexCommentsPreserveLines(temaStyContent);
  const searchPaths = resolveGraphicsPaths(cleanTex, slidesDir);
  const targetBuildDir = buildDir || resolveSlidesBuildDir(slidesDir);

  // 1. Figuras (\includegraphics)
  const images = { found: [], uniqueFound: [], missing: [] };
  const uniqueResolvedSet = new Set();
  const incMatches = extractLatexMacro(cleanTex, 'includegraphics\\*?', { allowOptional: true });
  for (const inc of incMatches) {
    const target = inc.content.trim();
    if (!target || /#1/.test(target)) continue;
    const resolved = resolveImageFile(target, searchPaths);
    if (resolved) {
      const rel = path.relative(rootDir, resolved).replace(/\\/g, '/');
      images.found.push({ target, line: inc.line, resolved: rel });
      if (!uniqueResolvedSet.has(rel)) {
        uniqueResolvedSet.add(rel);
        images.uniqueFound.push(rel);
      }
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
    missingNextToPdf: [],
    launchActionsCount: 0,
    launchActionMissing: false
  };
  const resourcesDir = path.join(slidesDir, 'resources');
  for (const vr of videoRefs) {
    const filePart = vr.raw.replace(/^run:/i, '').trim();
    if (!filePart) continue;
    const inResources = path.resolve(resourcesDir, filePart);
    const nextToPdf = path.resolve(targetBuildDir, filePart);
    const hasResources = fs.existsSync(inResources) && fs.statSync(inResources).isFile();
    const hasNextToPdf = fs.existsSync(nextToPdf) && fs.statSync(nextToPdf).isFile();
    if (hasNextToPdf) {
      videos.found.push({
        target: vr.raw,
        line: vr.line,
        viaMacro: vr.viaMacro,
        resolved: path.relative(rootDir, nextToPdf).replace(/\\/g, '/'),
        sourceResolved: hasResources ? path.relative(rootDir, inResources).replace(/\\/g, '/') : null,
        nextToPdf: true
      });
    } else if (hasResources) {
      videos.missingNextToPdf.push({
        target: vr.raw,
        line: vr.line,
        viaMacro: vr.viaMacro,
        sourceResolved: path.relative(rootDir, inResources).replace(/\\/g, '/'),
        expectedNextToPdf: path.relative(rootDir, nextToPdf).replace(/\\/g, '/')
      });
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
    else if (tok === '\\begin{frame}') {
      const endIdx = cleanTex.indexOf('\\end{frame}', tm.index + tok.length);
      const sliceBody = endIdx !== -1 ? cleanTex.slice(tm.index, endIdx) : '';
      const hasPrintBib = /\\printbibliography\b|\\ifsprintbibcolunas\b/.test(sliceBody);
      if (inRefs || hasPrintBib) {
        refFrames++;
        if (!inBackup) mainFrames++;
      } else if (inBackup) {
        backupFrames++;
      } else {
        mainFrames++;
      }
    } else if (tok === '\\ifsslideencerramento') {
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

  const totalEstimated = mainFrames + backupFrames + (inRefs ? refFrames : 0);
  // Evita contagem dupla quando \printbibliography está em um frame principal (não dentro de \backupbegin/\refsbegin)
  const mainPlusBackup = mainFrames + backupFrames;
  return {
    images,
    videos,
    hyperlinks,
    frames: {
      mainFrames,
      backupFrames,
      refFrames,
      totalEstimated: Math.max(mainPlusBackup, totalEstimated),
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
    .replace(/\\times\b/g, '×')
    .replace(/\\(?:to|rightarrow)\b/g, '→')
    .replace(/\\leftarrow\b/g, '←')
    .replace(/\\leq?\b/g, '≤')
    .replace(/\\geq?\b/g, '≥')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\pm\b/g, '±')
    .replace(/\\text\s*\{([^}]*)\}\s*_\s*\{\\text\s*\{([^}]*)\}\}/g, '$1_$2')
    .replace(/\\text\s*\{([^}]*)\}/g, '$1')
    .replace(/\\\$/g, '$')
    .replace(/\\ldots\b/g, '...')
    .replace(/\\%/g, '%')
    .replace(/\\&/g, '&')
    .replace(/\\#/g, '#')
    .replace(/\\_/g, '_')
    .replace(/\\,/g, ' ')
    .replace(/\\\s+/g, ' ')
    .replace(/~/g, ' ')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/_\s+/g, '_')
    .replace(/\$([^$]+)\$/g, (_, inner) => `$${inner.trim()}$`)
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
 * Extrai chamadas \ifsnota[Tempo | Origem]{palavras}{tela}{complemento}{nao_esquecer}{transicao}
 * e converte para o formato canônico textual com 5 camadas.
 */
function extractIfsNotaCalls(source) {
  const results = [];
  const re = /\\ifsnota\b/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    let cursor = m.index + m[0].length;
    while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
    let opt = '';
    if (source[cursor] === '[') {
      let depth = 1;
      const startOpt = cursor + 1;
      cursor++;
      while (cursor < source.length && depth > 0) {
        if (source[cursor] === '\\') { cursor += 2; continue; }
        if (source[cursor] === '[') depth++;
        else if (source[cursor] === ']') depth--;
        cursor++;
      }
      if (depth === 0) opt = source.slice(startOpt, cursor - 1).trim();
    }
    const args = [];
    for (let i = 0; i < 5; i++) {
      while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
      if (source[cursor] !== '{') break;
      const grp = readBalancedGroup(source, cursor);
      if (!grp) break;
      args.push(grp.content);
      cursor = grp.endIndex;
    }
    if (args.length === 5) {
      const [kw, onScreen, compRaw, must, trans] = args;
      // Preserva \item como marcador ||ITEM|| antes do cleanLatexInlineText
      const compMarked = String(compRaw || '')
        .replace(/\\item\b/g, ' ||ITEM|| ')
        .trim();
      const parts = [];
      if (opt) parts.push(`[${opt}]`);
      if (kw.trim()) parts.push(`PALAVRAS-CHAVE: ${kw.trim()}`);
      if (onScreen.trim()) parts.push(`NA TELA: ${onScreen.trim()}`);
      if (compMarked) parts.push(`COMPLEMENTO: ${compMarked}`);
      if (must.trim()) parts.push(`NAO ESQUECER: ${must.trim()}`);
      if (trans.trim()) parts.push(`TRANSICAO: ${trans.trim()}`);
      results.push({
        start: m.index,
        endIndex: cursor,
        content: parts.join('\n')
      });
      re.lastIndex = cursor;
    }
  }
  return results;
}

/**
 * Audita nativamente \note{...}, \ifsnota[...]{...}, \ifsencerramentonota{...},
 * \slidefonte{...}, figuras e atalhos por frame.
 */
function auditNotesAndTraceability(texContent) {
  const cleanTex = stripLatexCommentsPreserveLines(texContent);
  const tokenRe = /\\backupbegin\b|\\refsbegin\b|\\backupend\b|\\begin\{frame\}|\\ifsencerramentonota\s*\{|\\ifsslideencerramento\b|\\note\s*\{|\\ifsnota\b/g;

  let inBackup = false;
  let inRefs = false;
  let mainSeq = 0;
  let backupSeq = 0;
  let pendingEncerramentoNotes = [];
  const frames = [];
  let tm;

  while ((tm = tokenRe.exec(cleanTex)) !== null) {
    const tok = tm[0];
    if (tok === '\\backupbegin') { inBackup = true; inRefs = false; continue; }
    if (tok === '\\refsbegin') { inRefs = true; continue; }
    if (tok === '\\backupend') { inBackup = false; inRefs = false; continue; }

    if (/^\\ifsencerramentonota\s*\{/.test(tok)) {
      const openIdx = tm.index + tok.length - 1;
      const grp = readBalancedGroup(cleanTex, openIdx);
      if (grp) {
        const innerIfs = extractIfsNotaCalls(grp.content);
        if (innerIfs.length > 0) {
          pendingEncerramentoNotes.push(...innerIfs.map(x => x.content));
        } else {
          const innerNotes = extractLatexMacro(grp.content, 'note').map(x => x.content);
          pendingEncerramentoNotes.push(...innerNotes);
        }
        tokenRe.lastIndex = grp.endIndex;
      }
      continue;
    }

    if (/^\\ifsnota\b/.test(tok)) {
      const sub = cleanTex.slice(tm.index);
      const hit = extractIfsNotaCalls(sub)[0];
      if (hit && hit.start === 0) {
        if (frames.length > 0) frames[frames.length - 1].notesRaw.push(hit.content);
        tokenRe.lastIndex = tm.index + hit.endIndex;
      }
      continue;
    }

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
        notesRaw: pendingEncerramentoNotes.slice(),
        missingImageFonte: false
      });
      pendingEncerramentoNotes = [];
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
      const images = Array.from(new Set(
        extractLatexMacro(body, 'includegraphics\\*?', { allowOptional: true })
          .map(m => m.content.trim())
          .filter(t => t && !/#1/.test(t))
      ));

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

      const notesRaw = [
        ...extractLatexMacro(body, 'note').map(m => m.content),
        ...extractIfsNotaCalls(body).map(m => m.content)
      ];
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

function parseStructuredSpeechNote(text) {
  if (!text) return null;
  const markerRe = /(PALAVRAS[- ]CHAVE|NA TELA|COMPLEMENTO(?:\s*\([^)]*\))?|N[AÃ]O ESQUECER|TRANSI[CÇ][AÃ]O)\s*:/gi;
  const matches = [];
  let m;
  while ((m = markerRe.exec(text)) !== null) {
    matches.push({ rawLabel: m[1], start: m.index, valueStart: m.index + m[0].length });
  }
  if (matches.length < 2) return null;

  const sections = {
    keywords: [],
    onScreen: '',
    complement: '',
    mustMention: '',
    transition: ''
  };

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].start : text.length;
    const val = text.slice(cur.valueStart, nextStart).trim();
    const norm = cur.rawLabel.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (norm.startsWith('PALAVRAS')) {
      sections.keywords = val
        .replace(/\.$/, '')
        .split(/\s*[;|]\s*/)
        .map(k => k.trim())
        .filter(Boolean);
    } else if (norm === 'NA TELA') {
      sections.onScreen = val;
    } else if (norm.startsWith('COMPLEMENTO')) {
      sections.complement = val;
    } else if (norm.startsWith('NAO ESQUECER')) {
      sections.mustMention = val;
    } else if (norm.startsWith('TRANSICAO')) {
      sections.transition = val.replace(/^["“]|["”]$/g, '').trim();
    }
  }
  return sections;
}

function renderSpeechNoteLines(speechText) {
  if (!speechText) return ['> *(Sem `\\note{...}` registrada para este slide.)*'];
  const parsed = parseStructuredSpeechNote(speechText);
  if (!parsed) return [`> ${speechText}`];

  const out = [];
  if (parsed.keywords.length > 0) {
    out.push(`- **Palavras-chave:** ${parsed.keywords.map(k => `\`${k}\``).join(' · ')}`);
  }
  if (parsed.onScreen) {
    out.push(`- **Na tela:** ${parsed.onScreen}`);
  }
  if (parsed.complement) {
    out.push(`- **Complemento oral (além do slide):**`);
    if (/\|\|ITEM\|\|/.test(parsed.complement)) {
      const items = parsed.complement
        .split(/\s*\|\|ITEM\|\|\s*/)
        .map(s => s.trim())
        .filter(Boolean);
      for (const it of items) out.push(`  - ${it}`);
    } else {
      out.push(`  > ${parsed.complement}`);
    }
  }
  if (parsed.mustMention) {
    out.push(`- **Não esquecer:** ${parsed.mustMention}`);
  }
  if (parsed.transition) {
    out.push(`- **Transição:** *"${parsed.transition}"*`);
  }
  return out;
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
    lines.push(...renderSpeechNoteLines(fr.speechText));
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
      lines.push(...renderSpeechNoteLines(fr.speechText));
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

function selectIssuePages({ logAudit, geometryAudit, sourceAudit, notesAudit, navAudit, compiledVariant, totalPages }) {
  const pages = new Set();
  const isValid = (p) => Number.isInteger(p) && p >= 1 && (!totalPages || p <= totalPages);

  for (const b of (logAudit && logAudit.boxIssues) || []) {
    if (isValid(b.page)) pages.add(b.page);
  }
  for (const mc of (logAudit && logAudit.missingCharacters) || []) {
    if (isValid(mc.page)) pages.add(mc.page);
  }
  for (const ov of (geometryAudit && geometryAudit.overflows) || []) {
    if (isValid(ov.page)) pages.add(ov.page);
  }

  // Mapeia frames vazios ou sem \slidefonte para páginas físicas usando .nav
  const compiledMode = compiledVariant ? compiledVariant.compiledMode : 'normal';
  const mapFrameIdxToPage = (frameIdx) => {
    if (!frameIdx || !navAudit || !navAudit.frames || !navAudit.frames[frameIdx - 1]) return null;
    const logical = navAudit.frames[frameIdx - 1].startPage;
    if (compiledMode === 'intercalado') return logical * 2 - 1;
    return logical;
  };
  for (const ef of (sourceAudit && sourceAudit.frames && sourceAudit.frames.emptyFrames) || []) {
    const pg = mapFrameIdxToPage(ef.frameIndex);
    if (isValid(pg)) pages.add(pg);
  }
  for (const mf of (notesAudit && notesAudit.missingImageFonteFrames) || []) {
    const nf = (notesAudit.frames || []).find(f => f.code === mf.code && f.line === mf.line);
    const pg = nf ? mapFrameIdxToPage(nf.index) : null;
    if (isValid(pg)) pages.add(pg);
  }

  return Array.from(pages).sort((a, b) => a - b).slice(0, 12);
}

function selectRecommendedPreviewPages(issuePages, totalPages) {
  const pages = new Set();
  if (totalPages && totalPages >= 1) pages.add(1);
  for (const p of issuePages || []) {
    if (p >= 1 && (!totalPages || p <= totalPages)) pages.add(p);
  }
  if (totalPages && totalPages >= 2) pages.add(totalPages);
  return Array.from(pages).sort((a, b) => a - b).slice(0, 12);
}

function evaluateObjectiveFailures(report, strict, options = {}) {
  const failures = [];
  const skipBuildArtifacts = Boolean(options && options.noBuild && options.roteiro);
  const relLog = (report.build && report.build.relLogPath) || 'slides/build/apresentacao/apresentacao.log';
  const relPdf = (report.build && report.build.relPdfPath) || 'slides/build/apresentacao/apresentacao.pdf';

  if (report.build.autoBuilt === true && report.build.buildOk === false) {
    failures.push(`auto-build via latexmk falhou (exit ${report.build.exitCode ?? '?'}); PDF/log podem estar desatualizados`);
  }
  if (report.changeDetection && report.changeDetection.modeMismatch) {
    failures.push(
      `modo compilado divergente em ${relPdf}: disco está em "${report.changeDetection.compiledMode}", mas foi solicitado "${report.changeDetection.expectedMode}" (rode: ${report.changeDetection.recommendedCommand})`
    );
  }
  if (report.logAudit.compilationErrors.length > 0) failures.push(`${report.logAudit.compilationErrors.length} erro(s) de compilação`);
  if (!skipBuildArtifacts && !report.build.hasLog) failures.push(`log de compilação ausente (${relLog})`);
  if (!skipBuildArtifacts && !report.build.hasPdf) failures.push(`PDF de slides ausente (${relPdf})`);
  if ((report.logAudit.blgErrors || []).length > 0) failures.push(`${report.logAudit.blgErrors.length} erro(s) do Biber (.blg)`);
  if (report.logAudit.undefinedCitations.length > 0) failures.push(`${report.logAudit.undefinedCitations.length} citação(ões) indefinida(s)`);
  if (report.logAudit.undefinedReferences.length > 0) failures.push(`${report.logAudit.undefinedReferences.length} referência(s) indefinida(s)`);
  if ((report.sourceAudit.frames.emptyFrames || []).length > 0) failures.push(`${report.sourceAudit.frames.emptyFrames.length} quadro(s) vazio(s) detectado(s)`);
  if (report.sourceAudit.images.missing.length > 0) failures.push(`${report.sourceAudit.images.missing.length} imagem(ns) ausente(s)`);
  if (report.sourceAudit.videos.missing.length > 0) failures.push(`${report.sourceAudit.videos.missing.length} vídeo(s) local(is) ausente(s)`);
  if (report.sourceAudit.videos.launchActionMissing) failures.push('link run: ativo sem ação /Launch detectada no PDF');
  if (report.sourceAudit.hyperlinks.broken.length > 0) failures.push(`${report.sourceAudit.hyperlinks.broken.length} hyperlink(s) interno(s) quebrado(s)`);

  if (strict) {
    if (report.logAudit.boxIssues.length > 0) failures.push(`[--strict] ${report.logAudit.boxIssues.length} aviso(s) Overfull/Underfull`);
    if (report.logAudit.actionableWarnings.length > 0) failures.push(`[--strict] ${report.logAudit.actionableWarnings.length} aviso(s) acionável(is) no log/rastreabilidade/artefatos`);
    if (report.metadataAudit.divergences.length > 0) failures.push(`[--strict] ${report.metadataAudit.divergences.length} divergência(s) de metadados com src/metadados.tex`);
    if (options && options.noBuild && !skipBuildArtifacts && report.changeDetection && report.changeDetection.stale) {
      failures.push(`[--strict] build desatualizado em modo --no-build (rode: ${report.changeDetection.recommendedCommand})`);
    }
  }

  return failures;
}

function runPreviewForPages(rootDir, pages, dpi, profile) {
  if (!pages || pages.length === 0) return { ran: false, pages: [], outDir: profile.previewOutDir, output: '' };
  const previewScript = path.join(__dirname, 'preview_page.js');
  const res = spawnSync(
    process.execPath,
    [previewScript, pages.join(','), profile.previewFlag, `--dpi=${dpi}`],
    { cwd: rootDir, encoding: 'utf-8', timeout: 60000 }
  );
  return {
    ran: !res.error && res.status === 0,
    pages,
    outDir: profile.previewOutDir,
    output: (res.stdout || '').trim(),
    error: res.status !== 0 ? (res.stderr || res.stdout || '').trim() : null
  };
}

function buildOtherVariantsSummary(rootDir, slidesDir, activeProfile, texContent) {
  const otherTarget = activeProfile.family === 'normal' ? 'notas' : 'normal';
  const otherProfile = resolveTargetProfile(rootDir, slidesDir, otherTarget);
  const otherPdf = path.join(otherProfile.buildDir, `${otherProfile.jobName}.pdf`);
  const otherLog = path.join(otherProfile.buildDir, `${otherProfile.jobName}.log`);
  const otherAux = path.join(otherProfile.buildDir, `${otherProfile.jobName}.aux`);
  const otherNav = path.join(otherProfile.buildDir, `${otherProfile.jobName}.nav`);

  let otherCompiled = null;
  let otherChanges = null;
  if (fs.existsSync(otherPdf) || fs.existsSync(otherLog)) {
    const oPdfBuf = fs.existsSync(otherPdf) ? fs.readFileSync(otherPdf) : null;
    const oLogStr = fs.existsSync(otherLog) ? fs.readFileSync(otherLog, 'utf-8') : '';
    const oAuxStr = fs.existsSync(otherAux) ? fs.readFileSync(otherAux, 'utf-8') : '';
    const oNavStr = fs.existsSync(otherNav) ? fs.readFileSync(otherNav, 'utf-8') : '';
    otherCompiled = detectCompiledVariant({
      profile: otherProfile,
      logContent: oLogStr,
      auxContent: oAuxStr,
      navAudit: parseNavFile(oNavStr),
      pdfMeta: inspectPdfBasicMetadata(oPdfBuf)
    });
    otherChanges = inspectTargetChanges(rootDir, slidesDir, otherProfile, {
      texContent,
      compiledVariant: otherCompiled
    });
  }

  const roteiroPath = path.join(slidesDir, 'build', 'roteiro-fala.md');
  const roteiroExists = fs.existsSync(roteiroPath);
  const texPath = path.join(slidesDir, 'apresentacao.tex');
  const metaPath = path.join(rootDir, 'src', 'metadados.tex');
  let roteiroStale = false;
  if (roteiroExists) {
    const rMtime = fs.statSync(roteiroPath).mtimeMs;
    const srcMaxMtime = Math.max(
      fs.existsSync(texPath) ? fs.statSync(texPath).mtimeMs : 0,
      fs.existsSync(metaPath) ? fs.statSync(metaPath).mtimeMs : 0
    );
    roteiroStale = srcMaxMtime > rMtime + 1500;
  }

  return {
    other: {
      target: otherTarget,
      exists: fs.existsSync(otherPdf),
      compiledMode: otherCompiled ? otherCompiled.compiledMode : 'missing',
      stale: otherChanges ? otherChanges.stale : !fs.existsSync(otherPdf),
      reasons: otherChanges ? otherChanges.reasons : ['PDF ainda não compilado'],
      path: path.relative(rootDir, otherPdf).replace(/\\/g, '/'),
      recommendedCommand: otherChanges ? otherChanges.recommendedCommand : otherProfile.buildCommandHint
    },
    roteiro: {
      exists: roteiroExists,
      stale: roteiroStale,
      path: path.relative(rootDir, roteiroPath).replace(/\\/g, '/'),
      recommendedCommand: '.\\make.bat slides-roteiro'
    }
  };
}

function buildNextActions(report, profile, options, rootDir) {
  const actions = [];
  if (options.noBuild && report.changeDetection && report.changeDetection.stale) {
    actions.push({
      priority: 'high',
      reason: report.changeDetection.modeMismatch ? 'mode_mismatch' : 'stale_build',
      command: report.changeDetection.recommendedCommand,
      message: `Recompilar o alvo "${profile.id}" antes de confiar nos artefatos atuais.`
    });
  }
  if (report.sourceAudit.videos.missingNextToPdf.length > 0) {
    actions.push({
      priority: 'high',
      reason: 'video_sync',
      command: report.changeDetection.recommendedCommand,
      message: `Sincronizar vídeo(s) ao lado do PDF em ${path.relative(rootDir, profile.buildDir).replace(/\\/g, '/')}.`
    });
  }
  if (report.convergence && report.convergence.exists && !report.convergence.converged) {
    actions.push({
      priority: 'high',
      reason: 'unconverged_build',
      command: report.changeDetection.recommendedCommand,
      message: 'Executar nova compilação para convergir referências/Biber (.run.xml ativo).'
    });
  }
  if (report.issuePages && report.issuePages.length > 0) {
    actions.push({
      priority: 'medium',
      reason: 'visual_issues',
      command: `.\\make.bat preview ${report.issuePages.join(',')} ${profile.previewFlag}`,
      message: `Inspecionar visualmente as páginas com alerta (${report.issuePages.join(', ')}).`
    });
  }
  if (report.otherVariants && report.otherVariants.other && report.otherVariants.other.exists && report.otherVariants.other.stale) {
    actions.push({
      priority: 'low',
      reason: 'other_variant_stale',
      command: report.otherVariants.other.recommendedCommand,
      message: `Outra variante (${report.otherVariants.other.target}/${report.otherVariants.other.compiledMode}) está desatualizada.`
    });
  }
  if (report.otherVariants && report.otherVariants.roteiro && report.otherVariants.roteiro.exists && report.otherVariants.roteiro.stale) {
    actions.push({
      priority: 'low',
      reason: 'roteiro_stale',
      command: report.otherVariants.roteiro.recommendedCommand,
      message: 'O roteiro de fala (slides/build/roteiro-fala.md) está desatualizado frente a apresentacao.tex/metadados.tex.'
    });
  }
  return actions;
}

function printTextReport(report) {
  const cv = report.compiledVariant || {};
  const modeTag = `${cv.compiledMode || report.target}${cv.aspectLabel ? ` · ${cv.aspectLabel}` : ''}`;
  console.log(`\n${C.bold}${C.cyan}🖥️  Slides Checker — ${report.profileLabel}${C.reset}`);
  console.log(`${C.cyan}───────────────────────────────────────────────────────────${C.reset}`);

  const totalPages = report.logAudit.pages || (report.navAudit && report.navAudit.documentPages) || report.sourceAudit.frames.totalEstimated;
  const f = report.sourceAudit.frames;
  const navFramesInfo = (report.navAudit && report.navAudit.exists) ? ` | .nav: ${report.navAudit.framesCount} quadros` : '';
  console.log(`  Status:   ${report.ok ? C.green + C.bold + 'APROVADO' : C.red + C.bold + 'FALHOU'}${C.reset} | Modo real: ${C.bold}${modeTag}${C.reset} | Páginas: ${C.bold}${totalPages || '?'}${C.reset}`);
  console.log(`  Quadros:  ${f.mainFrames} principais (${f.refFrames} ref.), ${f.backupFrames} backups${navFramesInfo}${f.auxMainFrames !== null ? ` | \\ifsmainframenumber = ${f.auxMainFrames}` : ''}`);
  if (report.pdfMeta && report.pdfMeta.widthPt) {
    console.log(`  Canvas:   ${report.pdfMeta.widthPt} × ${report.pdfMeta.heightPt} pt (${report.pdfMeta.aspectLabel || '?'}) | ${report.build.relPdfPath}`);
  }

  // Mudanças / build
  const cd = report.changeDetection;
  if (report.build.autoBuilt) {
    console.log(`  Build:    ${report.build.buildOk ? C.green + '[RECOMPILADO]' : C.red + '[FALHA]'}${C.reset} ${report.build.reason || ''}${report.build.notesModeBuilt ? ` (modo: ${report.build.notesModeBuilt})` : ''}`);
  } else if (report.build.videoSynced && report.build.videoSynced.length > 0) {
    console.log(`  Vídeo:    ${C.green}[SINCRONIZADO]${C.reset} ${report.build.videoSynced.join(', ')}`);
  } else if (cd && cd.stale) {
    console.log(`  Estado:   ${C.yellow}[DESATUALIZADO]${C.reset} ${cd.reasons.join(' | ')}`);
  } else {
    console.log(`  Estado:   ${C.green}[ATUALIZADO]${C.reset} ${cd && cd.hasFdb ? 'verificado via MD5 (.fdb_latexmk)' : 'verificado via mtime'}`);
  }

  console.log(`\n${C.bold}${C.blue}=== 1. Diagnóstico do Log, Biber e Convergência ===${C.reset}`);
  const la = report.logAudit;
  if (la.compilationErrors.length > 0) {
    la.compilationErrors.forEach(e => console.log(`  ${C.red}[ERRO]${C.reset} L${e.line}: ${e.message}`));
  }
  if ((la.blgErrors || []).length > 0) {
    la.blgErrors.forEach(e => console.log(`  ${C.red}[BIBER ERRO]${C.reset} ${e.message}`));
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
      const frm = b.frameCode ? ` (${b.isNotePage ? 'nota do ' : ''}slide ${b.frameCode}${b.frameTitle ? `: ${b.frameTitle}` : ''})` : '';
      console.log(`    • [${b.kind}] ${pg}${frm}, ${loc} — ${b.metric}`);
    });
  }
  if (la.actionableWarnings.length > 0) {
    console.log(`  ${C.yellow}[AVISOS ACIONÁVEIS]${C.reset} ${la.actionableWarnings.length}:`);
    la.actionableWarnings.forEach(w => console.log(`    • [${w.code}] ${w.message}`));
  }
  if (la.compilationErrors.length === 0 && (la.blgErrors || []).length === 0 && la.undefinedCitations.length === 0 && la.undefinedReferences.length === 0 && la.boxIssues.length === 0 && la.actionableWarnings.length === 0) {
    console.log(`  ${C.green}[OK]${C.reset} Nenhuma falha objetiva ou aviso acionável no log/rastreabilidade/artefatos.`);
  }
  if (la.knownStructuralWarnings.length > 0) {
    console.log(`  ${C.gray}[AVISOS ESTRUTURAIS CONHECIDOS — separados do ruído] (${la.knownStructuralWarnings.length}):${C.reset}`);
    la.knownStructuralWarnings.forEach(w => console.log(`    • ${C.gray}${w.code}: ${w.hint || w.message}${C.reset}`));
  }
  const bib = report.bibliographyAudit;
  if (bib && (bib.citedCount > 0 || bib.bblCount > 0)) {
    const hashStatus = bib.bblHashMatch === true ? `${C.green}MD5 OK${C.reset}` : (bib.bblHashMatch === false ? `${C.yellow}MD5 divergente${C.reset}` : 'N/D');
    console.log(`  Bibliografia: ${bib.citedCount} citada(s) (.aux) | ${bib.bblCount} entrada(s) (.bbl) | ${hashStatus}`);
  }
  const conv = report.convergence;
  if (conv && conv.exists) {
    console.log(`  Convergência: ${conv.converged ? C.green + '[OK]' + C.reset : C.yellow + '[PENDENTE]' + C.reset} (${report.build.jobName}.run.xml)`);
  }

  console.log(`\n${C.bold}${C.blue}=== 2. Ativos, Vídeos, Hyperlinks e Geometria do PDF ===${C.reset}`);
  const sa = report.sourceAudit;
  console.log(`  Figuras:    ${sa.images.uniqueFound.length} única(s) (${sa.images.found.length} ref.) | ${sa.images.missing.length > 0 ? C.red : C.green}${sa.images.missing.length} ausente(s)${C.reset}`);
  sa.images.missing.forEach(m => console.log(`    ${C.red}• L${m.line}: ${m.target}${C.reset}`));
  console.log(`  Vídeos:     ${sa.videos.found.length} ok ao lado do PDF | ${sa.videos.missingNextToPdf.length > 0 ? C.yellow : C.green}${sa.videos.missingNextToPdf.length} sem cópia no build${C.reset} | ${sa.videos.missing.length > 0 ? C.red : C.green}${sa.videos.missing.length} ausente(s)${C.reset} (ações /Launch no PDF: ${sa.videos.launchActionsCount})`);
  sa.videos.missingNextToPdf.forEach(m => console.log(`    ${C.yellow}• L${m.line}: ${m.target} existe em ${m.sourceResolved}, mas falta em ${m.expectedNextToPdf}${C.reset}`));
  sa.videos.missing.forEach(m => console.log(`    ${C.red}• L${m.line}: ${m.target}${m.viaMacro ? ` (${m.viaMacro})` : ''}${C.reset}`));
  if (sa.videos.launchActionMissing) console.log(`    ${C.red}• Link run: ativo sem ação /Launch encontrada no PDF compilado.${C.reset}`);
  console.log(`  Hyperlinks: ${sa.hyperlinks.total} verificado(s) (${sa.hyperlinks.targetsCount} alvos) | ${sa.hyperlinks.broken.length > 0 ? C.red : C.green}${sa.hyperlinks.broken.length} quebrado(s)${C.reset}`);
  sa.hyperlinks.broken.forEach(b => console.log(`    ${C.red}• L${b.line}: \\hyperlink{${b.target}} sem \\hypertarget correspondente${C.reset}`));
  const emptyFrames = sa.frames.emptyFrames || [];
  console.log(`  Quadros:    ${emptyFrames.length > 0 ? C.red + emptyFrames.length + ' vazio(s)' : C.green + '0 vazio(s)'}${C.reset}`);
  emptyFrames.forEach(ef => console.log(`    ${C.red}• L${ef.line}: quadro #${ef.frameIndex} ("${ef.title}") sem conteúdo visível${C.reset}`));
  const ga = report.geometryAudit;
  if (ga) {
    if (ga.available) {
      console.log(`  Geometria:  ${ga.overflows.length > 0 ? C.yellow + ga.overflows.length + ' estouro(s)' : C.green + '0 estouros'}${C.reset} (${ga.pagesInspected} pág. via ${ga.engine})`);
      ga.overflows.slice(0, 8).forEach(ov => {
        const frm = ov.frameCode ? ` (${ov.isNotePage ? 'nota do ' : ''}slide ${ov.frameCode})` : '';
        console.log(`    ${C.yellow}• Pág. ${ov.page}${frm} [${ov.kind}]: ${ov.edges.join(', ')} — "${ov.snippet}"${C.reset}`);
      });
    } else {
      console.log(`  Geometria:  ${C.gray}[N/D] ${ga.reason}${C.reset}`);
    }
  }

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
  if (report.otherVariants) {
    const ov = report.otherVariants.other;
    const ovTag = !ov.exists
      ? `${C.gray}[N/D]${C.reset}`
      : (ov.stale ? `${C.yellow}[DESATUALIZADO — ${ov.compiledMode}]${C.reset}` : `${C.green}[OK — ${ov.compiledMode}]${C.reset}`);
    console.log(`  Outra versão: ${ovTag} ${ov.path}${ov.stale && ov.exists ? ` (rode: ${ov.recommendedCommand})` : ''}`);
    const rt = report.otherVariants.roteiro;
    if (!(report.roteiro && report.roteiro.generated)) {
      const rtTag = !rt.exists ? `${C.gray}[N/D]${C.reset}` : (rt.stale ? `${C.yellow}[DESATUALIZADO]${C.reset}` : `${C.green}[OK]${C.reset}`);
      console.log(`  Roteiro MD:  ${rtTag} ${rt.path}${rt.stale ? ' (rode: .\\make.bat slides-roteiro)' : ''}`);
    }
  }

  if (!(cd && cd.modeMismatch)) {
    if (report.issuePages && report.issuePages.length > 0) {
      console.log(`\n  ${C.yellow}Páginas com alerta:${C.reset} ${report.issuePages.join(', ')} (.\\make.bat preview ${report.issuePages.join(',')} ${report.previewFlag})`);
    } else if (report.recommendedPreviewPages.length > 0) {
      console.log(`\n  ${C.cyan}Amostragem visual sugerida:${C.reset} páginas ${report.recommendedPreviewPages.join(', ')} (.\\make.bat preview ${report.recommendedPreviewPages.join(',')} ${report.previewFlag})`);
    }
  }
  if (report.preview && report.preview.ran) {
    console.log(`\n${C.bold}${C.blue}=== 4. Prévias Geradas (${report.preview.outDir}) ===${C.reset}`);
    console.log(report.preview.output);
  }
  if (report.nextActions && report.nextActions.length > 0) {
    console.log(`\n${C.bold}${C.blue}=== Próximas Ações Recomendadas ===${C.reset}`);
    report.nextActions.forEach(a => console.log(`  • [${a.priority}] ${a.message} -> ${C.cyan}${a.command}${C.reset}`));
  }

  console.log(`\n${C.bold}${C.blue}=== Checklist de Verificação Humana ===${C.reset}`);
  report.humanVerificationChecklist.forEach(item => console.log(`  [ ] ${item}`));

  if (report.objectiveFailures.length > 0) {
    console.log(`\n${C.red}${C.bold}Falhas objetivas (${report.objectiveFailures.length}):${C.reset}`);
    report.objectiveFailures.forEach(fMsg => console.log(`  • ${fMsg}`));
  }
  console.log('');
}

function auditSingleTarget({ rootDir, slidesDir, texContent, styContent, metaContent, target, options }) {
  const profile = resolveTargetProfile(rootDir, slidesDir, target);
  const logPath = path.join(profile.buildDir, `${profile.jobName}.log`);
  const blgPath = path.join(profile.buildDir, `${profile.jobName}.blg`);
  const auxPath = path.join(profile.buildDir, `${profile.jobName}.aux`);
  const bblPath = path.join(profile.buildDir, `${profile.jobName}.bbl`);
  const navPath = path.join(profile.buildDir, `${profile.jobName}.nav`);
  const runXmlPath = path.join(profile.buildDir, `${profile.jobName}.run.xml`);
  const pdfPath = path.join(profile.buildDir, `${profile.jobName}.pdf`);

  const readPre = () => {
    const logContent = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf-8') : '';
    const auxContent = fs.existsSync(auxPath) ? fs.readFileSync(auxPath, 'utf-8') : '';
    const navContent = fs.existsSync(navPath) ? fs.readFileSync(navPath, 'utf-8') : '';
    const pdfBuffer = fs.existsSync(pdfPath) ? fs.readFileSync(pdfPath) : null;
    const pdfMeta = inspectPdfBasicMetadata(pdfBuffer);
    const navAudit = parseNavFile(navContent);
    const compiledVariant = detectCompiledVariant({ profile, logContent, auxContent, navAudit, pdfMeta });
    return { logContent, auxContent, navContent, pdfBuffer, pdfMeta, navAudit, compiledVariant };
  };

  let pre = readPre();
  const initialChanges = inspectTargetChanges(rootDir, slidesDir, profile, {
    texContent,
    compiledVariant: pre.compiledVariant
  });

  const buildInfo = ensureFreshSlidesBuild(rootDir, slidesDir, profile, options, initialChanges, pre.compiledVariant);
  buildInfo.relPdfPath = path.relative(rootDir, pdfPath).replace(/\\/g, '/');
  buildInfo.relLogPath = path.relative(rootDir, logPath).replace(/\\/g, '/');
  if (buildInfo.autoBuilt || (buildInfo.videoSynced && buildInfo.videoSynced.length > 0)) {
    pre = readPre();
  }

  const finalChanges = inspectTargetChanges(rootDir, slidesDir, profile, {
    texContent,
    compiledVariant: pre.compiledVariant
  });
  finalChanges.changedFilesBeforeBuild = initialChanges.changedFiles;
  finalChanges.reasonsBeforeBuild = initialChanges.reasons;

  const blgContent = fs.existsSync(blgPath) ? fs.readFileSync(blgPath, 'utf-8') : '';
  const bblBuffer = fs.existsSync(bblPath) ? fs.readFileSync(bblPath) : null;
  const runXmlContent = fs.existsSync(runXmlPath) ? fs.readFileSync(runXmlPath, 'utf-8') : '';

  const logAudit = parseSlidesLog(pre.logContent, blgContent, { isSecondScreen: pre.compiledVariant.isSecondScreen });
  const bibliographyAudit = auditAuxAndBbl(pre.auxContent, bblBuffer);
  const convergence = auditRunXml(runXmlContent);
  const sourceAudit = auditSlidesSource(texContent, {
    slidesDir,
    rootDir,
    buildDir: profile.buildDir,
    temaStyContent: styContent,
    auxContent: pre.auxContent,
    pdfBuffer: pre.pdfBuffer
  });
  const metadataAudit = auditSharedMetadata(texContent, metaContent);
  const notesAudit = auditNotesAndTraceability(texContent);
  const totalPages = logAudit.pages || pre.navAudit.documentPages || sourceAudit.frames.totalEstimated;

  // Enriquece boxIssues com quadro/título real via .nav
  for (const bi of logAudit.boxIssues) {
    const mapped = mapPageToFrame(bi.page, {
      navAudit: pre.navAudit,
      notesAudit,
      compiledMode: pre.compiledVariant.compiledMode,
      totalPdfPages: totalPages
    });
    if (mapped) {
      bi.frameIndex = mapped.frameIndex;
      bi.frameCode = mapped.frameCode;
      bi.frameTitle = mapped.frameTitle;
      bi.isNotePage = mapped.isNotePage;
    }
  }

  const geometryAudit = auditSlidesPdfGeometry(pdfPath, {
    compiledVariant: pre.compiledVariant,
    navAudit: pre.navAudit,
    notesAudit,
    totalPdfPages: totalPages
  });

  // Avisos acionáveis derivados dos artefatos
  const skipBuildArtifacts = Boolean(options && options.noBuild && options.roteiro);
  if (options.noBuild && !skipBuildArtifacts && finalChanges.stale && !finalChanges.modeMismatch) {
    logAudit.actionableWarnings.push({
      code: 'STALE_BUILD_ARTIFACTS',
      known: false,
      pkg: 'build',
      message: `${finalChanges.reasons.join('; ')}. Rode: ${finalChanges.recommendedCommand}`
    });
  }
  if (sourceAudit.videos.missingNextToPdf.length > 0) {
    for (const mv of sourceAudit.videos.missingNextToPdf) {
      logAudit.actionableWarnings.push({
        code: 'VIDEO_NOT_NEXT_TO_PDF',
        known: false,
        pkg: 'ativos',
        message: `Vídeo ${mv.target} existe em ${mv.sourceResolved}, mas não foi copiado para ${mv.expectedNextToPdf}. Rode: ${finalChanges.recommendedCommand}`
      });
    }
  }
  if (convergence.exists && !convergence.converged) {
    logAudit.actionableWarnings.push({
      code: 'BUILD_NOT_CONVERGED',
      known: false,
      pkg: 'convergencia',
      message: `${profile.jobName}.run.xml indica execução pendente (${convergence.activeRequests.map(r => `${r.kind}:${r.pkg}`).join(', ')}). Rode: ${finalChanges.recommendedCommand}`
    });
  }
  if (bibliographyAudit.bblHashMatch === false) {
    logAudit.actionableWarnings.push({
      code: 'BBL_MD5_MISMATCH',
      known: false,
      pkg: 'biblatex',
      message: `MD5 do .bbl (${bibliographyAudit.actualBblMd5}) difere do esperado no .aux (${bibliographyAudit.expectedBblMd5}). Recompile para atualizar a bibliografia.`
    });
  }
  if (bibliographyAudit.missingInBbl.length > 0) {
    logAudit.actionableWarnings.push({
      code: 'AUX_CITE_MISSING_IN_BBL',
      known: false,
      pkg: 'biblatex',
      message: `Chave(s) citada(s) no .aux ausente(s) no .bbl: ${bibliographyAudit.missingInBbl.join(', ')}.`
    });
  }
  if (pre.compiledVariant.aspectMismatch) {
    logAudit.actionableWarnings.push({
      code: 'PDF_ASPECT_MISMATCH',
      known: false,
      pkg: 'layout',
      message: `Proporção do PDF (${pre.pdfMeta.aspectLabel}) diverge do esperado (${pre.compiledVariant.expectedAspectLabel}) para o modo ${pre.compiledVariant.compiledMode}.`
    });
  }
  if (geometryAudit.available && geometryAudit.overflows.length > 0) {
    for (const ov of geometryAudit.overflows) {
      logAudit.actionableWarnings.push({
        code: ov.kind === 'cross_pane_overflow' ? 'PDF_CROSS_PANE_OVERFLOW' : 'PDF_EDGE_OVERFLOW',
        known: false,
        pkg: 'geometria',
        page: ov.page,
        message: `Pág. ${ov.page}${ov.frameCode ? ` (slide ${ov.frameCode})` : ''}: texto fora do limite (${ov.edges.join(', ')}) — "${ov.snippet}"`
      });
    }
  }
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

  const issuePages = selectIssuePages({
    logAudit,
    geometryAudit,
    sourceAudit,
    notesAudit,
    navAudit: pre.navAudit,
    compiledVariant: pre.compiledVariant,
    totalPages
  });
  const recommendedPreviewPages = selectRecommendedPreviewPages(issuePages, totalPages);
  const otherVariants = buildOtherVariantsSummary(rootDir, slidesDir, profile, texContent);

  const report = {
    ok: true,
    target: profile.id,
    profileLabel: profile.label,
    previewFlag: profile.previewFlag,
    strict: options.strict,
    compiledVariant: pre.compiledVariant,
    pdfMeta: pre.pdfMeta,
    changeDetection: finalChanges,
    build: {
      ...buildInfo,
      hasLog: fs.existsSync(logPath),
      hasPdf: fs.existsSync(pdfPath)
    },
    logAudit,
    navAudit: pre.navAudit,
    bibliographyAudit,
    convergence,
    geometryAudit,
    sourceAudit,
    metadataAudit,
    notesAudit,
    otherVariants,
    roteiro: roteiroInfo,
    issuePages,
    recommendedPreviewPages,
    nextActions: [],
    preview: null,
    humanVerificationChecklist: HUMAN_VERIFICATION_CHECKLIST,
    objectiveFailures: []
  };

  report.objectiveFailures = evaluateObjectiveFailures(report, options.strict, options);
  report.ok = report.objectiveFailures.length === 0;
  report.nextActions = buildNextActions(report, profile, options, rootDir);

  if (options.preview && fs.existsSync(pdfPath)) {
    report.preview = runPreviewForPages(rootDir, recommendedPreviewPages, options.dpi, profile);
  }

  return report;
}

function main() {
  const options = parseArgs();
  if (options.help) {
    printHelp();
    process.exit(0);
  }
  if (options.targetError) {
    const err = { ok: false, error: options.targetError };
    if (options.json) console.log(JSON.stringify(err, null, 2));
    else console.error(`${C.red}[ERRO]${C.reset} ${err.error}`);
    process.exit(1);
  }

  const rootDir = path.resolve(__dirname, '..');
  const slidesDir = path.join(rootDir, 'slides');
  const texPath = path.join(slidesDir, 'apresentacao.tex');
  const styPath = path.join(slidesDir, 'tema-ifs.sty');
  const metaPath = path.join(rootDir, 'src', 'metadados.tex');
  if (!fs.existsSync(texPath)) {
    const err = { ok: false, error: `Arquivo não encontrado: ${texPath}` };
    if (options.json) console.log(JSON.stringify(err, null, 2));
    else console.error(`${C.red}[ERRO]${C.reset} ${err.error}`);
    process.exit(1);
  }

  const texContent = fs.readFileSync(texPath, 'utf-8');
  const styContent = fs.existsSync(styPath) ? fs.readFileSync(styPath, 'utf-8') : '';
  const metaContent = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf-8') : '';

  if (options.target === 'all') {
    const normalReport = auditSingleTarget({
      rootDir, slidesDir, texContent, styContent, metaContent,
      target: 'normal',
      options: { ...options, roteiro: false }
    });
    const notasReport = auditSingleTarget({
      rootDir, slidesDir, texContent, styContent, metaContent,
      target: 'notas',
      options
    });
    const combined = {
      ok: normalReport.ok && notasReport.ok,
      target: 'all',
      strict: options.strict,
      targets: {
        normal: normalReport,
        notas: notasReport
      },
      objectiveFailures: [
        ...normalReport.objectiveFailures.map(m => `[normal] ${m}`),
        ...notasReport.objectiveFailures.map(m => `[notas] ${m}`)
      ],
      nextActions: [
        ...normalReport.nextActions.map(a => ({ ...a, target: 'normal' })),
        ...notasReport.nextActions.map(a => ({ ...a, target: 'notas' }))
      ]
    };
    if (options.json) {
      console.log(JSON.stringify(combined, null, 2));
    } else {
      printTextReport(normalReport);
      printTextReport(notasReport);
      console.log(`${C.bold}${C.cyan}═══ Resumo Consolidado (--all) ═══${C.reset}`);
      console.log(`  normal: ${normalReport.ok ? C.green + 'APROVADO' : C.red + 'FALHOU'}${C.reset} | notas (${notasReport.compiledVariant.compiledMode}): ${notasReport.ok ? C.green + 'APROVADO' : C.red + 'FALHOU'}${C.reset}`);
      console.log(`  geral:  ${combined.ok ? C.green + C.bold + 'APROVADO' : C.red + C.bold + 'FALHOU'}${C.reset}\n`);
    }
    process.exit(combined.ok ? 0 : 1);
  }

  const report = auditSingleTarget({
    rootDir, slidesDir, texContent, styContent, metaContent,
    target: options.target,
    options
  });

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
  normalizeTargetName,
  resolveTargetProfile,
  parseFdbLatexmk,
  inspectPdfBasicMetadata,
  detectCompiledVariant,
  inspectTargetChanges,
  parseNavFile,
  mapPageToFrame,
  auditAuxAndBbl,
  auditRunXml,
  auditSlidesPdfGeometry,
  stripLatexCommentsPreserveLines,
  normalizeMetadataText,
  cleanLatexInlineText,
  parseNoteDurationSeconds,
  parseSlidesLog,
  auditSlidesSource,
  auditSharedMetadata,
  auditNotesAndTraceability,
  generateSpeechScriptMarkdown,
  selectIssuePages,
  evaluateObjectiveFailures
};
