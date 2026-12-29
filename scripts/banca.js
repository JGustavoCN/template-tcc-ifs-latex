#!/usr/bin/env node
/**
 * banca.js - Ecossistema Integrado da Banca Examinadora (Template TCC IFS v3.0.0).
 *
 * Subcomandos:
 *   init           Cria docs/banca/banca.json a partir de src/metadados.tex + pastas lattes/ e privado/
 *   fetch          Enriquece banca.json via OpenAlex, ORCID e CrossRef (APIs públicas, sem CAPTCHA)
 *   import-lattes  Ingere exportações locais (XML/HTML/PDF) em docs/banca/lattes/
 *   sync           Sincroniza docs/banca/banca.json -> src/metadados.tex (Fonte Única)
 *   crossref       Cruza áreas e publicações da banca com src/referencias.bib e capítulos
 *
 * Uso:
 *   node scripts/banca.js <subcomando> [--member=<id|nome>] [--json] [--help]
 *
 * Zero dependências npm externas (Node.js 18+).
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
  cyan: isColor ? '\x1b[36m' : '',
  gray: isColor ? '\x1b[90m' : ''
};

const USER_AGENT = 'template-tcc-ifs-latex/3.0 (https://github.com/JGustavoCN/template-tcc-ifs-latex)';

const ROLE_PREFIX_MAP = {
  orientador: 'orientador',
  coorientador: 'coorientador',
  banca1: 'bancaum',
  banca2: 'bancadois',
  banca3: 'bancatres'
};

const ROLE_LABELS = {
  orientador: { M: 'Orientador', F: 'Orientadora' },
  coorientador: { M: 'Coorientador', F: 'Coorientadora' },
  banca1: { M: 'Avaliador 1', F: 'Avaliadora 1' },
  banca2: { M: 'Avaliador 2', F: 'Avaliadora 2' },
  banca3: { M: 'Avaliador 3', F: 'Avaliadora 3' }
};

function stripAccents(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function slugify(str) {
  return stripAccents(str).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'membro';
}

/**
 * Remove prefixos de titulação acadêmica para buscas em bases científicas (OpenAlex/ORCID).
 */
function stripTitlePrefix(name) {
  return String(name || '')
    .replace(/^(?:Prof\.?\s*a?\.?|Me\.?|Ma\.?|Msc\.?|Dr\.?\s*a?\.?|Esp\.?|Ph\.?D\.?)\s+/gi, '')
    .replace(/^(?:Prof\.?\s*a?\.?|Me\.?|Ma\.?|Msc\.?|Dr\.?\s*a?\.?|Esp\.?|Ph\.?D\.?)\s+/gi, '')
    .replace(/^(?:Prof\.?\s*a?\.?|Me\.?|Ma\.?|Msc\.?|Dr\.?\s*a?\.?|Esp\.?|Ph\.?D\.?)\s+/gi, '')
    .trim();
}

function extractBracedCommand(text, cmdName) {
  const re = new RegExp(`^[ \\t]*\\\\${cmdName}\\s*\\{`, 'm');
  const m = re.exec(text);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 1;
  let i = start;
  while (i < text.length && depth > 0) {
    if (text[i] === '\\') { i += 2; continue; }
    if (text[i] === '{') depth++;
    else if (text[i] === '}') depth--;
    i++;
  }
  if (depth === 0) return text.slice(start, i - 1).trim();
  return null;
}

function setOrInsertLatexMacro(content, macroName, value, anchorMacro = null) {
  const safeVal = String(value ?? '').replace(/\\/g, '').trim();
  const activeRe = new RegExp(`^([ \\t]*)\\\\${macroName}\\s*\\{[^\\r\\n]*\\}`, 'm');
  if (activeRe.test(content)) {
    return content.replace(activeRe, `$1\\${macroName}{${safeVal}}`);
  }
  const commentedRe = new RegExp(`^[ \\t]*%[ \\t]*\\\\${macroName}\\s*\\{[^\\r\\n]*\\}`, 'm');
  if (commentedRe.test(content) && safeVal !== '') {
    return content.replace(commentedRe, `\\${macroName}{${safeVal}}`);
  }
  if (anchorMacro && safeVal !== '') {
    const anchorRe = new RegExp(`^([ \\t]*\\\\${anchorMacro}\\s*\\{[^\\r\\n]*\\})`, 'm');
    if (anchorRe.test(content)) {
      return content.replace(anchorRe, `$1\n\\${macroName}{${safeVal}}`);
    }
  }
  if (safeVal !== '') {
    return content.trimEnd() + `\n\\${macroName}{${safeVal}}\n`;
  }
  return content;
}

function readBancaJson(bancaPath) {
  if (!fs.existsSync(bancaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(bancaPath, 'utf-8'));
  } catch (e) {
    throw new Error(`Falha ao ler ${bancaPath}: ${e.message}`);
  }
}

