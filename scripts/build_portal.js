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
const { execSync } = require('child_process');
const { countProjectWords } = require('./lib/word_counter');

const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const buildDir = path.join(srcDir, 'build');
const slidesDir = path.join(rootDir, 'slides');
const webDir = path.join(rootDir, 'web');
const outputDir = path.join(rootDir, 'public');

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
    const area = cleanLatex(extractBracedCommand(content, `${def.prefix}area`), modotcc);

    banca.push({
      papel: def.papel,
      rotuloPapel: isFem ? def.labelF : def.labelM,
      nome,
      instituicao: inst,
      lattes: /^https?:\/\//i.test(lattesRaw) ? lattesRaw : '',
      orcid: normalizeOrcidUrl(orcidRaw),
      area
    });
  }

  const artefatos = extractArtefatos(content);

  return {
    modotcc,
    titulo,
    autor,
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
    path.join(slidesDir, 'apresentacao.pdf'),
    path.join(outputDir, 'apresentacao.pdf')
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
  const pagesUrl = (process.env.PAGES_URL || defaultPagesUrl).replace(/\/?$/, '/');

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

/**
 * Gera metatags Google Scholar / HighWire Press e JSON-LD ScholarlyArticle.
 */
function buildAcademicSeoBlock(meta, preTextuais, repo) {
  const tags = [
    `<meta name="citation_title" content="${escapeHtmlAttr(meta.titulo)}">`,
    `<meta name="citation_author" content="${escapeHtmlAttr(meta.autor)}">`,
    `<meta name="citation_publication_date" content="${escapeHtmlAttr(meta.data)}">`,
    `<meta name="citation_dissertation_institution" content="${escapeHtmlAttr(`${meta.instituicaoNome} – ${meta.campusNome}`)}">`,
    `<meta name="citation_pdf_url" content="${escapeHtmlAttr(`${repo.pagesUrl}main.pdf`)}">`,
    `<meta name="citation_language" content="pt-BR">`
  ];
  if (preTextuais.palavrasChave.length > 0) {
    tags.push(`<meta name="citation_keywords" content="${escapeHtmlAttr(preTextuais.palavrasChave.join('; '))}">`);
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Thesis',
    name: meta.titulo,
    inLanguage: 'pt-BR',
    datePublished: meta.data,
    author: { '@type': 'Person', name: meta.autor },
    sourceOrganization: {
      '@type': 'CollegeOrUniversity',
      name: `${meta.instituicaoNome} – ${meta.campusNome}`
    },
    ...(preTextuais.resumo ? { abstract: preTextuais.resumo } : {}),
    ...(preTextuais.palavrasChave.length > 0 ? { keywords: preTextuais.palavrasChave.join(', ') } : {}),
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
    stats,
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

  const logoSvgPath = path.join(rootDir, 'logo.svg');
  if (fs.existsSync(logoSvgPath)) {
    try { fs.copyFileSync(logoSvgPath, path.join(outputDir, 'logo.svg')); } catch (e) {}
  }

  const logoIfsPath = path.join(srcDir, 'logo_ifs.png');
  if (fs.existsSync(logoIfsPath)) {
    try { fs.copyFileSync(logoIfsPath, path.join(outputDir, 'logo_ifs.png')); } catch (e) {}
  }

  let ogImageFile = 'logo_ifs.png';
  const customOgPath = path.join(webDir, 'og-cover.png');
  if (fs.existsSync(customOgPath)) {
    try {
      fs.copyFileSync(customOgPath, path.join(outputDir, 'og-cover.png'));
      ogImageFile = 'og-cover.png';
    } catch (e) {}
  }
  const ogImageUrl = `${repo.pagesUrl}${ogImageFile}`;
  const ogDescription = `${meta.tipotrabalho} de ${meta.autor} (${meta.cursoNome} – ${meta.instituicaoNome}, ${meta.campusNome}, ${meta.data}). ${stats.pages} páginas, ${words.textualWords.toLocaleString('pt-BR')} palavras.`;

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

  if (slides.hasSlides && slides.slidesPath && fs.existsSync(slides.slidesPath)) {
    const destSlidesPath = path.join(outputDir, 'apresentacao.pdf');
    try {
      if (path.resolve(slides.slidesPath) !== path.resolve(destSlidesPath)) {
        fs.copyFileSync(slides.slidesPath, destSlidesPath);
      }
      console.log(`[OK] Slides sincronizados em: ${destSlidesPath} (${slides.pages} slides, ${slides.sizeFormatted})`);
    } catch (e) {
      console.warn(`[AVISO] Não foi possível copiar slides para public/:`, e.message);
    }
  }

  // 3. Renderização do HTML com substituição de marcadores
  let templateHtml = fs.readFileSync(templatePath, 'utf-8');
  const academicSeo = buildAcademicSeoBlock(meta, preTextuais, repo);

  const badgeLabel = `${meta.instituicaoSigla} • ${meta.campusBadge}`;
  const phaseBadgeHtml = meta.modotcc === 'projeto'
    ? `<span class="brand-badge badge-phase">PROJETO TCC 1</span>`
    : '';

  templateHtml = templateHtml
    .replace('<!-- {{ACADEMIC_SEO_META}} -->', academicSeo)
    .replace(/\{\{BADGE_INSTITUCIONAL\}\}/g, badgeLabel)
    .replace('<!-- {{PHASE_BADGE}} -->', phaseBadgeHtml)
    .replace(/\{\{TITULO\}\}/g, escapeHtmlAttr(meta.titulo))
    .replace(/\{\{AUTOR\}\}/g, escapeHtmlAttr(meta.autor))
    .replace(/\{\{ROTULO_ORIENTADOR\}\}/g, escapeHtmlAttr(meta.rotuloOrientador))
    .replace(/\{\{ORIENTADOR\}\}/g, escapeHtmlAttr(meta.orientador))
    .replace(/\{\{COORIENTADOR\}\}/g, meta.coorientador ? ` &bull; ${meta.rotuloCoorientador}: ${escapeHtmlAttr(meta.coorientador)}` : '')
    .replace(/\{\{INSTITUICAO_SIGLA\}\}/g, escapeHtmlAttr(meta.instituicaoSigla))
    .replace(/\{\{INSTITUICAO_COMPLETA\}\}/g, escapeHtmlAttr(meta.instituicaoCompleta))
    .replace(/\{\{INSTITUICAO_NOME\}\}/g, escapeHtmlAttr(meta.instituicaoNome))
    .replace(/\{\{CAMPUS_NOME\}\}/g, escapeHtmlAttr(meta.campusNome))
    .replace(/\{\{CURSO_NOME\}\}/g, escapeHtmlAttr(meta.cursoNome))
    .replace(/\{\{LOCAL\}\}/g, escapeHtmlAttr(meta.local))
    .replace(/\{\{DATA\}\}/g, escapeHtmlAttr(meta.data))
    .replace(/\{\{PAGINAS\}\}/g, stats.pages.toString())
    .replace(/\{\{TAMANHO\}\}/g, stats.sizeFormatted)
    .replace(/\{\{DATA_COMPILACAO\}\}/g, repo.buildTimestamp)
    .replace(/\{\{DATA_COMPILACAO_CURTA\}\}/g, repo.buildDate)
    .replace(/\{\{COMMIT_SHA\}\}/g, repo.commitSha)
    .replace(/\{\{REPO_URL\}\}/g, repo.repoUrl)
    .replace(/\{\{PAGES_URL\}\}/g, repo.pagesUrl)
    .replace(/\{\{OG_IMAGE_URL\}\}/g, ogImageUrl)
    .replace(/\{\{OG_DESCRIPTION\}\}/g, escapeHtmlAttr(ogDescription))
    .replace(/\{\{TOTAL_REFS_BIB\}\}/g, refs.totalBibEntries.toString())
    .replace(/\{\{TOTAL_REFS_CITADAS\}\}/g, refs.totalCitedEntries.toString())
    .replace(/\{\{PALAVRAS_TEXTUAIS\}\}/g, words.textualWords.toLocaleString('pt-BR'))
    .replace(/\{\{TEMPO_LEITURA\}\}/g, words.readingTimeFormatted);

  const safePayload = JSON.stringify(portalData).replace(/<\//g, '<\\/');
  const jsonPayload = `<script id="tcc-portal-data" type="application/json">${safePayload}</script>`;
  templateHtml = templateHtml.replace('<!-- {{PORTAL_DATA_INJECTION}} -->', jsonPayload);

  const outHtmlPath = path.join(outputDir, 'index.html');
  fs.writeFileSync(outHtmlPath, templateHtml, 'utf-8');

  console.log(`[OK] Portal gerado com sucesso em: ${outHtmlPath}`);
  console.log(`     📄 Título:       ${meta.titulo}`);
  console.log(`     🏷️  Fase/Modo:    ${meta.modotcc === 'projeto' ? 'Projeto (TCC 1)' : 'Trabalho Final (TCC 2)'}`);
  console.log(`     👤 Autor:        ${meta.autor}`);
  console.log(`     🎓 ${meta.rotuloOrientador}:   ${meta.orientador}`);
  console.log(`     👥 Banca:        ${meta.banca.length} membro(s) extraído(s) de src/metadados.tex`);
  console.log(`     🔗 Artefatos:    ${meta.artefatos.length} link(s) público(s)`);
  console.log(`     🖥️  Slides:       ${slides.hasSlides ? `${slides.pages} slides (${slides.sizeFormatted})` : 'não compilados'}`);
  console.log(`     📑 Páginas:      ${stats.pages} (${stats.sizeFormatted})`);
  console.log(`     ✍️  Extensão:     ${words.textualWords.toLocaleString('pt-BR')} palavras textuais (${words.readingTimeFormatted})`);
  console.log(`     📚 Referências:  ${refs.totalCitedEntries} citadas / ${refs.totalBibEntries} cadastradas`);
  console.log(`     📌 Sumário:      ${toc.length} tópicos`);
  console.log('----------------------------------------------------');
}

buildPortal();
