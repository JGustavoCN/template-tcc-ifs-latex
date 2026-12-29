#!/usr/bin/env node
/**
 * init_project.js - Assistente de Inicialização do TCC (TCC 1 Projeto ou TCC 2 Final).
 *
 * Preenche src/metadados.tex com segurança e, opcionalmente, substitui README.md
 * a partir de README.tcc-example.md com os dados reais do aluno.
 *
 * Uso interativo:
 *   make init
 *   .\make.bat init
 *
 * Uso não-interativo (ótimo para automação e skills):
 *   node scripts/init_project.js --modo=projeto --titulo="Meu TCC" --autor="Ana Silva" --orientador="Profa. Dra. Maria" --orientadora --gerar-readme
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const isColor = process.stdout.isTTY && !process.env.NO_COLOR && !process.argv.includes('--no-color');
const C = {
  reset: isColor ? '\x1b[0m' : '',
  bold: isColor ? '\x1b[1m' : '',
  green: isColor ? '\x1b[32m' : '',
  yellow: isColor ? '\x1b[33m' : '',
  cyan: isColor ? '\x1b[36m' : '',
  gray: isColor ? '\x1b[90m' : ''
};

function getFlagValue(args, name) {
  const prefix = `--${name}=`;
  const hit = args.find(a => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : null;
}

function parseArgs() {
  const args = process.argv.slice(2);
  return {
    help: args.includes('--help') || args.includes('-h'),
    dryRun: args.includes('--dry-run'),
    gerarReadme: args.includes('--gerar-readme'),
    orientadora: args.includes('--orientadora'),
    modo: getFlagValue(args, 'modo'),
    titulo: getFlagValue(args, 'titulo'),
    autor: getFlagValue(args, 'autor'),
    orientador: getFlagValue(args, 'orientador'),
    instituicao: getFlagValue(args, 'instituicao'),
    sigla: getFlagValue(args, 'sigla'),
    campus: getFlagValue(args, 'campus'),
    curso: getFlagValue(args, 'curso'),
    local: getFlagValue(args, 'local'),
    ano: getFlagValue(args, 'ano'),
    lattes: getFlagValue(args, 'lattes'),
    orcid: getFlagValue(args, 'orcid'),
    site: getFlagValue(args, 'site')
  };
}

function setLatexMacro(content, name, value) {
  if (value === null || value === undefined || value === '') return content;
  const re = new RegExp(`^([ \\t]*\\\\${name}\\s*\\{)[^\\r\\n]*(\\})`, 'm');
  if (re.test(content)) {
    return content.replace(re, `$1${value}$2`);
  }
  return content.trimEnd() + `\n\\${name}{${value}}\n`;
}

function setInstituicaoBlock(content, instituicao, campus, curso) {
  const re = /\\instituicao\{[\s\S]*?\n\}/;
  const block = `\\instituicao{%\n    ${instituicao}\\par\n    ${campus}\\par\n    ${curso}\n}`;
  if (re.test(content)) return content.replace(re, block);
  return content;
}

function ask(rl, question, defaultVal) {
  const suffix = defaultVal ? ` [${defaultVal}]` : '';
  return new Promise(resolve => {
    rl.question(`${question}${suffix}: `, answer => {
      const val = String(answer || '').trim();
      resolve(val || defaultVal || '');
    });
  });
}

function printHelp() {
  console.log(`
Uso: node scripts/init_project.js [opções]

Sem argumentos: inicia o wizard interativo para configurar src/metadados.tex e README.md.

Flags para execução direta (não-interativa):
  --modo=projeto|final   Fase do TCC (projeto = TCC 1 | final = TCC 2)
  --titulo="..."         Título do trabalho
  --autor="..."          Nome completo do(a) estudante
  --orientador="..."     Nome completo do(a) orientador(a)
  --orientadora          Define \\orientadorfeminino{sim} ("Orientadora")
  --instituicao="..."    Nome da instituição
  --sigla="IFS"          Sigla da instituição (usada no Portal e Slides)
  --campus="..."         Campus (ex.: "Campus Lagarto")
  --curso="..."          Curso (ex.: "Bacharelado em Sistemas de Informação")
  --local="..."          Local (ex.: "Lagarto -- SE")
  --ano="2026"           Ano de entrega
  --lattes="URL"         Link público do Currículo Lattes do(a) autor(a) (opcional)
  --orcid="ID"           ORCID do(a) autor(a) (opcional, ex.: 0000-0000-0000-0000)
  --site="URL"           Site pessoal ou demo pública do projeto (opcional)
  --gerar-readme         Gera README.md do aluno a partir de README.tcc-example.md
  --dry-run              Apenas exibe o que seria alterado
  --help, -h             Exibe esta ajuda
`);
}

async function main() {
  const opts = parseArgs();
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const rootDir = path.resolve(__dirname, '..');
  const metaPath = path.join(rootDir, 'src', 'metadados.tex');
  const readmeTplPath = path.join(rootDir, 'README.tcc-example.md');
  const readmeOutPath = path.join(rootDir, 'README.md');

  const isNonInteractive = Boolean(opts.modo || opts.titulo || opts.autor || opts.orientador);

  let cfg = {
    modo: opts.modo === 'projeto' ? 'projeto' : 'final',
    titulo: opts.titulo || 'Template LaTeX ABNT para TCC: Ambiente Integrado de Escrita, Auditoria, Banca, Slides e Portal Web com IA',
    autor: opts.autor || 'Nome Completo do Autor',
    orientador: opts.orientador || 'Prof. Nome do Orientador',
    orientadora: opts.orientadora,
    instituicao: opts.instituicao || 'Instituto Federal de Educação, Ciência e Tecnologia de Sergipe',
    sigla: opts.sigla || 'IFS',
    campus: opts.campus || 'Campus Lagarto',
    curso: opts.curso || 'Bacharelado em Sistemas de Informação',
    local: opts.local || 'Lagarto -- SE',
    ano: opts.ano || String(new Date().getFullYear()),
    lattes: opts.lattes || '',
    orcid: opts.orcid || '',
    site: opts.site || '',
    gerarReadme: opts.gerarReadme
  };

  if (!isNonInteractive) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      console.log(`\n${C.bold}${C.cyan}🚀 Inicializador do TCC — Template IFS LaTeX v3.0${C.reset}\n`);
      const modoAns = (await ask(rl, 'Fase do trabalho (projeto = TCC 1 | final = TCC 2)', cfg.modo)).toLowerCase();
      cfg.modo = modoAns.startsWith('p') ? 'projeto' : 'final';
      cfg.titulo = await ask(rl, 'Título do trabalho', cfg.titulo);
      cfg.autor = await ask(rl, 'Seu nome completo', cfg.autor);
      cfg.orientador = await ask(rl, 'Nome do(a) orientador(a) (com titulação)', cfg.orientador);
      const femAns = (await ask(rl, 'É orientadora? (s/N)', cfg.orientadora ? 's' : 'N')).toLowerCase();
      cfg.orientadora = femAns === 's' || femAns === 'sim';
      cfg.sigla = await ask(rl, 'Sigla da instituição', cfg.sigla);
      cfg.instituicao = await ask(rl, 'Nome da instituição', cfg.instituicao);
      cfg.campus = await ask(rl, 'Campus', cfg.campus);
      cfg.curso = await ask(rl, 'Curso', cfg.curso);
      cfg.local = await ask(rl, 'Cidade -- UF', cfg.local);
      cfg.ano = await ask(rl, 'Ano', cfg.ano);
      cfg.lattes = await ask(rl, 'Currículo Lattes do(a) autor(a) (opcional, Enter para pular)', cfg.lattes);
      cfg.orcid = await ask(rl, 'ORCID do(a) autor(a) (opcional, Enter para pular)', cfg.orcid);
      cfg.site = await ask(rl, 'Site pessoal ou demo pública (opcional, Enter para pular)', cfg.site);
      const rmAns = (await ask(rl, 'Substituir README.md do template pelo README do seu TCC? (s/N)', 'N')).toLowerCase();
      cfg.gerarReadme = rmAns === 's' || rmAns === 'sim';
    } finally {
      rl.close();
    }
  }

  let meta = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf-8') : '';
  meta = setLatexMacro(meta, 'modotcc', cfg.modo);
  meta = setLatexMacro(meta, 'instituicaosigla', cfg.sigla);
  meta = setLatexMacro(meta, 'titulo', cfg.titulo);
  meta = setLatexMacro(meta, 'autor', cfg.autor);
  if (cfg.lattes) meta = setLatexMacro(meta, 'autorlattes', cfg.lattes);
  if (cfg.orcid) meta = setLatexMacro(meta, 'autororcid', cfg.orcid);
  if (cfg.site) meta = setLatexMacro(meta, 'autorsite', cfg.site);
  meta = setLatexMacro(meta, 'local', cfg.local);
  meta = setLatexMacro(meta, 'data', cfg.ano);
  meta = setInstituicaoBlock(meta, cfg.instituicao, cfg.campus, cfg.curso);
  meta = setLatexMacro(meta, 'orientador', cfg.orientador);
  meta = setLatexMacro(meta, 'orientadorfeminino', cfg.orientadora ? 'sim' : 'nao');

  if (opts.dryRun) {
    console.log(`\n${C.cyan}[DRY-RUN]${C.reset} Prévia de configuração:`);
    console.log(JSON.stringify(cfg, null, 2));
    return;
  }

  fs.writeFileSync(metaPath, meta, 'utf-8');
  console.log(`\n${C.green}${C.bold}✅ src/metadados.tex atualizado com sucesso!${C.reset}`);

  if (cfg.gerarReadme && fs.existsSync(readmeTplPath)) {
    const tipo = cfg.modo === 'projeto' ? 'Projeto de Trabalho de Conclusão de Curso' : 'Trabalho de Conclusão de Curso';
    const lastName = cfg.autor.trim().split(/\s+/).pop().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'autor';
    let tpl = fs.readFileSync(readmeTplPath, 'utf-8');
    tpl = tpl
      .replace(/\{\{TITULO\}\}/g, cfg.titulo)
      .replace(/\{\{TIPO_TRABALHO\}\}/g, tipo)
      .replace(/\{\{CURSO\}\}/g, cfg.curso)
      .replace(/\{\{INSTITUICAO\}\}/g, cfg.instituicao)
      .replace(/\{\{CAMPUS\}\}/g, cfg.campus)
      .replace(/\{\{LOCAL\}\}/g, cfg.local.replace(/--/g, '–'))
      .replace(/\{\{ANO\}\}/g, cfg.ano)
      .replace(/\{\{AUTOR\}\}/g, cfg.autor)
      .replace(/\{\{ORIENTADOR\}\}/g, cfg.orientador)
      .replace(/\{\{MODO_LABEL\}\}/g, cfg.modo === 'projeto' ? 'Projeto (TCC 1)' : 'Monografia Final (TCC 2)')
      .replace(/\{\{PAGES_URL\}\}/g, 'https://seu-usuario.github.io/seu-repositorio/')
      .replace(/\{\{BIB_KEY\}\}/g, `${lastName}${cfg.ano}`);
    fs.writeFileSync(readmeOutPath, tpl, 'utf-8');
    console.log(`${C.green}✅ README.md do aluno gerado a partir de README.tcc-example.md!${C.reset}`);
  }

  console.log(`\n${C.bold}Próximos passos recomendados:${C.reset}`);
  console.log(`  1. Configure a banca (quando definida): ${C.cyan}.\\make.bat banca init${C.reset}`);
  console.log(`  2. Compile e valide: ${C.cyan}.\\make.bat all && .\\make.bat check${C.reset}`);
  if (cfg.modo === 'projeto') {
    console.log(`  3. Edite o planejamento em ${C.bold}src/projeto/cronograma.tex${C.reset} (use a skill projeto_tcc).`);
  }
  console.log(`  4. Se clonou o repo (em vez de "Use this template"), limpe tags herdadas se desejar.\n`);
}

main();