function writeBancaJson(bancaPath, data) {
  fs.mkdirSync(path.dirname(bancaPath), { recursive: true });
  fs.writeFileSync(bancaPath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

function renderMemberMarkdown(membro, defesa) {
  const roleText = (ROLE_LABELS[membro.papel] && ROLE_LABELS[membro.papel][membro.genero || 'M']) || membro.papel;
  const lines = [
    `# ${membro.nome}`,
    '',
    `> **Papel na Banca:** ${roleText}  `,
    `> **Titulação:** ${membro.titulacao || 'Não informada'}  `,
    `> **Instituição:** ${(membro.instituicao || 'Não informada').replace(/--/g, '–')}  `,
    ...(membro.campus ? [`> **Campus:** ${membro.campus}  `] : []),
    ...(defesa && defesa.data ? [`> **Defesa:** ${defesa.data}${defesa.horario ? ` · ${defesa.horario}` : ''}  `] : []),
    '',
    '## Links Acadêmicos Públicos',
    ''
  ];

  const links = membro.links || {};
  const linkRows = [];
  if (links.lattes) linkRows.push(`- **Currículo Lattes:** ${links.lattes}`);
  if (links.orcid) linkRows.push(`- **ORCID:** ${links.orcid.startsWith('http') ? links.orcid : `https://orcid.org/${links.orcid}`}`);
  if (links.scholar) linkRows.push(`- **Google Scholar:** ${links.scholar}`);
  if (links.homepage) linkRows.push(`- **Página Institucional:** ${links.homepage}`);
  lines.push(...(linkRows.length > 0 ? linkRows : ['- *(Nenhum link cadastrado ainda — execute `make banca fetch` ou `import-lattes`)*']));

  lines.push('', '## Áreas e Tópicos de Atuação', '');
  if (Array.isArray(membro.areas) && membro.areas.length > 0) {
    membro.areas.forEach(a => lines.push(`- ${a}`));
  } else {
    lines.push('- *(Sem áreas catalogadas ainda)*');
  }

  if (membro.metricas && (membro.metricas.obras > 0 || membro.metricas.citacoes > 0)) {
    lines.push(
      '',
      '## Indicadores Públicos (OpenAlex)',
      '',
      `- **Obras indexadas:** ${membro.metricas.obras || 0}`,
      `- **Citações acumuladas:** ${membro.metricas.citacoes || 0}`
    );
  }

  lines.push('', '## Publicações Recentes / Relevantes', '');
  if (Array.isArray(membro.publicacoesChave) && membro.publicacoesChave.length > 0) {
    membro.publicacoesChave.slice(0, 10).forEach(pub => {
      const venue = pub.venue ? ` *(${pub.venue})*` : '';
      const doiPart = pub.doi ? ` — DOI: \`${pub.doi}\`` : '';
      lines.push(`- **${pub.ano || 's.d.'}** — ${pub.titulo}${venue}${doiPart}`);
    });
  } else {
    lines.push('- *(Nenhuma publicação registrada ainda)*');
  }

  lines.push(
    '',
    '---',
    '*Arquivo gerado automaticamente por `scripts/banca.js`. Apenas dados acadêmicos públicos devem constar aqui; notas estratégicas de arguição pertencem a `docs/banca/privado/` (ignorado pelo Git).*',
    ''
  );
  return lines.join('\n');
}

const AUTO_MD_MARKER = 'Arquivo gerado automaticamente por `scripts/banca.js`';

/**
 * Procura um dossiê Markdown customizado já existente em docs/banca/ para evitar
 * criar esqueletos duplicados (ex.: orientador.md vs. orientador-nome-do-docente.md).
 */
function findExistingMemberDossier(bancaDir, membro, takenFiles = new Set()) {
  if (!bancaDir || !fs.existsSync(bancaDir)) return null;
  const skip = new Set(['readme.md', 'matriz-pos-banca.md']);
  const files = fs.readdirSync(bancaDir)
    .filter(f => f.toLowerCase().endsWith('.md') && !skip.has(f.toLowerCase()) && !takenFiles.has(f))
    .sort();

  const fileId = slugify(membro.id || membro.papel || membro.nome);
  const roleSlug = slugify(membro.papel || '');
  const roleIndexMatch = /^banca(\d+)$/i.exec(String(membro.papel || ''));
  const rolePatterns = [];
  if (roleSlug) rolePatterns.push(new RegExp(`(^|[-_])${roleSlug}([-_.]|$)`, 'i'));
  if (roleIndexMatch) {
    const idx = roleIndexMatch[1];
    rolePatterns.push(new RegExp(`(^|[-_])avaliador[a]?[-_]?0?${idx}([-_.]|$)`, 'i'));
  }

  const nameTokens = stripAccents(stripTitlePrefix(membro.nome || ''))
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 3);

  // 1. Dossiê explícito salvo no banca.json
  if (membro.dossie && files.includes(membro.dossie)) {
    return membro.dossie;
  }

  // 2. Match forte: 2+ tokens do nome OU padrão de papel diferente de `${fileId}.md`
  const customFiles = files.filter(f => f !== `${fileId}.md`);
  for (const f of customFiles) {
    const norm = stripAccents(f.replace(/\.md$/i, '')).toLowerCase();
    const tokenHits = nameTokens.filter(t => norm.includes(t)).length;
    if (tokenHits >= 2) return f;
  }
  for (const f of customFiles) {
    const norm = stripAccents(f).toLowerCase();
    if (rolePatterns.some(re => re.test(norm))) return f;
  }

  return null;
}

function writeMemberMarkdownFiles(bancaDir, data, opts = {}) {
  const force = Boolean(opts.force);
  const taken = new Set();
  for (const membro of data.membros || []) {
    const fileId = slugify(membro.id || membro.papel || membro.nome);
    const existingDossier = findExistingMemberDossier(bancaDir, membro, taken);
    if (existingDossier && !force) {
      const customPath = path.join(bancaDir, existingDossier);
      const customTxt = fs.existsSync(customPath) ? fs.readFileSync(customPath, 'utf-8') : '';
      const isAutoGenerated = customTxt.includes(AUTO_MD_MARKER);
      membro.dossie = existingDossier;
      taken.add(existingDossier);
      if (!isAutoGenerated) {
        continue; // Preserva dossiê autoral existente e evita gerar esqueleto duplicado
      }
      fs.writeFileSync(customPath, renderMemberMarkdown(membro, data.defesa), 'utf-8');
      continue;
    }

    const mdName = `${fileId}.md`;
    const mdPath = path.join(bancaDir, mdName);
    if (fs.existsSync(mdPath) && !force) {
      const curTxt = fs.readFileSync(mdPath, 'utf-8');
      if (!curTxt.includes(AUTO_MD_MARKER)) {
        membro.dossie = mdName;
        taken.add(mdName);
        continue;
      }
    }
    fs.writeFileSync(mdPath, renderMemberMarkdown(membro, data.defesa), 'utf-8');
    taken.add(mdName);
  }
}

function cmdInit(rootDir, opts) {
  const bancaDir = path.join(rootDir, 'docs', 'banca');
  const lattesDir = path.join(bancaDir, 'lattes');
  const privadoDir = path.join(bancaDir, 'privado');
  const bancaPath = path.join(bancaDir, 'banca.json');
  const metaPath = path.join(rootDir, 'src', 'metadados.tex');

  fs.mkdirSync(lattesDir, { recursive: true });
  fs.mkdirSync(privadoDir, { recursive: true });

  if (fs.existsSync(bancaPath) && !opts.force) {
    const existing = readBancaJson(bancaPath);
    const out = {
      ok: true,
      action: 'init',
      alreadyExists: true,
      path: 'docs/banca/banca.json',
      membros: (existing.membros || []).length,
      message: 'docs/banca/banca.json já existe. Use --force para recriar ou execute fetch / import-lattes / sync.'
    };
    if (opts.json) console.log(JSON.stringify(out, null, 2));
    else console.log(`${C.yellow}[AVISO]${C.reset} ${out.message}`);
    return;
  }

  const metaTxt = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf-8') : '';
  const data = {
    schemaVersion: '1.1',
    defesa: {
      status: extractBracedCommand(metaTxt, 'defesastatus') || 'Em elaboração',
      data: extractBracedCommand(metaTxt, 'datadefesa') || '',
      horario: extractBracedCommand(metaTxt, 'horariodefesa') || '',
      modalidade: extractBracedCommand(metaTxt, 'modalidadedefesa') || 'Híbrida',
      local: extractBracedCommand(metaTxt, 'localdefesa') || '',
      link: extractBracedCommand(metaTxt, 'linkdefesa') || '',
      nota: extractBracedCommand(metaTxt, 'notadefesa') || ''
    },
    membros: []
  };

  const takenDossiers = new Set();
  for (const [papel, prefix] of Object.entries(ROLE_PREFIX_MAP)) {
    const nome = extractBracedCommand(metaTxt, prefix);
    if (!nome) continue;
    const inst = extractBracedCommand(metaTxt, `${prefix}instituicao`) || '';
    const fem = (extractBracedCommand(metaTxt, `${prefix}feminino`) || 'nao').toLowerCase() === 'sim';
    const lattes = extractBracedCommand(metaTxt, `${prefix}lattes`) || '';
    const orcid = extractBracedCommand(metaTxt, `${prefix}orcid`) || '';
    const scholar = extractBracedCommand(metaTxt, `${prefix}scholar`) || '';
    const homepage = extractBracedCommand(metaTxt, `${prefix}site`) || extractBracedCommand(metaTxt, `${prefix}homepage`) || '';
    const areaRaw = extractBracedCommand(metaTxt, `${prefix}area`) || '';
    const areas = areaRaw ? areaRaw.split(/[;,]/).map(s => s.trim()).filter(Boolean) : [];
    const titulacao = /Dr\.?\s*a?\.?/i.test(nome) ? (fem ? 'Doutora' : 'Doutor')
      : (/Me\.?|Ma\.?|Msc\.?/i.test(nome) ? (fem ? 'Mestra' : 'Mestre') : '');

    const membroObj = {
      id: papel,
      papel,
      nome,
      titulacao,
      genero: fem ? 'F' : 'M',
      instituicao: inst,
      campus: '',
      areas,
      links: { lattes, orcid, scholar, homepage },
      metricas: { obras: 0, citacoes: 0 },
      publicacoesChave: []
    };
    const existingDossier = findExistingMemberDossier(bancaDir, membroObj, takenDossiers);
    if (existingDossier) {
      membroObj.dossie = existingDossier;
      takenDossiers.add(existingDossier);
    }
    data.membros.push(membroObj);
  }

  writeMemberMarkdownFiles(bancaDir, data, { force: opts.force });
  writeBancaJson(bancaPath, data);

  const out = {
    ok: true,
    action: 'init',
    path: 'docs/banca/banca.json',
    membros: data.membros.length,
    dirsCreated: ['docs/banca/lattes/', 'docs/banca/privado/'],
    nextSteps: [
      'Edite docs/banca/banca.json se quiser ajustar nomes/titulações',
      'Execute: make banca ARGS="fetch" (OpenAlex/ORCID/CrossRef)',
      'Coloque XML/HTML/PDF do Lattes em docs/banca/lattes/ e rode: make banca ARGS="import-lattes"',
      'Execute: make banca ARGS="sync" para atualizar src/metadados.tex'
    ]
  };

  if (opts.json) {
    console.log(JSON.stringify(out, null, 2));
  } else {
    console.log(`\n${C.green}${C.bold}✅ Estrutura da banca criada em docs/banca/!${C.reset}`);
    console.log(`   Membros importados de src/metadados.tex: ${C.bold}${data.membros.length}${C.reset}`);
    console.log(`   Pastas locais ignoradas no Git: docs/banca/lattes/ e docs/banca/privado/\n`);
    out.nextSteps.forEach((s, idx) => console.log(`   ${idx + 1}. ${s}`));
    console.log('');
  }
}

async function fetchOpenAlexAuthor(cleanName, orcid) {
  const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
  let url;
  if (orcid) {
    const cleanOrcid = orcid.replace(/^https?:\/\/orcid\.org\//i, '').trim();
    url = `https://api.openalex.org/authors/https://orcid.org/${encodeURIComponent(cleanOrcid)}`;
    const r = await fetch(url, { headers });
    if (r.ok) return await r.json();
  }
  url = `https://api.openalex.org/authors?search=${encodeURIComponent(cleanName)}&per-page=5`;
  const resp = await fetch(url, { headers });
  if (!resp.ok) throw new Error(`OpenAlex HTTP ${resp.status}`);
  const json = await resp.json();
  const results = json.results || [];
  if (results.length === 0) return null;

  // Prioriza autor com afiliação brasileira ou correspondência exata do nome normalizado
  const targetNorm = stripAccents(cleanName).toLowerCase();
  const scored = results.map(a => {
    let score = 0;
    const disp = stripAccents(a.display_name || '').toLowerCase();
    if (disp === targetNorm) score += 10;
    const insts = (a.affiliations || []).map(x => `${x.institution?.display_name || ''} ${x.institution?.country_code || ''}`).join(' ');
    if (/BR|Brazil|Brasil|Sergipe|IFS/i.test(insts)) score += 5;
    if (a.orcid) score += 2;
    score += Math.min(3, (a.works_count || 0) / 10);
    return { a, score };
  }).sort((x, y) => y.score - x.score);

  return scored[0].a;
}

async function fetchOpenAlexWorks(authorId) {
  if (!authorId) return [];
  const shortId = authorId.split('/').pop();
  const url = `https://api.openalex.org/works?filter=author.id:${encodeURIComponent(shortId)}&sort=publication_year:desc&per-page=8`;
  const resp = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (!resp.ok) return [];
  const json = await resp.json();
  return (json.results || []).map(w => ({
    titulo: w.title || 'Sem título',
    ano: w.publication_year || null,
    venue: w.primary_location?.source?.display_name || '',
    doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : ''
  }));
}

async function cmdFetch(rootDir, opts) {
  if (typeof fetch !== 'function') {
    throw new Error('Este subcomando requer Node.js v18+ com fetch nativo.');
  }
  const bancaDir = path.join(rootDir, 'docs', 'banca');
  const bancaPath = path.join(bancaDir, 'banca.json');
  const data = readBancaJson(bancaPath);
  if (!data) {
    throw new Error('docs/banca/banca.json não encontrado. Execute primeiro: make banca init');
  }

  const results = [];
  for (const membro of data.membros || []) {
    if (opts.member) {
      const f = stripAccents(opts.member).toLowerCase();
      const hit = stripAccents(membro.id || '').toLowerCase() === f || stripAccents(membro.nome || '').toLowerCase().includes(f);
      if (!hit) continue;
    }

    const cleanName = stripTitlePrefix(membro.nome);
    if (!cleanName || /exemplo/i.test(cleanName)) {
      results.push({ id: membro.id, nome: membro.nome, status: 'skipped', reason: 'Nome de exemplo/placeholder.' });
      continue;
    }

    try {
      if (!opts.json) console.log(`${C.gray}[+] Buscando "${cleanName}" no OpenAlex...${C.reset}`);
      const author = await fetchOpenAlexAuthor(cleanName, membro.links?.orcid);
      if (!author) {
        results.push({ id: membro.id, nome: membro.nome, status: 'not_found' });
        continue;
      }

      membro.links = membro.links || {};
      if (author.orcid && !membro.links.orcid) {
        membro.links.orcid = author.orcid.replace(/^https?:\/\/orcid\.org\//i, '');
      }
      const topics = (author.topics || author.x_concepts || [])
        .map(t => t.display_name)
        .filter(Boolean)
        .slice(0, 8);
      if (topics.length > 0) {
        const merged = new Set([...(membro.areas || []), ...topics]);
        membro.areas = Array.from(merged).slice(0, 12);
      }

      membro.metricas = {
        obras: author.works_count || 0,
        citacoes: author.cited_by_count || 0
      };

      const works = await fetchOpenAlexWorks(author.id);
      if (works.length > 0) {
        const byTitle = new Map();
        for (const p of [...(membro.publicacoesChave || []), ...works]) {
          const k = stripAccents(p.titulo || '').toLowerCase();
          if (k && !byTitle.has(k)) byTitle.set(k, p);
        }
        membro.publicacoesChave = Array.from(byTitle.values())
          .sort((a, b) => (b.ano || 0) - (a.ano || 0))
          .slice(0, 12);
      }

      results.push({
        id: membro.id,
        nome: membro.nome,
        status: 'updated',
        openAlexName: author.display_name,
        orcid: membro.links.orcid || null,
        obras: membro.metricas.obras,
        citacoes: membro.metricas.citacoes,
        publicacoesAdicionadas: works.length
      });
    } catch (err) {
      results.push({ id: membro.id, nome: membro.nome, status: 'error', error: err.message });
    }
  }

  writeBancaJson(bancaPath, data);
  writeMemberMarkdownFiles(bancaDir, data);

  const out = { ok: true, action: 'fetch', results };
  if (opts.json) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`\n${C.green}${C.bold}✅ Coleta pública concluída!${C.reset}`);
    results.forEach(r => {
      if (r.status === 'updated') {
        console.log(`  ${C.green}[OK]${C.reset} ${r.nome} -> ${r.openAlexName} (${r.obras} obras, ${r.citacoes} citações${r.orcid ? `, ORCID ${r.orcid}` : ''})`);
      } else if (r.status === 'skipped') {
        console.log(`  ${C.yellow}[PULADO]${C.reset} ${r.nome}: ${r.reason}`);
      } else if (r.status === 'not_found') {
        console.log(`  ${C.yellow}[NÃO ENCONTRADO]${C.reset} ${r.nome} no OpenAlex (adicione ORCID ou importe o Lattes localmente).`);
      } else {
        console.log(`  ${C.red}[ERRO]${C.reset} ${r.nome}: ${r.error}`);
      }
    });
    console.log(`\n${C.gray}💡 Próximo passo: revise docs/banca/*.md e rode 'make banca sync' para propagar a src/metadados.tex.${C.reset}\n`);
  }
}

function extractTextFromPdf(pdfPath) {
  const res = spawnSync('pdftotext', ['-enc', 'UTF-8', pdfPath, '-'], {
    encoding: 'utf-8',
    timeout: 20000,
    maxBuffer: 16 * 1024 * 1024
  });
  if (!res.error && res.status === 0 && res.stdout) return res.stdout;

  for (const py of ['python', 'python3', 'py']) {
    const pyRes = spawnSync(py, ['-c', `import fitz, sys; d=fitz.open(sys.argv[1]); print("\\n".join(p.get_text() for p in d))`, pdfPath], {
      encoding: 'utf-8',
      timeout: 20000,
      maxBuffer: 16 * 1024 * 1024
    });
    if (!pyRes.error && pyRes.status === 0 && pyRes.stdout) return pyRes.stdout;
  }
  return '';
}

function parseLattesXml(xml) {
  const idMatch = xml.match(/NUMERO-IDENTIFICADOR="(\d{16})"/);
  const nameMatch = xml.match(/NOME-COMPLETO="([^"]+)"/);
  const orcidMatch = xml.match(/ORCID-ID="([^"]+)"/);
  const instMatch = xml.match(/NOME-INSTITUICAO-EMPRESA="([^"]+)"/);
  const hasDout = /<DOUTORADO\b[^>]*ANO-DE-CONCLUSAO="(\d{4})"/i.test(xml);
  const hasMest = /<MESTRADO\b[^>]*ANO-DE-CONCLUSAO="(\d{4})"/i.test(xml);

  const areas = [];
  const areaRe = /NOME-DA-ESPECIALIDADE="([^"]+)"|NOME-DA-SUB-AREA-DO-CONHECIMENTO="([^"]+)"/g;
  let am;
  while ((am = areaRe.exec(xml)) !== null) {
    const val = (am[1] || am[2] || '').trim();
    if (val && !areas.includes(val)) areas.push(val);
    if (areas.length >= 10) break;
  }

  const pubs = [];
  const artRe = /DADOS-BASICOS-DO-ARTIGO[^>]*TITULO-DO-ARTIGO="([^"]+)"[^>]*ANO-DO-ARTIGO="(\d{4})"([^>]*)/g;
  let pm;
  while ((pm = artRe.exec(xml)) !== null) {
    const doiMatch = pm[3].match(/DOI="([^"]+)"/);
    pubs.push({ titulo: pm[1].trim(), ano: parseInt(pm[2], 10), venue: '', doi: doiMatch ? doiMatch[1] : '' });
  }
  pubs.sort((a, b) => (b.ano || 0) - (a.ano || 0));

  return {
    nome: nameMatch ? nameMatch[1].trim() : null,
    lattes: idMatch ? `http://lattes.cnpq.br/${idMatch[1]}` : null,
    orcid: orcidMatch ? orcidMatch[1].replace(/^https?:\/\/orcid\.org\//i, '').trim() : null,
    instituicao: instMatch ? instMatch[1].trim() : null,
    titulacao: hasDout ? 'Doutor' : (hasMest ? 'Mestre' : null),
    areas,
    publicacoesChave: pubs.slice(0, 10)
  };
}

