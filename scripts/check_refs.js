#!/usr/bin/env node
/**
 * check_refs.js - Auditoria Determinística de Referências, DOIs e Retratações.
 *
 * Verifica existência real, correspondência de metadados (título/autor/ano),
 * avisos editoriais (retratação, reintegração, expressão de preocupação,
 * correção), versões publicadas de preprints e (opcionalmente) URLs de entradas
 * sem DOI em src/referencias.bib.
 *
 * Fontes públicas consultadas (Node.js 18+ nativo, zero dependências externas):
 *   - CrossRef REST API (sempre)
 *   - OpenAlex API (sempre)
 *   - DataCite API (fallback quando CrossRef retorna 404)
 *   - arXiv Atom API (entradas sem DOI com identificador arXiv)
 *   - Oasisbr e BDTD / IBICT (VuFind JSON API — fallback brasileiro para TCCs,
 *     dissertações, teses e periódicos nacionais sem DOI)
 *   - doi.org/doiRA (desambiguação de DOI inexistente vs. agência não indexada)
 *   - Semantic Scholar Graph API (somente se S2_API_KEY estiver definida)
 *
 * Uso:
 *   node scripts/check_refs.js [opções]
 *
 * Licença: MIT (100% original — template-tcc-ifs-latex)
 */

'use strict';

const fs = require('fs');
const path = require('path');

const USER_AGENT = 'template-tcc-ifs-latex/3.0 (https://github.com/JGustavoCN/template-tcc-ifs-latex)';
const CACHE_SCHEMA_VERSION = 1;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias
const DEFAULT_TIMEOUT_MS = 12000;
const URL_TIMEOUT_MS = 10000;

const INDEXABLE_TYPES = new Set([
  'article',
  'inproceedings',
  'incollection',
  'book',
  'phdthesis',
  'mastersthesis',
  'thesis',
  'monography'
]);

const THESIS_TYPES = new Set([
  'phdthesis',
  'mastersthesis',
  'thesis',
  'monography'
]);

const CRITICAL_STATUSES = new Set([
  'RETRACTED',
  'DOI_MISMATCH',
  'DOI_NOT_FOUND'
]);

const STRICT_WARNING_STATUSES = new Set([
  'EXPRESSION_OF_CONCERN',
  'METADATA_DRIFT',
  'URL_BROKEN'
]);

const PORTUGUESE_PARTICLES = new Set([
  'da', 'de', 'do', 'das', 'dos', 'e', 'von', 'van', 'del', 'della', 'la', 'le', 'di'
]);

const NAME_SUFFIXES = new Set([
  'jr', 'jr.', 'junior', 'neto', 'filho', 'sobrinho', 'segundo', 'ii', 'iii', 'iv'
]);

const NON_INDEXABLE_LABELS = {
  legislation: 'Fonte normativa/legislativa sem DOI',
  manual: 'Manual ou documentação institucional sem DOI',
  online: 'Página web ou recurso online sem DOI',
  misc: 'Entrada diversa sem DOI nem identificador arXiv'
};

const isColorSupported = process.stdout.isTTY && !process.env.NO_COLOR && !process.argv.includes('--no-color');
const C = {
  reset: isColorSupported ? '\x1b[0m' : '',
  bold: isColorSupported ? '\x1b[1m' : '',
  green: isColorSupported ? '\x1b[32m' : '',
  yellow: isColorSupported ? '\x1b[33m' : '',
  red: isColorSupported ? '\x1b[31m' : '',
  cyan: isColorSupported ? '\x1b[36m' : '',
  magenta: isColorSupported ? '\x1b[35m' : '',
  gray: isColorSupported ? '\x1b[90m' : ''
};

