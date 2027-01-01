#!/usr/bin/env node
/**
 * preview_page.js - Renderiza páginas do PDF compilado em PNG para inspeção visual rápida.
 *
 * Motor em cascata (Zero-Python First + Progressive Enhancement):
 *   1. pdftoppm (Poppler — já incluso no MiKTeX e poppler-utils no Linux/macOS)
 *   2. gs / gswin64c (Ghostscript completo com device png16m)
 *   3. Python + PyMuPDF (fitz) como fallback oportunista
 *
 * Uso:
 *   node scripts/preview_page.js 14
 *   node scripts/preview_page.js 14-16
 *   node scripts/preview_page.js 1,14,18 --dpi=180
 *   node scripts/preview_page.js --issues
 *   node scripts/preview_page.js 1-3 --slides
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const {
  commandExists,
  detectGhostscript,
  detectPythonWithFitz
} = require('./lib/pdf_geometry');

const rootDir = path.resolve(__dirname, '..');

function printHelp() {
  console.log(`
Uso: node scripts/preview_page.js <paginas|--issues|--sample> [opcoes]

Exemplos:
  node scripts/preview_page.js 1                       Renderiza apenas a pagina 1 do TCC
  node scripts/preview_page.js 14-16                   Renderiza as paginas 14, 15 e 16
  node scripts/preview_page.js 1,13,18                 Renderiza paginas especificas
  node scripts/preview_page.js --issues                Renderiza paginas com alertas do check.js
  node scripts/preview_page.js --issues --slides       Renderiza apenas paginas com alertas dos slides normais
  node scripts/preview_page.js --issues --slides-notas Renderiza apenas paginas com alertas dos slides com notas
  node scripts/preview_page.js 1-3 --slides            Renderiza paginas dos slides normais (16:9)
  node scripts/preview_page.js 1-2 --slides-secondscreen Renderiza paginas em modo secondscreen (32:9)
  node scripts/preview_page.js 1-4 --slides-intercalado  Renderiza paginas em modo intercalado (16:9 alternado)

Opcoes:
  --dpi=<N>              Resolucao em DPI (padrao: 150)
  --pdf=<arq>            Caminho explicito do PDF de entrada
  --slides               Usa slides/build/apresentacao/apresentacao.pdf
  --slides-notas         Usa slides/build/notas/apresentacao-notas.pdf (auto-detecta modo)
  --slides-secondscreen  Usa slides/build/notas/apresentacao-notas.pdf validando modo 32:9
  --slides-intercalado   Usa slides/build/notas/apresentacao-notas.pdf validando modo 16:9 alternado
  --mode=<m>             Complemento de --slides-notas (secondscreen | intercalado)
  --issues               Renderiza somente paginas com alertas reais
  --sample               Com --slides*, renderiza amostragem (capa, alertas e ultimo slide)
  --outdir=<dir>         Diretorio de saida
  --help, -h             Exibe esta ajuda
`);
}

function parsePageSpec(spec) {
  const pages = new Set();
  const parts = String(spec).split(',').map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p++) {
        if (p >= 1) pages.add(p);
      }
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      if (p >= 1) pages.add(p);
    } else {
      throw new Error(`Especificacao de pagina invalida: "${part}"`);
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

function inspectPdfQuick(pdfPath) {
  let widthPt = null;
  let heightPt = null;
  let aspectRatio = null;
  let compiledMode = 'unknown';
  let pageCount = null;

  try {
    const buf = fs.readFileSync(pdfPath);
    const latin = buf.toString('latin1');
    const mbMatch = latin.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
    if (mbMatch) {
      widthPt = Math.abs(parseFloat(mbMatch[3]) - parseFloat(mbMatch[1]));
      heightPt = Math.abs(parseFloat(mbMatch[4]) - parseFloat(mbMatch[2]));
      if (heightPt > 0) {
        aspectRatio = widthPt / heightPt;
        if (aspectRatio > 2.6) compiledMode = 'secondscreen';
        else if (aspectRatio >= 1.65 && aspectRatio <= 1.9) compiledMode = '16:9';
      }
    }
    const pageMatches = latin.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
    if (pageMatches) pageCount = pageMatches.length;
  } catch (e) {}

  // Tenta pdfinfo se disponível para contagem exata (ex.: streams comprimidos)
  if (commandExists('pdfinfo', ['-v'])) {
    const res = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf-8', stdio: 'pipe' });
    if (!res.error && res.status === 0 && res.stdout) {
      const m = res.stdout.match(/^Pages:\s*(\d+)/m);
      if (m) pageCount = parseInt(m[1], 10);
    }
  }

  return { widthPt, heightPt, aspectRatio, compiledMode, pageCount };
}

function isSlidesTarget(options) {
  return Boolean(options.slides || options.slidesNotas || options.slidesSecondscreen || options.slidesIntercalado);
}

function resolveSlidesCheckTarget(options) {
  if (options.slidesIntercalado) return 'intercalado';
  if (options.slidesSecondscreen) return 'secondscreen';
  if (options.slidesNotas) return options.notesMode || 'notas';
  return 'normal';
}

function resolveInputPdf(options) {
  if (options.pdf) {
    return path.isAbsolute(options.pdf) ? options.pdf : path.join(rootDir, options.pdf);
  }
  if (options.slidesNotas || options.slidesSecondscreen || options.slidesIntercalado) {
    return path.join(rootDir, 'slides', 'build', 'notas', 'apresentacao-notas.pdf');
  }
  if (options.slides) {
    const newPath = path.join(rootDir, 'slides', 'build', 'apresentacao', 'apresentacao.pdf');
    const legacyPath = path.join(rootDir, 'slides', 'build', 'apresentacao.pdf');
    return fs.existsSync(newPath) ? newPath : legacyPath;
  }
  const candidates = [
    path.join(rootDir, 'src', 'build', 'main.pdf'),
    path.join(rootDir, 'src', 'main.pdf'),
    path.join(rootDir, 'public', 'main.pdf')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function collectIssuePages(options, { sample = false } = {}) {
  if (isSlidesTarget(options)) {
    const checkSlidesPath = path.join(__dirname, 'check_slides.js');
    if (!fs.existsSync(checkSlidesPath)) return [];
    const target = resolveSlidesCheckTarget(options);
    const res = spawnSync(process.execPath, [checkSlidesPath, `--target=${target}`, '--json', '--no-build'], {
      cwd: rootDir,
      encoding: 'utf-8',
      maxBuffer: 16 * 1024 * 1024
    });
    if (!res.stdout) return [];
    try {
      const report = JSON.parse(res.stdout);
      const pages = new Set();
      const add = (p) => {
        const n = parseInt(p, 10);
        if (!isNaN(n) && n >= 1) pages.add(n);
      };
      if (sample) {
        (report.recommendedPreviewPages || []).forEach(add);
      } else if (Array.isArray(report.issuePages)) {
        report.issuePages.forEach(add);
      } else {
        (report.logAudit?.boxIssues || []).forEach(x => add(x.page));
        (report.geometryAudit?.overflows || []).forEach(x => add(x.page));
      }
      return Array.from(pages).sort((a, b) => a - b).slice(0, 12);
    } catch (e) {
      return [];
    }
  }

  const res = spawnSync(process.execPath, [path.join(__dirname, 'check.js'), '--json', '--no-build', '--build-only'], {
    cwd: rootDir,
    encoding: 'utf-8',
    maxBuffer: 16 * 1024 * 1024
  });

  if (!res.stdout) return [];

  try {
    const report = JSON.parse(res.stdout);
    const pages = new Set();

    const add = (p) => {
      const n = parseInt(p, 10);
      if (!isNaN(n) && n >= 1) pages.add(n);
    };

    (report.buildDiagnostics?.layoutIssues?.underfullVbox || []).forEach(x => add(x.page));
    (report.buildDiagnostics?.layoutIssues?.overfullVbox || []).forEach(x => add(x.page));
    (report.buildDiagnostics?.layoutIssues?.overfullHbox || []).forEach(x => { if (x.pdfPage) add(x.pdfPage); });
    (report.layoutAudit?.floatDrifts || []).forEach(x => add(x.floatPage));
    (report.geometryAudit?.marginOverflows || []).forEach(x => add(x.page));
    (report.geometryAudit?.bottomOverflows || []).forEach(x => add(x.page));
    (report.geometryAudit?.splitParagraphs || []).forEach(x => add(x.page));
    (report.geometryAudit?.inkOverflows || []).forEach(x => add(x.page));

    return Array.from(pages).sort((a, b) => a - b).slice(0, 12);
  } catch (e) {
    return [];
  }
}

function groupContiguousRanges(pages) {
  if (!pages || pages.length === 0) return [];
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push([start, end]);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push([start, end]);
  return ranges;
}

function renderRangeWithPdftoppm(pdfPath, startPage, endPage, dpi, outDir) {
  const prefix = path.join(outDir, `_tmp_r${startPage}_${endPage}`);
  const res = spawnSync('pdftoppm', ['-png', '-r', String(dpi), '-f', String(startPage), '-l', String(endPage), pdfPath, prefix], {
    stdio: 'pipe',
    encoding: 'utf-8'
  });

  const prefixBase = path.basename(prefix) + '-';
  const generated = fs.readdirSync(outDir)
    .filter(f => f.startsWith(prefixBase) && f.endsWith('.png'))
    .sort((a, b) => {
      const na = parseInt(a.slice(prefixBase.length, -4), 10) || 0;
      const nb = parseInt(b.slice(prefixBase.length, -4), 10) || 0;
      return na - nb;
    });

  if (res.error || res.status !== 0 || generated.length === 0) {
    generated.forEach(f => { try { fs.unlinkSync(path.join(outDir, f)); } catch (e) {} });
    return [];
  }

  const saved = [];
  for (let i = 0; i < generated.length; i++) {
    const file = generated[i];
    const numMatch = file.slice(prefixBase.length, -4);
    const pageNum = parseInt(numMatch, 10) || (startPage + i);
    const finalPath = path.join(outDir, `page-${String(pageNum).padStart(3, '0')}.png`);
    if (fs.existsSync(finalPath)) {
      try { fs.unlinkSync(finalPath); } catch (e) {}
    }
    fs.renameSync(path.join(outDir, file), finalPath);
    saved.push(finalPath);
  }
  return saved;
}

function renderPageWithGs(gsCmd, pdfPath, pageNum, dpi, outDir) {
  const finalPath = path.join(outDir, `page-${String(pageNum).padStart(3, '0')}.png`);
  const res = spawnSync(
    gsCmd,
    [
      '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE',
      '-sDEVICE=png16m',
      `-r${dpi}`,
      `-dFirstPage=${pageNum}`,
      `-dLastPage=${pageNum}`,
      `-sOutputFile=${finalPath}`,
      pdfPath
    ],
    { stdio: 'pipe', encoding: 'utf-8' }
  );

  if (res.error || res.status !== 0 || !fs.existsSync(finalPath)) return null;
  return finalPath;
}

function renderPagesWithPyMuPDF(pyCmd, pdfPath, pages, dpi, outDir) {
  const pyScript = [
    'import sys, os, json, fitz',
    'pdf_path = sys.argv[1]',
    'out_dir = sys.argv[2]',
    'dpi = int(sys.argv[3])',
    'pages = [int(p) for p in sys.argv[4].split(",") if p]',
    'doc = fitz.open(pdf_path)',
    'saved = []',
    'for p in pages:',
    '    if 1 <= p <= len(doc):',
    '        out = os.path.join(out_dir, f"page-{p:03d}.png")',
    '        doc[p - 1].get_pixmap(dpi=dpi).save(out)',
    '        saved.append(out)',
    'print(json.dumps(saved))'
  ].join('\n');

  const res = spawnSync(pyCmd, ['-c', pyScript, pdfPath, outDir, String(dpi), pages.join(',')], {
    encoding: 'utf-8'
  });

  if (res.error || res.status !== 0 || !res.stdout) return null;
  try {
    return JSON.parse(res.stdout);
  } catch (e) {
    return null;
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(0);
  }

  let notesMode = null;
  for (const arg of args) {
    if (arg.startsWith('--mode=')) {
      const m = arg.slice(7).trim().toLowerCase();
      if (m === 'secondscreen' || m === 'intercalado') notesMode = m;
    }
  }

  const options = {
    dpi: 150,
    pdf: null,
    slides: args.includes('--slides'),
    slidesNotas: args.includes('--slides-notas'),
    slidesSecondscreen: args.includes('--slides-secondscreen') || (args.includes('--slides-notas') && notesMode === 'secondscreen'),
    slidesIntercalado: args.includes('--slides-intercalado') || (args.includes('--slides-notas') && notesMode === 'intercalado'),
    notesMode,
    issues: args.includes('--issues'),
    sample: args.includes('--sample'),
    outdir: null,
    pageSpecs: []
  };

  for (const arg of args) {
    if (arg.startsWith('--dpi=')) options.dpi = Math.max(72, Math.min(300, parseInt(arg.slice(6), 10) || 150));
    else if (arg.startsWith('--pdf=')) options.pdf = arg.slice(6);
    else if (arg.startsWith('--outdir=')) options.outdir = arg.slice(9);
    else if (!arg.startsWith('--')) options.pageSpecs.push(arg);
  }

  const pdfPath = resolveInputPdf(options);
  if (!fs.existsSync(pdfPath)) {
    console.error(`[ERRO] PDF nao encontrado em: ${pdfPath}`);
    const hint = options.slidesIntercalado
      ? 'Execute primeiro: .\\make.bat slides-notas intercalado (ou make slides-notas NOTES_MODE=intercalado)'
      : ((options.slidesNotas || options.slidesSecondscreen)
        ? 'Execute primeiro: .\\make.bat slides-notas (ou make slides-notas)'
        : (options.slides ? 'Execute primeiro: .\\make.bat slides (ou make slides)' : 'Execute primeiro: .\\make.bat build (ou make build)'));
    console.error(hint);
    process.exit(1);
  }

  const pdfInfo = inspectPdfQuick(pdfPath);
  if (options.slidesSecondscreen && pdfInfo.compiledMode === '16:9') {
    console.error(`[ERRO] Modo divergente em ${path.relative(rootDir, pdfPath).replace(/\\/g, '/')}: o PDF atual esta em 16:9 (intercalado), mas foi solicitado --slides-secondscreen (32:9).`);
    console.error('Recompile com: .\\make.bat slides-notas secondscreen (ou make slides-notas)');
    process.exit(1);
  }
  if (options.slidesIntercalado && pdfInfo.compiledMode === 'secondscreen') {
    console.error(`[ERRO] Modo divergente em ${path.relative(rootDir, pdfPath).replace(/\\/g, '/')}: o PDF atual esta em 32:9 (secondscreen), mas foi solicitado --slides-intercalado (16:9).`);
    console.error('Recompile com: .\\make.bat slides-notas intercalado (ou make slides-notas NOTES_MODE=intercalado)');
    process.exit(1);
  }

  let pages = [];
  if (options.issues || options.sample) {
    pages = collectIssuePages(options, { sample: options.sample });
    if (pages.length === 0) {
      console.log(
        isSlidesTarget(options)
          ? `[OK] Nenhuma pagina com alertas encontrada pelo check_slides.js (${resolveSlidesCheckTarget(options)})!`
          : '[OK] Nenhuma pagina com alertas de layout ou geometria encontrada pelo check.js!'
      );
      process.exit(0);
    }
    console.log(
      options.sample
        ? `[INFO] Paginas de amostragem selecionadas (${resolveSlidesCheckTarget(options)}): ${pages.join(', ')}`
        : `[INFO] Paginas com alertas detectadas: ${pages.join(', ')}`
    );
  } else if (options.pageSpecs.length > 0) {
    try {
      pages = parsePageSpec(options.pageSpecs.join(','));
    } catch (e) {
      console.error(`[ERRO] ${e.message}`);
      process.exit(1);
    }
  } else {
    pages = [1];
  }

  if (pdfInfo.pageCount && pdfInfo.pageCount > 0) {
    const outOfRange = pages.filter(p => p > pdfInfo.pageCount);
    if (outOfRange.length > 0) {
      console.warn(`[AVISO] Pagina(s) ${outOfRange.join(', ')} fora do intervalo do PDF (${pdfInfo.pageCount} paginas) — ignoradas.`);
      pages = pages.filter(p => p <= pdfInfo.pageCount);
      if (pages.length === 0) {
        console.error(`[ERRO] Nenhuma pagina valida para renderizar (intervalo disponivel: 1-${pdfInfo.pageCount}).`);
        process.exit(1);
      }
    }
  }

  const isNotasOut = options.slidesNotas || options.slidesSecondscreen || options.slidesIntercalado;
  const defaultOutDir = isNotasOut
    ? path.join(rootDir, 'slides', 'build', 'notas', 'previews')
    : (options.slides
      ? path.join(rootDir, 'slides', 'build', 'apresentacao', 'previews')
      : path.join(rootDir, 'src', 'build', 'previews'));
  const outDir = options.outdir
    ? (path.isAbsolute(options.outdir) ? options.outdir : path.join(rootDir, options.outdir))
    : defaultOutDir;

  fs.mkdirSync(outDir, { recursive: true });

  const generatedFiles = [];
  let usedEngine = null;

  // 1. Motor primario: pdftoppm (Poppler / MiKTeX) em faixas contiguas
  if (commandExists('pdftoppm', ['-v'])) {
    usedEngine = 'pdftoppm (Poppler/MiKTeX)';
    for (const [lo, hi] of groupContiguousRanges(pages)) {
      const files = renderRangeWithPdftoppm(pdfPath, lo, hi, options.dpi, outDir);
      generatedFiles.push(...files);
    }
  }

  // 2. Fallback: Ghostscript completo (mgs / gs / gswin64c)
  if (generatedFiles.length === 0) {
    const gsCmd = detectGhostscript();
    if (gsCmd) {
      usedEngine = `${gsCmd} (Ghostscript)`;
      for (const p of pages) {
        const f = renderPageWithGs(gsCmd, pdfPath, p, options.dpi, outDir);
        if (f) generatedFiles.push(f);
      }
    }
  }

  // 3. Fallback oportunista: Python + PyMuPDF (fitz)
  if (generatedFiles.length === 0) {
    const pyCmd = detectPythonWithFitz();
    if (pyCmd) {
      usedEngine = 'PyMuPDF (fitz)';
      const files = renderPagesWithPyMuPDF(pyCmd, pdfPath, pages, options.dpi, outDir);
      if (files) generatedFiles.push(...files);
    }
  }

  if (generatedFiles.length === 0) {
    console.error('[ERRO] Nenhum motor de renderizacao PNG disponivel.');
    console.error('Instale Poppler (pdftoppm — ja incluso no MiKTeX), Ghostscript (gs) ou Python + PyMuPDF (pip install pymupdf).');
    process.exit(1);
  }

  console.log(`[OK] ${generatedFiles.length} previa(s) gerada(s) em ${options.dpi} DPI via ${usedEngine}:`);
  generatedFiles.forEach(f => {
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    const kb = Math.round(fs.statSync(f).size / 1024);
    console.log(`  • ${rel} (${kb} KB)`);
  });
}

main();