function parseLattesPlainText(rawText) {
  const clean = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const idMatch = rawText.match(/lattes\.cnpq\.br\/(\d{16})/i) || clean.match(/ID\s*Lattes[:\s]+(\d{16})/i);
  const orcidMatch = rawText.match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  const hasDout = /Doutorado\s+(?:em|conclu)/i.test(clean) && !/Doutorado\s+em\s+andamento/i.test(clean);
  const hasMest = /Mestrado\s+(?:em|conclu)/i.test(clean);
  return {
    nome: null,
    lattes: idMatch ? `http://lattes.cnpq.br/${idMatch[1]}` : null,
    orcid: orcidMatch ? orcidMatch[1] : null,
    instituicao: null,
    titulacao: hasDout ? 'Doutor' : (hasMest ? 'Mestre' : null),
    areas: [],
    publicacoesChave: [],
    rawTextSample: stripAccents(clean).toLowerCase()
  };
}

function cmdImportLattes(rootDir, opts) {
  const bancaDir = path.join(rootDir, 'docs', 'banca');
  const lattesDir = path.join(bancaDir, 'lattes');
  const bancaPath = path.join(bancaDir, 'banca.json');
  const data = readBancaJson(bancaPath);
  if (!data) {
    throw new Error('docs/banca/banca.json não encontrado. Execute primeiro: make banca init');
  }

  fs.mkdirSync(lattesDir, { recursive: true });
  const files = fs.readdirSync(lattesDir).filter(f => /\.(xml|html?|pdf)$/i.test(f));

  if (files.length === 0) {
    const out = {
      ok: true,
      action: 'import-lattes',
      imported: 0,
      message: 'Nenhum arquivo encontrado em docs/banca/lattes/. Baixe manualmente do CNPq Lattes (após resolver o CAPTCHA no navegador) em XML, HTML ou PDF e salve nessa pasta.'
    };
    if (opts.json) console.log(JSON.stringify(out, null, 2));
    else console.log(`\n${C.yellow}[INFO]${C.reset} ${out.message}\n`);
    return;
  }

  const imported = [];
  for (const file of files) {
    const full = path.join(lattesDir, file);
    const ext = path.extname(file).toLowerCase();
    let parsed;
    if (ext === '.xml') {
      parsed = parseLattesXml(fs.readFileSync(full, 'utf-8'));
    } else if (ext === '.html' || ext === '.htm') {
      parsed = parseLattesPlainText(fs.readFileSync(full, 'utf-8'));
    } else {
      parsed = parseLattesPlainText(extractTextFromPdf(full));
    }

    const fileNorm = stripAccents(path.basename(file, ext)).toLowerCase();
    const membro = (data.membros || []).find(m => {
      const mNorm = stripAccents(stripTitlePrefix(m.nome)).toLowerCase();
      const parts = mNorm.split(/\s+/).filter(p => p.length > 3);
      if (parsed.nome && stripAccents(parsed.nome).toLowerCase() === mNorm) return true;
      if (parts.length > 0 && parts.some(p => fileNorm.includes(p))) return true;
      if (m.id && fileNorm.includes(m.id.toLowerCase())) return true;
      return false;
    });

    if (!membro) {
      imported.push({ file, status: 'unmatched', reason: 'Renomeie o arquivo contendo o sobrenome ou id do membro em banca.json.' });
      continue;
    }

    membro.links = membro.links || {};
    if (parsed.lattes) membro.links.lattes = parsed.lattes;
    if (parsed.orcid && !membro.links.orcid) membro.links.orcid = parsed.orcid;
    if (parsed.instituicao && !membro.instituicao) membro.instituicao = parsed.instituicao;
    if (parsed.titulacao) {
      membro.titulacao = membro.genero === 'F'
        ? (parsed.titulacao === 'Doutor' ? 'Doutora' : (parsed.titulacao === 'Mestre' ? 'Mestra' : parsed.titulacao))
        : parsed.titulacao;
    }
    if (parsed.areas && parsed.areas.length > 0) {
      membro.areas = Array.from(new Set([...parsed.areas, ...(membro.areas || [])])).slice(0, 12);
    }
    if (parsed.publicacoesChave && parsed.publicacoesChave.length > 0) {
      const byTitle = new Map();
      for (const p of [...parsed.publicacoesChave, ...(membro.publicacoesChave || [])]) {
        const k = stripAccents(p.titulo || '').toLowerCase();
        if (k && !byTitle.has(k)) byTitle.set(k, p);
      }
      membro.publicacoesChave = Array.from(byTitle.values()).slice(0, 12);
    }

    imported.push({ file, status: 'merged', memberId: membro.id, nome: membro.nome, lattes: parsed.lattes || null, titulacao: membro.titulacao || null });
  }

  writeBancaJson(bancaPath, data);
  writeMemberMarkdownFiles(bancaDir, data);

  const out = { ok: true, action: 'import-lattes', imported };
  if (opts.json) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`\n${C.green}${C.bold}✅ Importação local de Lattes concluída!${C.reset}`);
    imported.forEach(item => {
      if (item.status === 'merged') {
        console.log(`  ${C.green}[OK]${C.reset} ${item.file} -> ${item.nome}${item.lattes ? ` (${item.lattes})` : ''}`);
      } else {
        console.log(`  ${C.yellow}[NÃO ASSOCIADO]${C.reset} ${item.file}: ${item.reason}`);
      }
    });
    console.log(`\n${C.gray}💡 Próximo passo: rode 'make banca sync' para gravar os dados em src/metadados.tex.${C.reset}\n`);
  }
}