// ============================================================================
// Helpers de Normalização de Texto, DOI, arXiv e Autoria
// ============================================================================

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function stripLatexMarkup(str) {
  let s = String(str || '');
  // Decodifica comandos comuns de acentuação/símbolos antes de remover macros
  s = s
    .replace(/\{\\textordmasculine\}/g, 'o')
    .replace(/\\textordmasculine\b/g, 'o')
    .replace(/\{\\textordfeminine\}/g, 'a')
    .replace(/\\textordfeminine\b/g, 'a')
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\_/g, '_')
    .replace(/\\#/g, '#')
    .replace(/~/g, ' ')
    .replace(/--+/g, ' ');

  // Remove comandos de acentuação LaTeX simples como \'a, \~o, \c{c}
  s = s
    .replace(/\\['`^"~=.]\{?([A-Za-z])\}?/g, '$1')
    .replace(/\\c\{?([Cc])\}?/g, '$1')
    .replace(/\\(textit|textbf|emph|textsc|textrm|texttt|underline|mbox|text)\s*\{([^{}]*)\}/g, '$2')
    .replace(/\\[A-Za-z]+\*?(?:\[[^\]]*\])?/g, ' ');

  // Remove HTML/JATS vindo de APIs externas (<i>, <scp>, etc.)
  s = s.replace(/<[^>]+>/g, ' ');
  // Remove chaves residuais
  s = s.replace(/[{}]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

function normalizeTitle(str) {
  return stripDiacritics(stripLatexMarkup(str))
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBigrams(str) {
  const s = str.replace(/\s+/g, ' ');
  const map = new Map();
  if (s.length < 2) return map;
  for (let i = 0; i < s.length - 1; i++) {
    const bg = s.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  return map;
}

function diceCoefficient(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const bgA = getBigrams(a);
  const bgB = getBigrams(b);
  let totalA = 0;
  let totalB = 0;
  let intersection = 0;
  for (const count of bgA.values()) totalA += count;
  for (const count of bgB.values()) totalB += count;
  if (totalA + totalB === 0) return 0;
  for (const [bg, countA] of bgA.entries()) {
    const countB = bgB.get(bg) || 0;
    intersection += Math.min(countA, countB);
  }
  return (2 * intersection) / (totalA + totalB);
}

function tokenCoverage(a, b) {
  const tokA = [...new Set(a.split(/\s+/).filter(t => t.length >= 3))];
  const tokB = [...new Set(b.split(/\s+/).filter(t => t.length >= 3))];
  if (tokA.length === 0 || tokB.length === 0) return 0;
  const setB = new Set(tokB);
  let matches = 0;
  for (const t of tokA) {
    if (setB.has(t)) matches++;
  }
  const shorter = Math.min(tokA.length, tokB.length);
  return matches / shorter;
}

function titleSimilarity(a, b) {
  const rawA = stripLatexMarkup(a);
  const rawB = stripLatexMarkup(b);
  const normA = normalizeTitle(rawA);
  const normB = normalizeTitle(rawB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1.0;

  // Prefixo exato antes de ":" ou " - " (título sem subtítulo) com >= 4 palavras
  const mainA = normalizeTitle(rawA.split(/[:–—]|\s-\s/)[0]);
  const mainB = normalizeTitle(rawB.split(/[:–—]|\s-\s/)[0]);
  const wordsA = mainA.split(/\s+/).filter(Boolean);
  const wordsB = mainB.split(/\s+/).filter(Boolean);
  if (
    (wordsA.length >= 4 && (normB === mainA || normB.startsWith(mainA + ' '))) ||
    (wordsB.length >= 4 && (normA === mainB || normA.startsWith(mainB + ' ')))
  ) {
    return 0.95;
  }

  const dice = diceCoefficient(normA, normB);
  const cov = tokenCoverage(normA, normB);
  const jaccardPenalty = (() => {
    const setA = new Set(normA.split(/\s+/).filter(t => t.length >= 3));
    const setB = new Set(normB.split(/\s+/).filter(t => t.length >= 3));
    if (setA.size === 0 || setB.size === 0) return 0;
    let inter = 0;
    for (const t of setA) if (setB.has(t)) inter++;
    return inter / (setA.size + setB.size - inter);
  })();

  // Combina Dice com cobertura de tokens ponderada para evitar falso positivo em títulos curtos
  const covScore = cov * (0.55 + 0.45 * jaccardPenalty);
  return Number(Math.max(dice, covScore).toFixed(4));
}

function splitTopLevelAnd(authorStr) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < authorStr.length; i++) {
    const ch = authorStr[i];
    if (ch === '\\' && i + 1 < authorStr.length) {
      cur += ch + authorStr[i + 1];
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}' && depth > 0) depth--;

    if (depth === 0 && authorStr.slice(i, i + 5).toLowerCase() === ' and ') {
      parts.push(cur.trim());
      cur = '';
      i += 4;
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function extractFirstAuthorSurname(authorField) {
  const raw = String(authorField || '').trim();
  if (!raw) return '';
  const first = splitTopLevelAnd(raw)[0] || '';
  if (!first) return '';

  // Entidade/Instituição protegida por chaves duplas: {{Instituição}}
  if (/^\{\{[\s\S]+\}\}$/.test(first) || /^\{[\s\S]+\}$/.test(first)) {
    const inner = first.replace(/^\{+|\}+$/g, '').trim();
    if (!inner.includes(',')) {
      return normalizeTitle(inner);
    }
  }

  const cleaned = stripLatexMarkup(first);
  if (!cleaned) return '';

  // Formato "Sobrenome, Nome"
  if (cleaned.includes(',')) {
    const beforeComma = cleaned.split(',')[0].trim();
    const tokens = normalizeTitle(beforeComma).split(/\s+/).filter(Boolean);
    // Remove partículas iniciais isoladas apenas se houver sobrenome depois
    const filtered = tokens.filter((t, idx) => !(idx === 0 && PORTUGUESE_PARTICLES.has(t) && tokens.length > 1));
    return filtered.join(' ');
  }

  // Formato "Nome Sobrenome"
  const tokens = normalizeTitle(cleaned).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '';
  let idx = tokens.length - 1;
  while (idx > 0 && NAME_SUFFIXES.has(tokens[idx])) {
    idx--;
  }
  return tokens[idx];
}

function normalizeDoi(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const cleaned = raw
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[.,;)\]]+$/, '')
    .trim();
  if (!/^10\.\d{4,9}\/\S+$/i.test(cleaned)) return null;
  return cleaned;
}

function extractDoiFromUrl(urlStr) {
  const raw = String(urlStr || '').trim();
  if (!raw) return null;
  const match = raw.match(/https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[^\s?#]+)/i);
  if (!match) return null;
  return normalizeDoi(match[1]);
}

function extractArxivId(entry) {
  const fields = (entry && entry.fields) || {};
  const eprint = String(fields.eprint || '').trim();
  const archivePrefix = String(fields.archiveprefix || '').trim().toLowerCase();
  if (eprint && (archivePrefix === 'arxiv' || /^arXiv:/i.test(eprint) || /^\d{4}\.\d{4,5}(?:v\d+)?$/i.test(eprint) || /^[a-z-]+\/\d{7}(?:v\d+)?$/i.test(eprint))) {
    return eprint.replace(/^arXiv:\s*/i, '').replace(/v\d+$/i, '');
  }

  const doi = normalizeDoi(fields.doi || '');
  if (doi && /^10\.48550\/arXiv\./i.test(doi)) {
    return doi.replace(/^10\.48550\/arXiv\./i, '').replace(/v\d+$/i, '');
  }

  const url = String(fields.url || '').trim();
  const urlMatch = url.match(/arxiv\.org\/(?:abs|pdf)\/([a-z-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?/i);
  if (urlMatch) {
    return urlMatch[1];
  }
  return null;
}

function extractYear(fields) {
  const rawYear = String(fields.year || '').trim();
  const yMatch = rawYear.match(/(\d{4})/);
  if (yMatch) return Number(yMatch[1]);
  const rawDate = String(fields.date || '').trim();
  const dMatch = rawDate.match(/(\d{4})/);
  if (dMatch) return Number(dMatch[1]);
  return null;
}

function isPreprintDoiOrType(doi, remoteType) {
  const d = String(doi || '').toLowerCase();
  const t = String(remoteType || '').toLowerCase();
  if (d.startsWith('10.48550/arxiv.') || d.startsWith('10.1101/') || d.startsWith('10.5281/zenodo.')) {
    return true;
  }
  if (t === 'posted-content' || t === 'preprint') {
    return true;
  }
  return false;
}

// ============================================================================
// Parser BibTeX Robusto
// ============================================================================

function parseBibValue(src, startIdx) {
  const chunks = [];
  let i = startIdx;
  const len = src.length;

  while (i < len) {
    while (i < len && /\s/.test(src[i])) i++;
    if (i >= len || src[i] === ',' || src[i] === '}') break;

    if (src[i] === '{') {
      let depth = 1;
      i++;
      const valStart = i;
      while (i < len && depth > 0) {
        if (src[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
        if (depth > 0) i++;
      }
      chunks.push(src.slice(valStart, i));
      if (i < len && src[i] === '}') i++;
    } else if (src[i] === '"') {
      i++;
      let depth = 0;
      const valStart = i;
      while (i < len) {
        if (src[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (src[i] === '{') depth++;
        else if (src[i] === '}' && depth > 0) depth--;
        else if (src[i] === '"' && depth === 0) break;
        i++;
      }
      chunks.push(src.slice(valStart, i));
      if (i < len && src[i] === '"') i++;
    } else {
      const valStart = i;
      while (i < len && !/[\s,#}]/.test(src[i])) i++;
      chunks.push(src.slice(valStart, i));
    }

    while (i < len && /\s/.test(src[i])) i++;
    if (i < len && src[i] === '#') {
      i++;
      continue;
    }
    break;
  }

  return { value: chunks.join(' ').trim(), nextIdx: i };
}

function parseBibFile(content) {
  const src = String(content || '');
  const lines = src.split(/\r?\n/);
  const lineOffsets = [0];
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '\n') lineOffsets.push(i + 1);
  }

  function offsetToLine(offset) {
    let low = 0;
    let high = lineOffsets.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (lineOffsets[mid] <= offset) low = mid + 1;
      else high = mid - 1;
    }
    return high + 1;
  }

  const entries = [];
  let i = 0;
  const len = src.length;

  while (i < len) {
    const ch = src[i];
    if (ch === '%') {
      while (i < len && src[i] !== '\n') i++;
      continue;
    }
    if (ch !== '@') {
      i++;
      continue;
    }

    const atIdx = i;
    const headerMatch = src.slice(i).match(/^@([A-Za-z]+)\s*([{(])/);
    if (!headerMatch) {
      i++;
      continue;
    }

    const type = headerMatch[1].toLowerCase();
    const openDelim = headerMatch[2];
    const closeDelim = openDelim === '{' ? '}' : ')';
    i += headerMatch[0].length;

    if (type === 'comment' || type === 'preamble' || type === 'string') {
      let depth = 1;
      while (i < len && depth > 0) {
        if (src[i] === openDelim) depth++;
        else if (src[i] === closeDelim) depth--;
        i++;
      }
      continue;
    }

    // Chave da entrada
    while (i < len && /\s/.test(src[i])) i++;
    const keyStart = i;
    while (i < len && !/[\s,}]/.test(src[i])) i++;
    const key = src.slice(keyStart, i).trim();

    while (i < len && /\s/.test(src[i])) i++;
    if (i < len && src[i] === ',') i++;

    const fields = {};
    while (i < len) {
      while (i < len && /[\s,]/.test(src[i])) i++;
      if (i >= len) break;
      if (src[i] === '%') {
        while (i < len && src[i] !== '\n') i++;
        continue;
      }
      if (src[i] === closeDelim) {
        i++;
        break;
      }

      const nameStart = i;
      while (i < len && /[A-Za-z0-9_-]/.test(src[i])) i++;
      const fieldName = src.slice(nameStart, i).toLowerCase().trim();
      while (i < len && /\s/.test(src[i])) i++;
      if (!fieldName || src[i] !== '=') {
        while (i < len && src[i] !== ',' && src[i] !== closeDelim) i++;
        continue;
      }
      i++; // pula '='
      const parsed = parseBibValue(src, i);
      fields[fieldName] = parsed.value;
      i = parsed.nextIdx;
    }

    if (!key) continue;

    const line = offsetToLine(atIdx);
    const prevLines = [];
    if (line >= 2) prevLines.push(lines[line - 2] || '');
    if (line >= 3) prevLines.push(lines[line - 3] || '');
    const ignored = prevLines.some(l => /^\s*%.*(?:check-refs-ignore|check-ignore:\s*refs)/i.test(l));

    let doi = normalizeDoi(fields.doi || '');
    let doiFromUrl = false;
    if (!doi && fields.url) {
      const fromUrl = extractDoiFromUrl(fields.url);
      if (fromUrl) {
        doi = fromUrl;
        doiFromUrl = true;
      }
    }

    const entryObj = {
      key,
      type,
      line,
      ignored,
      fields,
      title: fields.title || '',
      author: fields.author || fields.editor || '',
      firstAuthor: extractFirstAuthorSurname(fields.author || fields.editor || ''),
      year: extractYear(fields),
      doi,
      doiFromUrl,
      arxivId: null,
      url: fields.url || ''
    };
    entryObj.arxivId = extractArxivId(entryObj);
    entries.push(entryObj);
  }

  return entries;
}

// ============================================================================
// Coleta de Chaves Citadas em Arquivos .tex
// ============================================================================

function stripTexComments(content) {
  return String(content || '')
    .split(/\r?\n/)
    .map(line => {
      let out = '';
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '\\' && i + 1 < line.length) {
          out += line[i] + line[i + 1];
          i++;
          continue;
        }
        if (line[i] === '%') break;
        out += line[i];
      }
      return out;
    })
    .join('\n');
}

function collectTexFilesRecursive(dir, ignoreDirs = new Set(['build', '.git', 'node_modules'])) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      if (!ignoreDirs.has(item.name)) {
        results.push(...collectTexFilesRecursive(full, ignoreDirs));
      }
    } else if (item.isFile() && item.name.endsWith('.tex')) {
      results.push(full);
    }
  }
  return results;
}

function collectCitedKeys(rootDir) {
  const cited = new Set();
  const files = [
    ...collectTexFilesRecursive(path.join(rootDir, 'src')),
    path.join(rootDir, 'slides', 'apresentacao.tex')
  ].filter(f => fs.existsSync(f));

  const citeRe = /\\(?:cite|citeonline|textcite|parencite|autocite|footcite|apud|apudonline|nocite)\*?(?:\s*\[[^\]]*\]){0,2}\s*\{([^}]*)\}/g;

  for (const file of files) {
    const cleaned = stripTexComments(fs.readFileSync(file, 'utf-8'));
    let m;
    while ((m = citeRe.exec(cleaned)) !== null) {
      for (const rawKey of m[1].split(',')) {
        const key = rawKey.trim();
        if (key && key !== '*') cited.add(key);
      }
    }
  }
  return cited;
}

// ============================================================================
// Comparação de Metadados e Status Editorial (Retratações / Reintegrações)
// ============================================================================

function compareMetadata(bibEntry, remoteWork) {
  const titleScore = titleSimilarity(bibEntry.title, remoteWork.title || '');
  const remoteAuthors = Array.isArray(remoteWork.authors) ? remoteWork.authors : [];
  const normFirstAuthor = normalizeTitle(bibEntry.firstAuthor || '');

  let authorMatch = false;
  if (!normFirstAuthor) {
    authorMatch = true;
  } else if (remoteAuthors.length > 0) {
    const firstAuthorTokens = normFirstAuthor.split(/\s+/).filter(t => t.length >= 2);
    authorMatch = remoteAuthors.some(ra => {
      const normRemote = normalizeTitle(ra);
      if (!normRemote) return false;
      if (normRemote.includes(normFirstAuthor) || normFirstAuthor.includes(normRemote)) {
        return true;
      }
      // Match por sobrenome significativo final do autor remoto
      const remTokens = normRemote.split(/\s+/).filter(Boolean);
      const remLast = remTokens[remTokens.length - 1] || '';
      if (firstAuthorTokens.length > 0 && firstAuthorTokens[firstAuthorTokens.length - 1] === remLast && remLast.length >= 3) {
        return true;
      }
      return false;
    });
  } else {
    authorMatch = false;
  }

  const remoteYear = remoteWork.year ? Number(remoteWork.year) : null;
  const bibYear = bibEntry.year ? Number(bibEntry.year) : null;
  const yearDiff = (bibYear && remoteYear) ? Math.abs(bibYear - remoteYear) : null;

  let status = 'VERIFIED';
  const issues = [];

  if (titleScore < 0.55 || (titleScore < 0.70 && !authorMatch)) {
    status = 'DOI_MISMATCH';
    issues.push(`Título divergente (similaridade ${(titleScore * 100).toFixed(0)}%)`);
    if (!authorMatch && normFirstAuthor && remoteAuthors.length > 0) {
      issues.push(`1º autor "${bibEntry.firstAuthor}" não encontrado nos metadados remotos`);
    }
  } else if (titleScore >= 0.70 && ((yearDiff !== null && yearDiff >= 2) || (!authorMatch && remoteAuthors.length > 0))) {
    status = 'METADATA_DRIFT';
    if (yearDiff !== null && yearDiff >= 2) {
      issues.push(`Ano divergente: .bib=${bibYear} vs. registro=${remoteYear}`);
    }
    if (!authorMatch && normFirstAuthor && remoteAuthors.length > 0) {
      issues.push(`1º autor "${bibEntry.firstAuthor}" difere dos autores registrados`);
    }
  } else if (titleScore < 0.65 && !authorMatch) {
    status = 'DOI_MISMATCH';
    issues.push(`Baixa correspondência de título (${(titleScore * 100).toFixed(0)}%) e autor`);
  }

  return { status, titleScore, authorMatch, yearDiff, remoteYear, issues };
}

function parseEventTimestamp(event) {
  if (!event || !event.updated) return 0;
  const dt = event.updated['date-time'];
  if (typeof dt === 'string') {
    const ms = Date.parse(dt);
    if (!Number.isNaN(ms)) return ms;
  }
  const parts = event.updated['date-parts'] && event.updated['date-parts'][0];
  if (Array.isArray(parts) && parts.length > 0) {
    const y = Number(parts[0]) || 1970;
    const m = Number(parts[1] || 1) - 1;
    const d = Number(parts[2] || 1);
    return Date.UTC(y, m, d);
  }
  return 0;
}

function classifyUpdateType(event) {
  const candidates = [event && event.type, event && event.label, event && event['update-nature']];
  for (const raw of candidates) {
    const val = String(raw || '').toLowerCase().trim();
    if (!val) continue;
    if (val.includes('reinstat')) return 'reinstatement';
    if (val.includes('retract')) return 'retraction';
    if (val.includes('expression') && val.includes('concern')) return 'expression_of_concern';
    if (val === 'expression-of-concern') return 'expression_of_concern';
    if (val.includes('correction') || val.includes('errat') || val.includes('corrigend')) return 'correction';
  }
  return null;
}

function resolveEditorialStatus(crossrefMsg, openAlexWork) {
  let latestRetractionMs = null;
  let latestReinstatementMs = null;
  let hasExpressionOfConcern = false;
  let hasCorrection = false;
  const notices = [];

  if (crossrefMsg && typeof crossrefMsg === 'object') {
    const updateEvents = [
      ...(Array.isArray(crossrefMsg['update-to']) ? crossrefMsg['update-to'] : []),
      ...(Array.isArray(crossrefMsg['updated-by']) ? crossrefMsg['updated-by'] : [])
    ];

    for (const ev of updateEvents) {
      const kind = classifyUpdateType(ev);
      const ts = parseEventTimestamp(ev);
      const noticeDoi = normalizeDoi(ev && ev.DOI ? ev.DOI : '');
      if (kind === 'retraction') {
        if (latestRetractionMs === null || ts > latestRetractionMs) latestRetractionMs = ts;
        notices.push({ kind: 'retraction', doi: noticeDoi, label: ev.label || ev.type || 'retraction' });
      } else if (kind === 'reinstatement') {
        if (latestReinstatementMs === null || ts > latestReinstatementMs) latestReinstatementMs = ts;
        notices.push({ kind: 'reinstatement', doi: noticeDoi, label: ev.label || ev.type || 'reinstatement' });
      } else if (kind === 'expression_of_concern') {
        hasExpressionOfConcern = true;
        notices.push({ kind: 'expression_of_concern', doi: noticeDoi, label: ev.label || ev.type || 'expression-of-concern' });
      } else if (kind === 'correction') {
        hasCorrection = true;
        notices.push({ kind: 'correction', doi: noticeDoi, label: ev.label || ev.type || 'correction' });
      }
    }

    const rel = crossrefMsg.relation;
    if (rel && typeof rel === 'object') {
      if (Array.isArray(rel['is-retracted-by']) && rel['is-retracted-by'].length > 0) {
        if (latestRetractionMs === null) latestRetractionMs = 0;
        for (const r of rel['is-retracted-by']) {
          notices.push({ kind: 'retraction', doi: normalizeDoi(r.id || ''), label: 'is-retracted-by' });
        }
      }
      if (Array.isArray(rel['has-expression-of-concern']) && rel['has-expression-of-concern'].length > 0) {
        hasExpressionOfConcern = true;
        notices.push({ kind: 'expression_of_concern', doi: null, label: 'has-expression-of-concern' });
      }
    }
  }

  const openAlexRetracted = Boolean(openAlexWork && openAlexWork.is_retracted === true);
  if (openAlexRetracted && latestRetractionMs === null) {
    latestRetractionMs = 0;
    notices.push({ kind: 'retraction', doi: null, label: 'OpenAlex is_retracted' });
  }

  const reinstated =
    latestRetractionMs !== null &&
    latestReinstatementMs !== null &&
    latestReinstatementMs > latestRetractionMs;

  let editorialStatus = 'CLEAR';
  if (latestRetractionMs !== null && !reinstated) {
    editorialStatus = 'RETRACTED';
  } else if (hasExpressionOfConcern) {
    editorialStatus = 'EXPRESSION_OF_CONCERN';
  }

  return {
    editorialStatus,
    reinstated,
    hasCorrection,
    notices
  };
}

// ============================================================================
// Cliente HTTP Resiliente (Retry leve para 429/503 + Timeout)
// ============================================================================

async function fetchWithRetry(url, options = {}, retries = 2) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, {
        ...options,
        headers: {
          'User-Agent': USER_AGENT,
          ...(options.headers || {})
        },
        signal: AbortSignal.timeout(options.timeoutMs || DEFAULT_TIMEOUT_MS)
      });
      if ((resp.status === 429 || resp.status === 503) && attempt < retries) {
        const retryAfter = Number(resp.headers.get('retry-after'));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 4000)
          : 700 * (attempt + 1);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      return resp;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }
  throw lastError || new Error('Falha de rede desconhecida');
}

function normalizeCrossrefWork(msg) {
  if (!msg) return null;
  const authors = (msg.author || msg.editor || []).map(a => {
    if (a.name) return a.name;
    return [a.family, a.given].filter(Boolean).join(', ');
  }).filter(Boolean);
  const dateParts =
    (msg.published && msg.published['date-parts'] && msg.published['date-parts'][0]) ||
    (msg['published-print'] && msg['published-print']['date-parts'] && msg['published-print']['date-parts'][0]) ||
    (msg['published-online'] && msg['published-online']['date-parts'] && msg['published-online']['date-parts'][0]) ||
    (msg.issued && msg.issued['date-parts'] && msg.issued['date-parts'][0]) ||
    [];
  let publishedDoi = null;
  if (msg.relation && Array.isArray(msg.relation['is-preprint-of']) && msg.relation['is-preprint-of'][0]) {
    publishedDoi = normalizeDoi(msg.relation['is-preprint-of'][0].id || '');
  }
  return {
    source: 'CrossRef',
    title: (msg.title && msg.title[0]) || '',
    authors,
    year: dateParts[0] || null,
    doi: normalizeDoi(msg.DOI || ''),
    type: msg.type || '',
    publishedDoi,
    raw: msg
  };
}

function normalizeOpenAlexWork(work) {
  if (!work) return null;
  const authors = (work.authorships || []).map(a => (a.author && a.author.display_name) || '').filter(Boolean);
  let publishedDoi = null;
  if (work.primary_location && work.primary_location.version === 'publishedVersion' && work.doi) {
    publishedDoi = normalizeDoi(work.doi);
  } else if (Array.isArray(work.locations)) {
    const pubLoc = work.locations.find(l => l.version === 'publishedVersion' && l.landing_page_url && /doi\.org\/10\./i.test(l.landing_page_url));
    if (pubLoc) publishedDoi = extractDoiFromUrl(pubLoc.landing_page_url);
  }
  return {
    source: 'OpenAlex',
    title: work.display_name || work.title || '',
    authors,
    year: work.publication_year || null,
    doi: normalizeDoi(work.doi || ''),
    type: work.type || '',
    isRetracted: Boolean(work.is_retracted),
    publishedDoi,
    raw: work
  };
}

function normalizeDataCiteWork(attr) {
  if (!attr) return null;
  const authors = (attr.creators || []).map(c => c.name || [c.familyName, c.givenName].filter(Boolean).join(', ')).filter(Boolean);
  return {
    source: 'DataCite',
    title: (attr.titles && attr.titles[0] && attr.titles[0].title) || '',
    authors,
    year: attr.publicationYear || null,
    doi: normalizeDoi(attr.doi || ''),
    type: (attr.types && attr.types.resourceTypeGeneral) || '',
    publishedDoi: null,
    raw: attr
  };
}

async function fetchCrossrefByDoi(doi) {
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
  if (resp.status === 404) return { notFound: true, work: null };
  if (!resp.ok) throw new Error(`CrossRef HTTP ${resp.status}`);
  const data = await resp.json();
  return { notFound: false, work: normalizeCrossrefWork(data.message) };
}

async function fetchOpenAlexByDoi(doi) {
  const url = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
  if (resp.status === 404) return { notFound: true, work: null };
  if (!resp.ok) throw new Error(`OpenAlex HTTP ${resp.status}`);
  const data = await resp.json();
  return { notFound: false, work: normalizeOpenAlexWork(data) };
}

async function fetchDataCiteByDoi(doi) {
  const url = `https://api.datacite.org/dois/${encodeURIComponent(doi)}`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/vnd.api+json' } });
  if (resp.status === 404) return { notFound: true, work: null };
  if (!resp.ok) throw new Error(`DataCite HTTP ${resp.status}`);
  const data = await resp.json();
  return { notFound: false, work: normalizeDataCiteWork(data.data && data.data.attributes) };
}

async function fetchSemanticScholarByDoi(doi, apiKey) {
  if (!apiKey) return { notFound: true, work: null, skipped: true };
  const url = `https://api.semanticscholar.org/graph/v1/paper/DOI:${encodeURIComponent(doi)}?fields=title,year,authors,externalIds,venue,publicationTypes`;
  const resp = await fetchWithRetry(url, {
    headers: { Accept: 'application/json', 'x-api-key': apiKey }
  });
  if (resp.status === 404) return { notFound: true, work: null };
  if (!resp.ok) throw new Error(`Semantic Scholar HTTP ${resp.status}`);
  const data = await resp.json();
  return {
    notFound: false,
    work: {
      source: 'Semantic Scholar',
      title: data.title || '',
      authors: (data.authors || []).map(a => a.name).filter(Boolean),
      year: data.year || null,
      doi: normalizeDoi((data.externalIds && data.externalIds.DOI) || doi),
      type: (data.publicationTypes && data.publicationTypes[0]) || '',
      publishedDoi: null,
      raw: data
    }
  };
}

async function fetchDoiRegistrationAgency(doi) {
  const url = `https://doi.org/doiRA/${encodeURIComponent(doi)}`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) return { ok: false, ra: null, status: `HTTP ${resp.status}` };
  const arr = await resp.json();
  const item = Array.isArray(arr) ? arr[0] : arr;
  if (!item) return { ok: false, ra: null, status: 'empty' };
  if (item.RA) return { ok: true, ra: String(item.RA), status: 'exists' };
  return { ok: true, ra: null, status: String(item.status || 'DOI does not exist') };
}

function parseArxivAtomEntry(xml) {
  const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/i);
  if (!entryMatch) return null;
  const block = entryMatch[1];
  const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
  const pubMatch = block.match(/<published>(\d{4})-/i);
  const doiMatch = block.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/i);
  const authors = [];
  const authorRe = /<author>\s*<name>([\s\S]*?)<\/name>/gi;
  let am;
  while ((am = authorRe.exec(block)) !== null) {
    authors.push(am[1].replace(/\s+/g, ' ').trim());
  }
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
  if (!title) return null;
  return {
    source: 'arXiv',
    title,
    authors,
    year: pubMatch ? Number(pubMatch[1]) : null,
    doi: doiMatch ? normalizeDoi(doiMatch[1]) : null,
    type: 'preprint',
    publishedDoi: doiMatch ? normalizeDoi(doiMatch[1]) : null,
    raw: null
  };
}

async function fetchArxivById(arxivId) {
  const url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/atom+xml' } });
  if (!resp.ok) throw new Error(`arXiv HTTP ${resp.status}`);
  const xml = await resp.text();
  return parseArxivAtomEntry(xml);
}

async function searchOpenAlexByTitle(title) {
  const query = stripLatexMarkup(title).slice(0, 220);
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=3`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error(`OpenAlex search HTTP ${resp.status}`);
  const data = await resp.json();
  return (data.results || []).map(normalizeOpenAlexWork).filter(Boolean);
}

async function searchCrossrefByTitle(bibEntry) {
  const qParts = [stripLatexMarkup(bibEntry.title), bibEntry.firstAuthor, bibEntry.year || ''].filter(Boolean);
  const query = qParts.join(' ').slice(0, 260);
  const url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(query)}&rows=3`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error(`CrossRef search HTTP ${resp.status}`);
  const data = await resp.json();
  return ((data.message && data.message.items) || []).map(normalizeCrossrefWork).filter(Boolean);
}

function normalizeVuFindRecord(rec, sourceName, baseHost) {
  if (!rec || !rec.title) return null;
  const authors = [];
  if (rec.authors && typeof rec.authors === 'object') {
    for (const groupName of ['primary', 'secondary', 'corporate']) {
      const group = rec.authors[groupName];
      if (!group) continue;
      if (Array.isArray(group)) {
        for (const item of group) {
          if (typeof item === 'string' && item.trim()) authors.push(item.trim());
        }
      } else if (typeof group === 'object') {
        for (const name of Object.keys(group)) {
          if (name && name.trim()) authors.push(name.trim());
        }
      }
    }
  }

  let year = null;
  if (Array.isArray(rec.publicationDates)) {
    for (const d of rec.publicationDates) {
      const m = String(d || '').match(/(\d{4})/);
      if (m) {
        year = Number(m[1]);
        break;
      }
    }
  }

  let doi = null;
  let firstUrl = null;
  if (Array.isArray(rec.urls)) {
    for (const u of rec.urls) {
      const urlStr = u && u.url ? String(u.url).trim() : '';
      if (!urlStr) continue;
      if (!firstUrl) firstUrl = urlStr;
      if (!doi) {
        const foundDoi = extractDoiFromUrl(urlStr);
        if (foundDoi) doi = foundDoi;
      }
    }
  }

  const recordUrl = rec.id
    ? `https://${baseHost}/vufind/Record/${encodeURIComponent(String(rec.id))}`
    : firstUrl;

  return {
    source: sourceName,
    title: String(rec.title).trim(),
    authors,
    year,
    doi,
    type: '',
    publishedDoi: null,
    recordUrl: recordUrl || null,
    raw: rec
  };
}