function cmdSync(rootDir, opts) {
  const bancaPath = path.join(rootDir, 'docs', 'banca', 'banca.json');
  const metaPath = path.join(rootDir, 'src', 'metadados.tex');
  const data = readBancaJson(bancaPath);
  if (!data) throw new Error('docs/banca/banca.json não encontrado. Execute primeiro: make banca init');
  if (!fs.existsSync(metaPath)) throw new Error('src/metadados.tex não encontrado.');

  let meta = fs.readFileSync(metaPath, 'utf-8');
  const updatedMacros = [];

  if (data.defesa) {
    if (data.defesa.status) { meta = setOrInsertLatexMacro(meta, 'defesastatus', data.defesa.status); updatedMacros.push('defesastatus'); }
    if (data.defesa.data !== undefined) { meta = setOrInsertLatexMacro(meta, 'datadefesa', data.defesa.data || '', 'defesastatus'); if (data.defesa.data) updatedMacros.push('datadefesa'); }
    if (data.defesa.horario !== undefined) { meta = setOrInsertLatexMacro(meta, 'horariodefesa', data.defesa.horario || '', 'datadefesa'); if (data.defesa.horario) updatedMacros.push('horariodefesa'); }
    if (data.defesa.modalidade !== undefined) { meta = setOrInsertLatexMacro(meta, 'modalidadedefesa', data.defesa.modalidade || '', 'horariodefesa'); if (data.defesa.modalidade) updatedMacros.push('modalidadedefesa'); }
    if (data.defesa.local !== undefined) { meta = setOrInsertLatexMacro(meta, 'localdefesa', data.defesa.local || '', 'modalidadedefesa'); if (data.defesa.local) updatedMacros.push('localdefesa'); }
    if (data.defesa.link !== undefined) { meta = setOrInsertLatexMacro(meta, 'linkdefesa', data.defesa.link || '', 'localdefesa'); if (data.defesa.link) updatedMacros.push('linkdefesa'); }
    if (data.defesa.nota !== undefined) { meta = setOrInsertLatexMacro(meta, 'notadefesa', data.defesa.nota || '', 'linkdefesa'); if (data.defesa.nota) updatedMacros.push('notadefesa'); }

    // Só grava \dataaprovacao se status indicar aprovação (preserva \underline antes da defesa!)
    const curDataAprov = extractBracedCommand(meta, 'dataaprovacao') || '';
    const isApproved = /aprovad/i.test(String(data.defesa.status || ''));
    if (isApproved && data.defesa.data && (!curDataAprov || /\\underline|\\hspace/.test(curDataAprov))) {
      meta = setOrInsertLatexMacro(meta, 'dataaprovacao', data.defesa.data, 'notadefesa');
      updatedMacros.push('dataaprovacao');
    }
  }

  for (const membro of data.membros || []) {
    const prefix = ROLE_PREFIX_MAP[membro.papel];
    if (!prefix) continue;
    meta = setOrInsertLatexMacro(meta, prefix, membro.nome || '');
    if (membro.instituicao) meta = setOrInsertLatexMacro(meta, `${prefix}instituicao`, membro.instituicao, prefix);
    meta = setOrInsertLatexMacro(meta, `${prefix}feminino`, membro.genero === 'F' ? 'sim' : 'nao', `${prefix}instituicao`);
    meta = setOrInsertLatexMacro(meta, `${prefix}lattes`, membro.links?.lattes || '', `${prefix}feminino`);
    meta = setOrInsertLatexMacro(meta, `${prefix}orcid`, membro.links?.orcid || '', `${prefix}lattes`);
    meta = setOrInsertLatexMacro(meta, `${prefix}scholar`, membro.links?.scholar || '', `${prefix}orcid`);
    const areaAnchor = new RegExp(`\\\\${prefix}scholar\\s*\\{`).test(meta) ? `${prefix}scholar` : `${prefix}orcid`;
    meta = setOrInsertLatexMacro(meta, `${prefix}area`, (membro.areas || []).slice(0, 4).join(', '), areaAnchor);
    updatedMacros.push(prefix);
  }

  fs.writeFileSync(metaPath, meta, 'utf-8');

  const out = { ok: true, action: 'sync', target: 'src/metadados.tex', updatedCount: updatedMacros.length, updatedMacros };
  if (opts.json) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`\n${C.green}${C.bold}✅ src/metadados.tex sincronizado com docs/banca/banca.json!${C.reset}`);
    console.log(`   Campos atualizados: ${updatedMacros.join(', ')}`);
    console.log(`${C.gray}💡 Agora LaTeX, Slides Beamer e Portal Web compartilham exatamente a mesma banca.${C.reset}\n`);
  }
}