async function searchVuFindByTitle(title, baseHost, sourceName) {
  const query = stripLatexMarkup(title).slice(0, 180);
  const url = `https://${baseHost}/vufind/api/v1/search?lookfor=${encodeURIComponent(query)}&type=Title&limit=3&field[]=id&field[]=title&field[]=authors&field[]=publicationDates&field[]=urls`;
  const resp = await fetchWithRetry(url, { headers: { Accept: 'application/json' }, timeoutMs: DEFAULT_TIMEOUT_MS }, 1);
  if (!resp.ok) throw new Error(`${sourceName} HTTP ${resp.status}`);
  const data = await resp.json();
  if (!data || data.status !== 'OK' || !Array.isArray(data.records)) return [];
  return data.records.map(r => normalizeVuFindRecord(r, sourceName, baseHost)).filter(Boolean);
}

async function searchOasisbrByTitle(title) {
  return searchVuFindByTitle(title, 'oasisbr.ibict.br', 'Oasisbr');
}

async function searchBdtdByTitle(title) {
  return searchVuFindByTitle(title, 'bdtd.ibict.br', 'BDTD');
}

async function checkUrlReachability(urlStr) {
  const url = String(urlStr || '').trim();
  if (!/^https?:\/\//i.test(url)) return { ok: true, skipped: true };
  try {
    let resp = await fetchWithRetry(url, { method: 'HEAD', redirect: 'follow', timeoutMs: URL_TIMEOUT_MS }, 0);
    if (resp.status === 405 || resp.status === 403 || resp.status === 400) {
      resp = await fetchWithRetry(url, { method: 'GET', redirect: 'follow', timeoutMs: URL_TIMEOUT_MS }, 0);
    }
    if (resp.status === 404 || resp.status === 410) {
      return { ok: false, broken: true, status: resp.status, reason: `HTTP ${resp.status}` };
    }
    return { ok: true, broken: false, status: resp.status, reason: `HTTP ${resp.status}` };
  } catch (err) {
    const code = (err && err.cause && err.cause.code) || (err && err.code) || '';
    const msg = String((err && err.message) || err);
    if (code === 'ENOTFOUND' || /ENOTFOUND|ERR_NAME_NOT_RESOLVED/i.test(msg)) {
      return { ok: false, broken: true, status: null, reason: 'Domínio não resolvido (DNS)' };
    }
    return { ok: true, broken: false, status: null, reason: `Inconclusivo (${msg})` };
  }
}

// ============================================================================
// Cache Local
// ============================================================================

function loadCache(cachePath) {
  try {
    if (!fs.existsSync(cachePath)) return { schemaVersion: CACHE_SCHEMA_VERSION, entries: {} };
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
    if (parsed && parsed.schemaVersion === CACHE_SCHEMA_VERSION && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch (_) {
    // Cache inválido: recomeça limpo
  }
  return { schemaVersion: CACHE_SCHEMA_VERSION, entries: {} };
}

function saveCache(cachePath, cacheObj) {
  const dir = path.dirname(cachePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(cacheObj, null, 2), 'utf-8');
}

function getCacheKey(entry, checkUrls) {
  const parts = [
    entry.key,
    entry.type,
    entry.doi || '',
    entry.arxivId || '',
    normalizeTitle(entry.title),
    entry.firstAuthor || '',
    entry.year || '',
    checkUrls ? entry.url : ''
  ];
  return parts.join('|');
}

function getFreshCachedResult(cacheObj, cacheKey) {
  const item = cacheObj.entries[cacheKey];
  if (!item || !item.cachedAt || !item.data) return null;
  const age = Date.now() - Date.parse(item.cachedAt);
  if (Number.isNaN(age) || age > CACHE_TTL_MS) return null;
  return item.data;
}

// ============================================================================
// Motor de Auditoria por Entrada
// ============================================================================

async function auditSingleEntry(entry, opts = {}) {
  const s2ApiKey = opts.s2ApiKey !== undefined ? opts.s2ApiKey : process.env.S2_API_KEY;
  const base = {
    key: entry.key,
    type: entry.type,
    line: entry.line,
    title: stripLatexMarkup(entry.title),
    author: stripLatexMarkup(entry.author),
    year: entry.year,
    doi: entry.doi,
    doiFromUrl: entry.doiFromUrl,
    arxivId: entry.arxivId,
    url: entry.url,
    sources: [],
    status: 'UNVERIFIABLE',
    editorialStatus: 'CLEAR',
    reinstated: false,
    hasCorrection: false,
    titleScore: null,
    authorMatch: null,
    yearDiff: null,
    suggestedDoi: null,
    publishedDoi: null,
    recordUrl: null,
    notes: [],
    cached: false
  };

  if (entry.ignored) {
    base.status = 'IGNORED';
    base.notes.push('Ignorada explicitamente via comentário % check-refs-ignore');
    return base;
  }

  if (entry.doiFromUrl) {
    base.notes.push('DOI extraído do campo url; recomenda-se movê-lo para doi = {...}');
  }

  // Caso A — Entrada com DOI
  if (entry.doi) {
    const errors = [];
    const results = await Promise.allSettled([
      fetchCrossrefByDoi(entry.doi),
      fetchOpenAlexByDoi(entry.doi)
    ]);

    const crRes = results[0].status === 'fulfilled' ? results[0].value : { notFound: false, work: null, error: results[0].reason };
    const oaRes = results[1].status === 'fulfilled' ? results[1].value : { notFound: false, work: null, error: results[1].reason };
    if (crRes.error) errors.push(`CrossRef: ${crRes.error.message}`);
    if (oaRes.error) errors.push(`OpenAlex: ${oaRes.error.message}`);

    let dcRes = { notFound: true, work: null };
    if (!crRes.work && crRes.notFound) {
      try {
        dcRes = await fetchDataCiteByDoi(entry.doi);
      } catch (err) {
        errors.push(`DataCite: ${err.message}`);
        dcRes = { notFound: false, work: null };
      }
    }

    let s2Res = { notFound: true, work: null, skipped: true };
    if (s2ApiKey && (!crRes.work || !oaRes.work)) {
      try {
        s2Res = await fetchSemanticScholarByDoi(entry.doi, s2ApiKey);
      } catch (err) {
        errors.push(`Semantic Scholar: ${err.message}`);
      }
    }

    const resolvedWorks = [crRes.work, oaRes.work, dcRes.work, s2Res.work].filter(Boolean);
    if (resolvedWorks.length === 0) {
      const anyNetworkError = errors.length > 0 && (crRes.error || oaRes.error);
      if (anyNetworkError) {
        base.status = 'NETWORK_ERROR';
        base.notes.push(`Erro ao consultar APIs: ${errors.join('; ')}`);
        return base;
      }

      // Desambiguação via doi.org/doiRA
      try {
        const ra = await fetchDoiRegistrationAgency(entry.doi);
        if (ra.ok && ra.ra) {
          base.status = 'UNVERIFIABLE';
          base.sources.push(`doiRA:${ra.ra}`);
          base.notes.push(`DOI válido registrado pela agência "${ra.ra}" (não indexada em CrossRef/OpenAlex/DataCite).`);
          return base;
        }
      } catch (_) {
        // Segue para DOI_NOT_FOUND apenas se não houve erro de rede nas bases principais
      }

      base.status = 'DOI_NOT_FOUND';
      base.notes.push('DOI retornou 404 em CrossRef, OpenAlex e DataCite e não possui agência registrada em doi.org/doiRA.');
      return base;
    }

    const primary = crRes.work || oaRes.work || dcRes.work || s2Res.work;
    base.sources = resolvedWorks.map(w => w.source);

    const editorial = resolveEditorialStatus(
      crRes.work ? crRes.work.raw : null,
      oaRes.work ? oaRes.work.raw : null
    );
    base.editorialStatus = editorial.editorialStatus;
    base.reinstated = editorial.reinstated;
    base.hasCorrection = editorial.hasCorrection;
    if (editorial.reinstated) {
      base.notes.push('Houve retratação anterior seguida de reintegração (reinstatement) posterior registrada no CrossRef.');
    }
    if (editorial.hasCorrection) {
      base.notes.push('Registro possui aviso de correção/errata editorial (informativo).');
    }

    const cmp = compareMetadata(entry, primary);
    base.titleScore = cmp.titleScore;
    base.authorMatch = cmp.authorMatch;
    base.yearDiff = cmp.yearDiff;
    base.notes.push(...cmp.issues);

    const publishedDoi = (crRes.work && crRes.work.publishedDoi) || (oaRes.work && oaRes.work.publishedDoi) || null;
    if (publishedDoi && publishedDoi.toLowerCase() !== entry.doi.toLowerCase()) {
      base.publishedDoi = publishedDoi;
    }

    // Precedência: RETRACTED > EXPRESSION_OF_CONCERN > DOI_MISMATCH > METADATA_DRIFT > PREPRINT_WARNING > VERIFIED
    if (editorial.editorialStatus === 'RETRACTED') {
      base.status = 'RETRACTED';
      const noticeDois = editorial.notices.filter(n => n.kind === 'retraction' && n.doi).map(n => n.doi);
      base.notes.push(noticeDois.length > 0
        ? `Artigo retratado (aviso: ${noticeDois.join(', ')}).`
        : 'Artigo marcado como retratado nos registros oficiais.');
    } else if (editorial.editorialStatus === 'EXPRESSION_OF_CONCERN') {
      base.status = 'EXPRESSION_OF_CONCERN';
      base.notes.push('Obra possui Expressão de Preocupação editorial (Expression of Concern).');
    } else if (cmp.status === 'DOI_MISMATCH') {
      base.status = 'DOI_MISMATCH';
      base.notes.push(`Registro remoto: "${primary.title}" (${primary.year || 's/d'}).`);
    } else if (cmp.status === 'METADATA_DRIFT') {
      base.status = 'METADATA_DRIFT';
    } else if (isPreprintDoiOrType(entry.doi, primary.type)) {
      base.status = 'PREPRINT_WARNING';
      if (base.publishedDoi) {
        base.notes.push(`Preprint com possível versão publicada detectada: doi = {${base.publishedDoi}}`);
      } else {
        base.notes.push('Preprint verificado (confira se já existe versão revisada por pares antes da entrega final).');
      }
    } else {
      base.status = 'VERIFIED';
    }

    return base;
  }

  // Caso B — Entrada sem DOI, mas com arXiv ID
  if (entry.arxivId) {
    try {
      const work = await fetchArxivById(entry.arxivId);
      if (!work) {
        base.status = 'DOI_NOT_FOUND';
        base.notes.push(`Identificador arXiv "${entry.arxivId}" não retornou registro válido na API do arXiv.`);
        return base;
      }
      base.sources.push('arXiv');
      const cmp = compareMetadata(entry, work);
      base.titleScore = cmp.titleScore;
      base.authorMatch = cmp.authorMatch;
      base.yearDiff = cmp.yearDiff;
      base.notes.push(...cmp.issues);
      if (cmp.status === 'DOI_MISMATCH') {
        base.status = 'DOI_MISMATCH';
        base.notes.push(`arXiv aponta para: "${work.title}" (${work.year || 's/d'}).`);
      } else if (work.publishedDoi) {
        base.status = 'PREPRINT_WARNING';
        base.publishedDoi = work.publishedDoi;
        base.suggestedDoi = work.publishedDoi;
        base.notes.push(`Preprint verificado no arXiv com DOI publicado disponível: doi = {${work.publishedDoi}}`);
      } else {
        base.status = 'PREPRINT_WARNING';
        base.notes.push('Preprint verificado no arXiv (ainda sem DOI de periódico/conferência associado).');
      }
      return base;
    } catch (err) {
      base.status = 'NETWORK_ERROR';
      base.notes.push(`Erro ao consultar arXiv: ${err.message}`);
      return base;
    }
  }

  // Caso C — Entrada sem DOI nem arXiv
  const cleanTitle = stripLatexMarkup(entry.title);
  if (INDEXABLE_TYPES.has(entry.type) && cleanTitle.length >= 15) {
    const searchErrors = [];
    const searchPlan = THESIS_TYPES.has(entry.type)
      ? [
          { name: 'BDTD', fn: () => searchBdtdByTitle(cleanTitle) },
          { name: 'Oasisbr', fn: () => searchOasisbrByTitle(cleanTitle) },
          { name: 'OpenAlex', fn: () => searchOpenAlexByTitle(cleanTitle) },
          { name: 'CrossRef', fn: () => searchCrossrefByTitle(entry) }
        ]
      : [
          { name: 'OpenAlex', fn: () => searchOpenAlexByTitle(cleanTitle) },
          { name: 'CrossRef', fn: () => searchCrossrefByTitle(entry) },
          { name: 'Oasisbr', fn: () => searchOasisbrByTitle(cleanTitle) }
        ];

    let bestMatch = null;
    for (const provider of searchPlan) {
      try {
        const hits = await provider.fn();
        bestMatch = pickHighConfidenceTitleMatch(entry, hits);
        if (bestMatch) break;
      } catch (err) {
        searchErrors.push(`${provider.name}: ${err.message}`);
      }
    }

    if (bestMatch) {
      base.sources.push(bestMatch.work.source);
      base.titleScore = bestMatch.cmp.titleScore;
      base.authorMatch = bestMatch.cmp.authorMatch;
      base.yearDiff = bestMatch.cmp.yearDiff;
      if (bestMatch.work.doi) {
        base.suggestedDoi = bestMatch.work.doi;
      }
      if (bestMatch.work.recordUrl) {
        base.recordUrl = bestMatch.work.recordUrl;
      }

      const editorial = resolveEditorialStatus(
        bestMatch.work.source === 'CrossRef' ? bestMatch.work.raw : null,
        bestMatch.work.source === 'OpenAlex' ? bestMatch.work.raw : null
      );
      base.editorialStatus = editorial.editorialStatus;
      base.reinstated = editorial.reinstated;
      base.hasCorrection = editorial.hasCorrection;

      if (editorial.editorialStatus === 'RETRACTED') {
        base.status = 'RETRACTED';
        base.notes.push('Obra localizada por título está marcada como retratada.');
      } else if (editorial.editorialStatus === 'EXPRESSION_OF_CONCERN') {
        base.status = 'EXPRESSION_OF_CONCERN';
        base.notes.push('Obra localizada por título possui Expressão de Preocupação editorial.');
      } else if (bestMatch.work.source === 'Oasisbr' || bestMatch.work.source === 'BDTD') {
        base.status = 'VERIFIED_BY_TITLE';
        if (base.suggestedDoi) {
          base.notes.push(`Correspondência de alta confiança no ${bestMatch.work.source}. Sugestão: doi = {${base.suggestedDoi}}`);
        } else if (base.recordUrl) {
          base.notes.push(`Correspondência de alta confiança no ${bestMatch.work.source}: ${base.recordUrl}`);
        } else {
          base.notes.push(`Correspondência de alta confiança no ${bestMatch.work.source}.`);
        }
      } else {
        base.status = 'VERIFIED_BY_TITLE';
        base.notes.push(base.suggestedDoi
          ? `Correspondência de alta confiança por título. Sugestão: doi = {${base.suggestedDoi}}`
          : 'Correspondência de alta confiança por título (sem DOI retornado).');
      }
      return base;
    }

    if (searchErrors.length >= searchPlan.length) {
      base.status = 'NETWORK_ERROR';
      base.notes.push(`Erro ao buscar por título: ${searchErrors.join('; ')}`);
      return base;
    }
  }

  // Checagem opcional de URL para entradas sem DOI
  if (opts.checkUrls && entry.url) {
    const urlRes = await checkUrlReachability(entry.url);
    if (!urlRes.skipped) {
      base.sources.push('URL');
      if (urlRes.broken) {
        base.status = 'URL_BROKEN';
        base.notes.push(`URL inacessível (${urlRes.reason}): ${entry.url}`);
        return base;
      }
      base.notes.push(`URL acessível (${urlRes.reason}).`);
    }
  }

  base.status = 'UNVERIFIABLE';
  if (NON_INDEXABLE_LABELS[entry.type]) {
    base.notes.push(NON_INDEXABLE_LABELS[entry.type]);
  } else {
    base.notes.push('Não indexada por DOI/título nas bases consultadas (normal em livros nacionais, anais locais e TCCs; não indica fabricação).');
  }
  return base;
}

function pickHighConfidenceTitleMatch(bibEntry, candidates) {
  let best = null;
  for (const work of candidates || []) {
    if (!work || !work.title) continue;
    const cmp = compareMetadata(bibEntry, work);
    const okAuthor = cmp.authorMatch || !bibEntry.firstAuthor;
    const okYear = cmp.yearDiff === null || cmp.yearDiff <= 1;
    if (cmp.titleScore >= 0.88 && okAuthor && okYear) {
      if (!best || cmp.titleScore > best.cmp.titleScore) {
        best = { work, cmp };
      }
    }
  }
  return best;
}

async function auditBibEntries(entries, opts = {}) {
  const results = [];
  const cachePath = opts.cachePath || null;
  const cacheObj = (!opts.noCache && cachePath) ? loadCache(cachePath) : { schemaVersion: CACHE_SCHEMA_VERSION, entries: {} };
  let cacheDirty = false;

  for (const entry of entries) {
    const cacheKey = getCacheKey(entry, Boolean(opts.checkUrls));
    const cached = (!opts.noCache && cachePath) ? getFreshCachedResult(cacheObj, cacheKey) : null;

    if (cached && !entry.ignored) {
      results.push({ ...cached, key: entry.key, line: entry.line, cached: true });
      continue;
    }

    if (opts.offline) {
      if (entry.ignored) {
        results.push({
          key: entry.key,
          type: entry.type,
          line: entry.line,
          title: stripLatexMarkup(entry.title),
          author: stripLatexMarkup(entry.author),
          year: entry.year,
          doi: entry.doi,
          arxivId: entry.arxivId,
          url: entry.url,
          sources: [],
          status: 'IGNORED',
          editorialStatus: 'CLEAR',
          reinstated: false,
          hasCorrection: false,
          notes: ['Ignorada explicitamente via comentário % check-refs-ignore'],
          cached: false
        });
      } else {
        results.push({
          key: entry.key,
          type: entry.type,
          line: entry.line,
          title: stripLatexMarkup(entry.title),
          author: stripLatexMarkup(entry.author),
          year: entry.year,
          doi: entry.doi,
          arxivId: entry.arxivId,
          url: entry.url,
          sources: [],
          status: 'OFFLINE_SKIPPED',
          editorialStatus: 'CLEAR',
          reinstated: false,
          hasCorrection: false,
          notes: ['Modo --offline ativo e entrada ainda não está no cache local.'],
          cached: false
        });
      }
      continue;
    }

    const res = await auditSingleEntry(entry, opts);
    results.push(res);

    if (cachePath && !opts.noCache && res.status !== 'NETWORK_ERROR' && res.status !== 'IGNORED') {
      cacheObj.entries[cacheKey] = { cachedAt: new Date().toISOString(), data: res };
      cacheDirty = true;
    }
  }

  if (cacheDirty && cachePath && !opts.offline) {
    saveCache(cachePath, cacheObj);
  }

  return results;
}

function summarizeResults(results) {
  const counts = {
    total: results.length,
    VERIFIED: 0,
    VERIFIED_BY_TITLE: 0,
    PREPRINT_WARNING: 0,
    RETRACTED: 0,
    EXPRESSION_OF_CONCERN: 0,
    DOI_MISMATCH: 0,
    DOI_NOT_FOUND: 0,
    METADATA_DRIFT: 0,
    URL_BROKEN: 0,
    UNVERIFIABLE: 0,
    NETWORK_ERROR: 0,
    OFFLINE_SKIPPED: 0,
    IGNORED: 0
  };
  for (const r of results) {
    counts[r.status] = (counts[r.status] || 0) + 1;
  }
  return counts;
}

function evaluateExitCode(results, opts = {}) {
  for (const r of results) {
    if (CRITICAL_STATUSES.has(r.status)) return 1;
    if (opts.strict && STRICT_WARNING_STATUSES.has(r.status)) return 1;
  }
  return 0;
}

// ============================================================================
// Extrator Léxico de Afirmações Verificáveis (--claims)
// ============================================================================

const NON_PROSE_ENVS = new Set([
  'verbatim', 'verbatim*', 'lstlisting', 'minted', 'tikzpicture',
  'equation', 'equation*', 'align', 'align*', 'gather', 'gather*',
  'multline', 'multline*', 'tabular', 'tabularx', 'longtable'
]);

const CLAIM_CITE_RE = /\\(?:cite|citeonline|textcite|parencite|autocite|footcite|apud|apudonline)\*?(?:\s*\[[^\]]*\]){0,2}\s*\{([^}]*)\}/g;

const QUANTITATIVE_PATTERNS = [
  { label: 'percentual', re: /\d+(?:[.,]\d+)?\s*(?:\\?%|por\s+cento\b)/i },
  { label: 'p-valor', re: /\bp\s*[<=>≤≥]\s*0?[.,]\d+/i },
  { label: 'amostra-N', re: /\b[Nn]\s*=\s*\d+/ },
  { label: 'unidade-metrica', re: /\b\d+(?:[.,]\d+)?\s*(?:x\b|vezes\b|ms\b|seg\w*\b|min\b|horas?\b|dias?\b|meses?\b|anos?\b|MB\b|GB\b|KB\b|TB\b|pontos?\b|artigos?\b|estudos?\b|trabalhos?\b|casos?\b|alunos?\b|participantes?\b|usu[aá]rios?\b)/i },
  { label: 'estatistica', re: /\b(?:IC\s*95|desvio[- ]padr[aã]o|mediana|m[eé]dia\s+de\s+\d|acur[aá]cia|precis[aã]o|recall|f1[- ]score|lat[eê]ncia)\b/i }
];

const CAUSAL_STRONG_RE = /\b(comprova\w*|prova\w*|causa\w*|provoca\w*|garante\w*|elimina\w*|supera\w*|reduz\w*\s+significativamente|aumenta\w*\s+significativamente|sempre\b|nunca\b|impede\w*|determina\w*|definitiv\w*)\b/i;

const NOVELTY_RE = /\b(primeiro\s+(?:trabalho|estudo|sistema|modelo|m[eé]todo|framework)|primeira\s+(?:abordagem|solu[çc][aã]o|ferramenta|proposta)|[uú]nico\s+(?:trabalho|sistema|estudo|modelo)|[uú]nica\s+(?:solu[çc][aã]o|ferramenta|abordagem)|nenhum\s+(?:trabalho|estudo)\s+anterior|n[aã]o\s+(?:h[aá]|existem?)\s+(?:estudos?|trabalhos?)\s+(?:anteriores?|pr[eé]vios?)|in[eé]dit[oa])\b/i;

function cleanClaimDisplayText(raw) {
  return String(raw || '')
    .replace(/\\(?:cite|citeonline|textcite|parencite|autocite|footcite|apud|apudonline)\*?(?:\s*\[[^\]]*\]){0,2}\s*\{([^}]*)\}/g, '[$1]')
    .replace(/\\(?:autoref|ref|eqref|pageref)\{([^}]*)\}/g, '($1)')
    .replace(/\{\\textordmasculine\}|\\textordmasculine\b/g, 'º')
    .replace(/\{\\textordfeminine\}|\\textordfeminine\b/g, 'ª')
    .replace(/\\LaTeX\b/g, 'LaTeX')
    .replace(/\\BibTeX\b/g, 'BibTeX')
    .replace(/~/g, ' ')
    .replace(/\\(?:textbf|textit|emph|texttt|textsc|textrm)\{([^{}]*)\}/g, '$1')
    .replace(/\\(chapter|section|subsection|subsubsection)\*?\{([^{}]*)\}/g, '$2')
    .replace(/\\(?:caption|fonte|label)\s*\{([^{}]*)\}/g, '')
    .replace(/\\begin\{[^}]*\}(?:\[[^\]]*\])?|\\end\{[^}]*\}/g, ' ')
    .replace(/\\[A-Za-z]+\*?(?:\[[^\]]*\])?/g, ' ')
    .replace(/[{}$]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCitedKeysFromText(text) {
  const keys = [];
  const seen = new Set();
  CLAIM_CITE_RE.lastIndex = 0;
  let m;
  while ((m = CLAIM_CITE_RE.exec(text)) !== null) {
    for (const rawKey of m[1].split(',')) {
      const k = rawKey.trim();
      if (k && k !== '*' && !seen.has(k)) {
        seen.add(k);
        keys.push(k);
      }
    }
  }
  return keys;
}

function extractClaimsFromTex(content, relPath = 'desconhecido.tex') {
  const rawLines = String(content || '').split(/\r?\n/);
  const filteredLines = [];
  const envStack = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const lineNo = idx + 1;
    // Remove comentário % preservando \%
    let clean = '';
    for (let i = 0; i < rawLines[idx].length; i++) {
      if (rawLines[idx][i] === '\\' && i + 1 < rawLines[idx].length) {
        clean += rawLines[idx][i] + rawLines[idx][i + 1];
        i++;
        continue;
      }
      if (rawLines[idx][i] === '%') break;
      clean += rawLines[idx][i];
    }

    const beginRe = /\\begin\{([^}]+)\}/g;
    let bm;
    while ((bm = beginRe.exec(clean)) !== null) {
      if (NON_PROSE_ENVS.has(bm[1].trim())) envStack.push(bm[1].trim());
    }
    const endRe = /\\end\{([^}]+)\}/g;
    const endedNow = [];
    let em;
    while ((em = endRe.exec(clean)) !== null) {
      if (NON_PROSE_ENVS.has(em[1].trim())) endedNow.push(em[1].trim());
    }

    const insideNonProse = envStack.length > 0;
    for (const envName of endedNow) {
      const pos = envStack.lastIndexOf(envName);
      if (pos !== -1) envStack.splice(pos, 1);
    }

    if (insideNonProse) continue;
    // Ignora linhas puramente estruturais (comandos de seção, rótulo, legenda ou fonte isolada)
    if (/^\s*\\(?:chapter|section|subsection|subsubsection|label|caption|fonte|includegraphics|input|include|centering|vspace|hspace|newpage|clearpage)\b/.test(clean) && !/\\(?:cite|citeonline|textcite|parencite|autocite|footcite|apud|apudonline)\b/.test(clean)) {
      filteredLines.push({ lineNo, text: '' });
      continue;
    }
    filteredLines.push({ lineNo, text: clean });
  }

  // Agrupa parágrafos mantendo a linha inicial de cada bloco
  const paragraphs = [];
  let curLines = [];
  let curStartLine = 1;
  for (const item of filteredLines) {
    if (!item.text.trim()) {
      if (curLines.length > 0) {
        paragraphs.push({ line: curStartLine, text: curLines.join(' ') });
        curLines = [];
      }
      continue;
    }
    if (curLines.length === 0) curStartLine = item.lineNo;
    curLines.push(item.text.trim());
  }
  if (curLines.length > 0) {
    paragraphs.push({ line: curStartLine, text: curLines.join(' ') });
  }

  const claims = [];
  for (const para of paragraphs) {
    // Divide sentenças preservando abreviações comuns (ex.: p., fig., et al., n.)
    const protectedText = para.text
      .replace(/\b(et\s+al|fig|tab|cap|sec|p|pp|n|no|vol|ed|cf|ex|sr|sra|prof|dr|dra|art|inc|par)\./gi, '$1__DOT__')
      .replace(/(\d)\.(\d)/g, '$1__DOT__$2');

    const sentences = protectedText
      .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú"(\\]|\\(?:cite|textcite|citeonline))/)
      .map(s => s.replace(/__DOT__/g, '.').trim())
      .filter(s => s.length >= 20);

    for (const sentence of sentences) {
      const citedKeys = extractCitedKeysFromText(sentence);
      const display = cleanClaimDisplayText(sentence);
      if (display.length < 15) continue;

      const triggers = [];
      for (const pat of QUANTITATIVE_PATTERNS) {
        const m = display.match(pat.re);
        if (m) triggers.push(`${pat.label}:${m[0].trim()}`);
      }
      const causalMatch = display.match(CAUSAL_STRONG_RE);
      const noveltyMatch = display.match(NOVELTY_RE);

      let category = null;
      let tier = null;

      if (citedKeys.length > 0 && triggers.length > 0) {
        category = 'CITED_QUANTITATIVE';
        tier = 'ALTO_IMPACTO';
      } else if (noveltyMatch) {
        category = 'NOVELTY_CLAIM';
        tier = 'ALTO_IMPACTO';
        triggers.push(`ineditismo:${noveltyMatch[0].trim()}`);
      } else if (citedKeys.length > 0 && causalMatch) {
        category = 'CITED_CAUSAL_OR_STRONG';
        tier = 'ALTO_IMPACTO';
        triggers.push(`causal/forte:${causalMatch[0].trim()}`);
      } else if (citedKeys.length > 0) {
        category = 'CITED_GENERAL';
        tier = 'PADRAO';
      } else {
        continue;
      }

      claims.push({
        id: '',
        file: relPath.replace(/\\/g, '/'),
        line: para.line,
        tier,
        category,
        citedKeys,
        triggers,
        text: display
      });
    }
  }

  return claims;
}