function cmdCrossref(rootDir, opts) {
  const bancaPath = path.join(rootDir, 'docs', 'banca', 'banca.json');
  const bibPath = path.join(rootDir, 'src', 'referencias.bib');
  const capsDir = path.join(rootDir, 'src', 'capitulos');
  const data = readBancaJson(bancaPath);
  if (!data) throw new Error('docs/banca/banca.json não encontrado. Execute primeiro: make banca init');

  const bibText = fs.existsSync(bibPath) ? fs.readFileSync(bibPath, 'utf-8') : '';
  const bibNorm = stripAccents(bibText).toLowerCase();

  const chapters = [];
  if (fs.existsSync(capsDir)) {
    for (const f of fs.readdirSync(capsDir).filter(x => x.endsWith('.tex')).sort()) {
      const content = fs.readFileSync(path.join(capsDir, f), 'utf-8');
      chapters.push({ file: `src/capitulos/${f}`, norm: stripAccents(content).toLowerCase() });
    }
  }

  const report = (data.membros || []).map(m => {
    const cleanName = stripTitlePrefix(m.nome);
    const surname = stripAccents(cleanName.split(/\s+/).pop() || '').toLowerCase();
    const citedInBib = surname.length >= 3 && bibNorm.includes(surname);
    const areaTerms = (m.areas || []).map(a => stripAccents(a).toLowerCase()).filter(a => a.length >= 4);

    const matchingChapters = [];
    for (const ch of chapters) {
      const hits = areaTerms.filter(t => ch.norm.includes(t));
      if (hits.length > 0) matchingChapters.push({ file: ch.file, matchingAreas: hits });
    }

    const doiSuggestions = (m.publicacoesChave || [])
      .filter(p => p.doi && !bibNorm.includes(p.doi.toLowerCase()))
      .slice(0, 5)
      .map(p => ({ titulo: p.titulo, ano: p.ano, doi: p.doi, command: `make add-ref DOI=${p.doi}` }));

    return { id: m.id, nome: m.nome, citedInBib, matchingChapters, doiSuggestions };
  });

  const out = { ok: true, action: 'crossref', report };
  if (opts.json) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`\n${C.bold}${C.cyan}🔗 Cruzamento Banca ↔ referencias.bib ↔ Capítulos${RESET_OR_EMPTY(C.reset)}`);
    report.forEach(r => {
      console.log(`\n  ${C.bold}${r.nome}${C.reset} (${r.citedInBib ? `${C.green}citado(a) no .bib${C.reset}` : `${C.gray}não citado(a) no .bib${C.reset}`})`);
      if (r.matchingChapters.length > 0) {
        console.log(`    Capítulos com maior aderência: ${r.matchingChapters.map(c => `${c.file} [${c.matchingAreas.join(', ')}]`).join('; ')}`);
      }
      if (r.doiSuggestions.length > 0) {
        console.log(`    Publicações da banca com DOI (apenas para avaliação de leitura):`);
        r.doiSuggestions.forEach(s => console.log(`      • (${s.ano || 's.d.'}) ${s.titulo} -> ${C.cyan}${s.command}${C.reset}`));
      }
    });
    console.log('');
  }
}

function RESET_OR_EMPTY(v) { return v || ''; }

function printHelp() {
  console.log(`
Uso: node scripts/banca.js <subcomando> [opções]

Subcomandos:
  init            Cria docs/banca/banca.json a partir de src/metadados.tex + pastas locais
  fetch           Busca dados públicos (OpenAlex/ORCID/CrossRef) e gera dossiês docs/banca/*.md
  import-lattes   Ingere arquivos XML/HTML/PDF baixados manualmente em docs/banca/lattes/
  sync            Sincroniza docs/banca/banca.json diretamente para src/metadados.tex
  crossref        Cruza áreas e publicações da banca com referencias.bib e capítulos

Opções:
  --member=<id>   Restringe o comando fetch a um único membro (id ou parte do nome)
  --force         No init, recria docs/banca/banca.json mesmo se já existir
  --json          Emite saída estruturada em JSON (ideal para agentes de IA)
  --help, -h      Exibe esta ajuda
`);
}

async function main() {
  const args = process.argv.slice(2);
  const sub = args.find(a => !a.startsWith('-'));
  const opts = {
    json: args.includes('--json'),
    force: args.includes('--force'),
    help: args.includes('--help') || args.includes('-h') || !sub,
    member: (args.find(a => a.startsWith('--member=')) || '').slice(9) || null
  };

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const rootDir = path.resolve(__dirname, '..');
  try {
    if (sub === 'init') cmdInit(rootDir, opts);
    else if (sub === 'fetch') await cmdFetch(rootDir, opts);
    else if (sub === 'import-lattes') cmdImportLattes(rootDir, opts);
    else if (sub === 'sync') cmdSync(rootDir, opts);
    else if (sub === 'crossref') cmdCrossref(rootDir, opts);
    else {
      console.error(`${C.red}[ERRO] Subcomando desconhecido: '${sub}'.${C.reset}`);
      printHelp();
      process.exit(1);
    }
  } catch (err) {
    if (opts.json) console.log(JSON.stringify({ ok: false, error: err.message }, null, 2));
    else console.error(`\n${C.red}[ERRO]${C.reset} ${err.message}\n`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
} else {
  module.exports = {
    extractBracedCommand,
    setOrInsertLatexMacro,
    findExistingMemberDossier,
    writeMemberMarkdownFiles,
    renderMemberMarkdown,
    cmdInit,
    cmdSync
  };
}