function extractVerifiableClaims(rootDir, opts = {}) {
  const candidateFiles = [];
  const resumoPath = path.join(rootDir, 'src', 'pre-textuais', 'resumo.tex');
  if (fs.existsSync(resumoPath)) candidateFiles.push(resumoPath);

  for (const sub of ['capitulos', 'projeto']) {
    const dir = path.join(rootDir, 'src', sub);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.tex'))
      .sort((a, b) => a.localeCompare(b))
      .map(f => path.join(dir, f));
    candidateFiles.push(...files);
  }

  const keyFilter = opts.keys && opts.keys.length > 0 ? new Set(opts.keys) : null;
  const allClaims = [];
  for (const file of candidateFiles) {
    const rel = path.relative(rootDir, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf-8');
    const extracted = extractClaimsFromTex(content, rel);
    for (const c of extracted) {
      if (keyFilter && !c.citedKeys.some(k => keyFilter.has(k))) continue;
      allClaims.push(c);
    }
  }

  allClaims.forEach((c, idx) => {
    c.id = `CLM-${String(idx + 1).padStart(3, '0')}`;
  });

  const summary = {
    total: allClaims.length,
    ALTO_IMPACTO: allClaims.filter(c => c.tier === 'ALTO_IMPACTO').length,
    PADRAO: allClaims.filter(c => c.tier === 'PADRAO').length,
    CITED_QUANTITATIVE: allClaims.filter(c => c.category === 'CITED_QUANTITATIVE').length,
    CITED_CAUSAL_OR_STRONG: allClaims.filter(c => c.category === 'CITED_CAUSAL_OR_STRONG').length,
    NOVELTY_CLAIM: allClaims.filter(c => c.category === 'NOVELTY_CLAIM').length,
    CITED_GENERAL: allClaims.filter(c => c.category === 'CITED_GENERAL').length,
    filesScanned: candidateFiles.length
  };

  return { summary, claims: allClaims };
}

function renderClaimsMarkdownReport(report) {
  const lines = [];
  lines.push('# Mapa de Afirmações Verificáveis (`check-refs --claims`)');
  lines.push('');
  lines.push(`- **Gerado em:** ${report.generatedAt}`);
  lines.push(`- **Arquivos escaneados:** ${report.summary.filesScanned}`);
  lines.push(`- **Total de afirmações mapeadas:** ${report.summary.total} (\`${report.summary.ALTO_IMPACTO}\` ALTO_IMPACTO | \`${report.summary.PADRAO}\` PADRAO)`);
  lines.push('');
  lines.push('> **Nota metodológica:** extração léxica offline (não garante cobertura semântica total). Audite **100% das linhas `ALTO_IMPACTO`** + amostra sentinela de **10% (mín. 5)** das linhas `PADRAO` seguindo `.agents/skills/bibliographic_research/references/auditoria-afirmacoes-e-fontes.md`.');
  lines.push('');
  lines.push('## Resumo');
  lines.push('');
  lines.push('| Categoria | Risco | Quantidade |');
  lines.push('| :--- | :--- | ---: |');
  lines.push(`| \`CITED_QUANTITATIVE\` | \`ALTO_IMPACTO\` | ${report.summary.CITED_QUANTITATIVE} |`);
  lines.push(`| \`CITED_CAUSAL_OR_STRONG\` | \`ALTO_IMPACTO\` | ${report.summary.CITED_CAUSAL_OR_STRONG} |`);
  lines.push(`| \`NOVELTY_CLAIM\` | \`ALTO_IMPACTO\` | ${report.summary.NOVELTY_CLAIM} |`);
  lines.push(`| \`CITED_GENERAL\` | \`PADRAO\` | ${report.summary.CITED_GENERAL} |`);
  lines.push('');
  lines.push('## Afirmações Extraídas');
  lines.push('');
  lines.push('| ID | Local | Risco | Categoria | Chave(s) | Gatilho(s) | Trecho |');
  lines.push('| :---: | :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const c of report.claims) {
    const keys = c.citedKeys.join(', ') || '—';
    const trig = c.triggers.join(', ').replace(/\|/g, '\\|') || '—';
    const txt = c.text.replace(/\|/g, '\\|');
    lines.push(`| ${c.id} | \`${c.file}:${c.line}\` | \`${c.tier}\` | \`${c.category}\` | ${keys} | ${trig} | ${txt} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function printClaimsHumanReport(report) {
  console.log(`\n${C.bold}${C.cyan}=== Mapa de Afirmações Verificáveis (check-refs --claims) ===${C.reset}`);
  console.log(`${C.gray}Arquivos escaneados: ${report.summary.filesScanned} | Total: ${report.summary.total} (${report.summary.ALTO_IMPACTO} ALTO_IMPACTO | ${report.summary.PADRAO} PADRAO)${C.reset}\n`);

  const high = report.claims.filter(c => c.tier === 'ALTO_IMPACTO');
  if (high.length > 0) {
    console.log(`${C.yellow}${C.bold}[ALTO_IMPACTO — auditar 100%] (${high.length})${C.reset}`);
    for (const c of high) {
      const keys = c.citedKeys.length > 0 ? ` [${c.citedKeys.join(', ')}]` : '';
      const trig = c.triggers.length > 0 ? ` (${c.triggers.join(', ')})` : '';
      console.log(`  - ${C.bold}${c.id}${C.reset} ${c.category} ${c.file}:${c.line}${keys}${trig}`);
      console.log(`    ${C.gray}↳ ${c.text.slice(0, 180)}${c.text.length > 180 ? '...' : ''}${C.reset}`);
    }
    console.log('');
  } else {
    console.log(`${C.green}[OK] Nenhuma afirmação quantitativa, causal forte ou de ineditismo detectada pelos padrões léxicos.${C.reset}\n`);
  }

  console.log(`${C.gray}[PADRAO — amostragem sentinela 10%, mín. 5]: ${report.summary.PADRAO} afirmação(ões) citada(s) geral(is).${C.reset}`);
  console.log(`${C.gray}Aviso: extração léxica offline não garante cobertura semântica total; confira sempre o texto completo.${C.reset}`);
  if (report.markdownPath) {
    console.log(`${C.green}[OK]${C.reset} Mapa Markdown salvo em: ${report.markdownPath}`);
  }
  console.log('');
}

// ============================================================================
// Formatação de Saída (Terminal, JSON e Markdown)
// ============================================================================

function renderMarkdownReport(report) {
  const lines = [];
  lines.push('# Relatório de Auditoria de Referências (`check-refs`)');
  lines.push('');
  lines.push(`- **Arquivo:** \`${report.bibFile}\``);
  lines.push(`- **Gerado em:** ${report.generatedAt}`);
  lines.push(`- **Modo estrito:** ${report.strict ? 'sim' : 'não'} | **Offline:** ${report.offline ? 'sim' : 'não'} | **Apenas citadas:** ${report.citedOnly ? 'sim' : 'não'}`);
  lines.push(`- **Semantic Scholar:** ${report.semanticScholarEnabled ? 'ativo (S2_API_KEY detectada)' : 'desativado (defina S2_API_KEY para ativar)'}`);
  lines.push(`- **Resultado:** ${report.exitCode === 0 ? 'APROVADO' : 'FALHAS ENCONTRADAS'} (exit code \`${report.exitCode}\`)`);
  lines.push('');
  lines.push('## Resumo');
  lines.push('');
  lines.push('| Status | Quantidade |');
  lines.push('| :--- | ---: |');
  const order = [
    'RETRACTED', 'DOI_MISMATCH', 'DOI_NOT_FOUND',
    'EXPRESSION_OF_CONCERN', 'METADATA_DRIFT', 'URL_BROKEN',
    'PREPRINT_WARNING', 'NETWORK_ERROR',
    'VERIFIED', 'VERIFIED_BY_TITLE',
    'UNVERIFIABLE', 'OFFLINE_SKIPPED', 'IGNORED'
  ];
  for (const st of order) {
    if (report.summary[st] > 0) {
      lines.push(`| \`${st}\` | ${report.summary[st]} |`);
    }
  }
  lines.push(`| **Total** | **${report.summary.total}** |`);
  lines.push('');
  lines.push('## Detalhamento por Entrada');
  lines.push('');
  lines.push('| Chave | Tipo | Linha | Status | Fontes | Notas / Sugestões |');
  lines.push('| :--- | :--- | ---: | :--- | :--- | :--- |');
  for (const r of report.results) {
    const notes = (r.notes || []).join(' | ').replace(/\|/g, '\\|') || '—';
    const sources = (r.sources || []).join(', ') || '—';
    lines.push(`| \`${r.key}\` | \`@${r.type}\` | ${r.line} | \`${r.status}\` | ${sources}${r.cached ? ' (cache)' : ''} | ${notes} |`);
  }
  lines.push('');
  lines.push('> **Nota:** `UNVERIFIABLE` não significa referência fabricada — é esperado para livros impressos nacionais, normas/leis, anais locais e documentações institucionais sem DOI.');
  lines.push('');
  return lines.join('\n');
}

function printHumanReport(report) {
  console.log(`\n${C.bold}${C.cyan}=== Auditoria de Referências e Retratações (check-refs) ===${C.reset}`);
  console.log(`${C.gray}Arquivo: ${report.bibFile} | Entradas analisadas: ${report.summary.total}${C.reset}`);
  console.log(`${C.gray}Semantic Scholar: ${report.semanticScholarEnabled ? 'ativo (via S2_API_KEY)' : 'desativado (defina S2_API_KEY para ativar)'}${report.offline ? ' | Modo: OFFLINE' : ''}${report.strict ? ' | Modo: STRICT' : ''}${C.reset}\n`);

  const groups = [
    {
      label: 'Críticos (bloqueiam sempre)',
      color: C.red,
      items: report.results.filter(r => CRITICAL_STATUSES.has(r.status))
    },
    {
      label: 'Avisos Editoriais / Deriva / Links / Preprints',
      color: C.yellow,
      items: report.results.filter(r =>
        ['EXPRESSION_OF_CONCERN', 'METADATA_DRIFT', 'URL_BROKEN', 'PREPRINT_WARNING', 'NETWORK_ERROR'].includes(r.status)
      )
    },
    {
      label: 'Sugestões de DOI (localizadas por título com alta confiança)',
      color: C.cyan,
      items: report.results.filter(r => r.status === 'VERIFIED_BY_TITLE')
    },
    {
      label: 'Verificadas via DOI',
      color: C.green,
      items: report.results.filter(r => r.status === 'VERIFIED')
    },
    {
      label: 'Não verificáveis via DOI (não indica fabricação)',
      color: C.gray,
      items: report.results.filter(r => ['UNVERIFIABLE', 'OFFLINE_SKIPPED', 'IGNORED'].includes(r.status))
    }
  ];

  for (const g of groups) {
    if (g.items.length === 0) continue;
    console.log(`${g.color}${C.bold}[${g.label}] (${g.items.length})${C.reset}`);
    for (const r of g.items) {
      const src = r.sources && r.sources.length > 0 ? ` [${r.sources.join(', ')}${r.cached ? ' · cache' : ''}]` : '';
      const doiTag = r.doi ? ` doi:${r.doi}` : '';
      console.log(`  ${g.color}- ${r.status}${C.reset} ${C.bold}${r.key}${C.reset} (L${r.line}, @${r.type})${doiTag}${src}`);
      for (const n of r.notes || []) {
        console.log(`    ${C.gray}↳ ${n}${C.reset}`);
      }
    }
    console.log('');
  }

  if (report.markdownPath) {
    console.log(`${C.green}[OK]${C.reset} Relatório Markdown salvo em: ${report.markdownPath}`);
  }

  if (report.exitCode === 0) {
    console.log(`${C.green}${C.bold}[APROVADO]${C.reset} Nenhuma falha bloqueante detectada.`);
  } else {
    console.log(`${C.red}${C.bold}[FALHA]${C.reset} Foram encontradas referências com problemas bloqueantes${report.strict ? ' (modo --strict)' : ''}.`);
  }
  console.log('');
}

// ============================================================================
// CLI
// ============================================================================

function parseCliArgs(argv) {
  const opts = {
    bib: null,
    citedOnly: false,
    keys: [],
    claims: false,
    checkUrls: false,
    strict: false,
    json: false,
    md: false,
    mdPath: null,
    noCache: false,
    offline: false,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--cited-only') opts.citedOnly = true;
    else if (arg === '--claims') opts.claims = true;
    else if (arg === '--check-urls') opts.checkUrls = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--no-cache') opts.noCache = true;
    else if (arg === '--offline') opts.offline = true;
    else if (arg === '--md') {
      opts.md = true;
      if (argv[i + 1] && !argv[i + 1].startsWith('-')) {
        opts.mdPath = argv[++i].trim();
      }
    } else if (arg.startsWith('--md=')) {
      opts.md = true;
      opts.mdPath = arg.slice(5).trim();
    } else if (arg === '--bib' && argv[i + 1]) {
      opts.bib = argv[++i].trim();
    } else if (arg.startsWith('--bib=')) {
      opts.bib = arg.slice(6).trim();
    } else if (arg === '--key' && argv[i + 1]) {
      const vals = argv[++i].split(',').map(s => s.trim()).filter(Boolean);
      opts.keys.push(...vals);
    } else if (arg.startsWith('--key=')) {
      const vals = arg.slice(6).split(',').map(s => s.trim()).filter(Boolean);
      opts.keys.push(...vals);
    }
  }
  return opts;
}

function printHelp() {
  console.log(`
Uso: node scripts/check_refs.js [opções]
     make check-refs [ARGS="..."]
     .\\make.bat check-refs [opções]

Audita existência real, correspondência de metadados (título/autor/ano),
retratações e versões publicadas de preprints em src/referencias.bib
(CrossRef, OpenAlex, DataCite, arXiv, Oasisbr/BDTD do IBICT, doiRA e
Semantic Scholar opcional via S2_API_KEY).

Opções:
  --claims          Extrai afirmações verificáveis dos .tex (offline, sem rede) para auditoria Claim↔Fonte
  --bib=<caminho>   Caminho alternativo para o arquivo .bib (padrão: src/referencias.bib)
  --cited-only      Audita apenas chaves citadas em src/**/*.tex e slides/apresentacao.tex
  --key=<ch1,ch2>   Audita apenas chave(s) específica(s) (pode ser repetida)
  --check-urls      Testa HTTP HEAD/GET de URLs em entradas sem DOI
  --strict          Falha também em EXPRESSION_OF_CONCERN, METADATA_DRIFT e URL_BROKEN
  --json            Emite relatório estruturado em JSON
  --md[=<caminho>]  Salva relatório Markdown (padrão: src/build/check-refs-report.md)
  --no-cache        Ignora o cache local (src/build/.check-refs-cache.json)
  --offline         Não faz chamadas de rede (usa apenas cache local existente)
  --help, -h        Exibe esta ajuda

Variáveis de ambiente opcionais:
  S2_API_KEY        Ativa consultas adicionais à Semantic Scholar Graph API
  `);
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const rootDir = process.cwd();

  // Modo --claims: extração léxica offline de afirmações verificáveis (E1)
  if (opts.claims) {
    const { summary, claims } = extractVerifiableClaims(rootDir, { keys: opts.keys });
    const report = {
      schemaVersion: 1,
      mode: 'claims',
      generatedAt: new Date().toISOString(),
      summary,
      exitCode: 0,
      markdownPath: null,
      claims
    };

    if (opts.md) {
      const outPath = opts.mdPath
        ? path.resolve(rootDir, opts.mdPath)
        : path.join(rootDir, 'src', 'build', 'check-refs-claims.md');
      const outDir = path.dirname(outPath);
      if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(outPath, renderClaimsMarkdownReport(report), 'utf-8');
      report.markdownPath = path.relative(rootDir, outPath).replace(/\\/g, '/');
    }

    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printClaimsHumanReport(report);
    }
    process.exit(0);
  }

  const bibPath = opts.bib ? path.resolve(rootDir, opts.bib) : path.join(rootDir, 'src', 'referencias.bib');
  if (!fs.existsSync(bibPath)) {
    console.error(`[ERRO] Arquivo .bib não encontrado: ${bibPath}`);
    process.exit(1);
  }

  let entries = parseBibFile(fs.readFileSync(bibPath, 'utf-8'));

  if (opts.keys.length > 0) {
    const keySet = new Set(opts.keys);
    entries = entries.filter(e => keySet.has(e.key));
  }

  if (opts.citedOnly) {
    const citedKeys = collectCitedKeys(rootDir);
    entries = entries.filter(e => citedKeys.has(e.key));
  }

  const cachePath = path.join(rootDir, 'src', 'build', '.check-refs-cache.json');
  const results = await auditBibEntries(entries, {
    cachePath,
    noCache: opts.noCache,
    offline: opts.offline,
    checkUrls: opts.checkUrls,
    s2ApiKey: process.env.S2_API_KEY || ''
  });

  const summary = summarizeResults(results);
  const exitCode = evaluateExitCode(results, { strict: opts.strict });

  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    bibFile: path.relative(rootDir, bibPath).replace(/\\/g, '/'),
    strict: opts.strict,
    offline: opts.offline,
    citedOnly: opts.citedOnly,
    checkUrls: opts.checkUrls,
    semanticScholarEnabled: Boolean(process.env.S2_API_KEY),
    summary,
    exitCode,
    markdownPath: null,
    results
  };

  if (opts.md) {
    const outPath = opts.mdPath
      ? path.resolve(rootDir, opts.mdPath)
      : path.join(rootDir, 'src', 'build', 'check-refs-report.md');
    const outDir = path.dirname(outPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outPath, renderMarkdownReport(report), 'utf-8');
    report.markdownPath = path.relative(rootDir, outPath).replace(/\\/g, '/');
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanReport(report);
  }

  process.exit(exitCode);
}

module.exports = {
  parseBibFile,
  normalizeTitle,
  titleSimilarity,
  extractFirstAuthorSurname,
  compareMetadata,
  resolveEditorialStatus,
  evaluateExitCode,
  auditBibEntries,
  collectCitedKeys,
  normalizeDoi,
  extractArxivId,
  normalizeVuFindRecord,
  extractClaimsFromTex,
  extractVerifiableClaims,
  summarizeResults
};

if (require.main === module) {
  main().catch(err => {
    console.error(`[ERRO FATAL] ${err && err.stack ? err.stack : err}`);
    process.exit(1);
  });
}
