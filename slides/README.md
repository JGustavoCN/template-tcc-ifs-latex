# 🎤 Slides da Banca (Beamer 16:9 — IFS)

> **Template Oficial de Apresentação de Defesa de TCC em LaTeX**
> Instituto Federal de Educação, Ciência e Tecnologia de Sergipe (IFS) — *Campus* Lagarto
> Bacharelado em Sistemas de Informação

Este diretório (`slides/`) concentra a apresentação Beamer da defesa (versão **sem notas** e **com notas** a partir do mesmo arquivo-fonte). O TCC continua sendo a **única fonte de verdade**: metadados vêm de [`src/metadados.tex`](../src/metadados.tex), citações de [`src/referencias.bib`](../src/referencias.bib) e figuras de `src/figuras/` + `slides/resources/`.

---

## 📁 Estrutura

```text
slides/
├── apresentacao.tex             ← [Área do Aluno] Roteiro único (gera com e sem notas)
├── tema-ifs.sty                 ← [Core] Tema IFS + modo notas + macros prontas
├── resources/                   ← [Versionado] Ativos exclusivos da apresentação (ex.: vídeos/imagens)
├── README.md                    ← Este guia
└── build/                       ← [Gerado / ignorado no Git]
    ├── roteiro-fala.md          ← Roteiro em 5 camadas (comum às duas versões)
    ├── apresentacao/            ← PDF 16:9 limpo (sem notas) + mídias de resources/
    └── notas/                   ← PDF com notas (secondscreen ou intercalado) + mídias de resources/
```

---

## 🛠️ Comandos

Execute sempre da **raiz do repositório**:

| Comando (Windows) | Comando (Linux/Mac) | Finalidade |
| :--- | :--- | :--- |
| `.\make.bat slides` | `make slides` | Compila versão **sem notas** (`slides/build/apresentacao/apresentacao.pdf`). |
| `.\make.bat slides-notas` | `make slides-notas` | Compila versão **com notas** em tela dupla 32:9 (`secondscreen`, padrão Pympress/pdfpc). |
| `.\make.bat slides-notas intercalado` | `make slides-notas NOTES_MODE=intercalado` | Compila versão **com notas** em páginas alternadas 16:9 (leitura/tablet/impressão). |
| `.\make.bat slides-check --strict` | `make slides-check ARGS="--strict"` | Audita versão **normal** (`--notas`, `--secondscreen`, `--intercalado` ou `--all`; detecta mudanças via MD5 e auto-compila sem `--no-build`). |
| `.\make.bat slides-roteiro` | `make slides-roteiro` | Gera `slides/build/roteiro-fala.md` estruturado em 5 camadas. |
| `.\make.bat slides-all --strict` | `make slides-all ARGS="--strict"` | Pipeline completo: `slides` → `slides-notas` → `slides-check --all` → `slides-roteiro` → `slides-clean`. |
| `.\make.bat preview 1,2 --slides` | `make preview PAGES=1,2 ARGS="--slides"` | Renderiza PNGs da versão **sem notas** (`--issues` renderiza apenas páginas com alerta). |
| `.\make.bat preview 1,2 --slides-notas` | `make preview PAGES=1,2 ARGS="--slides-notas"` | Renderiza PNGs da versão **com notas** (ou valide o modo com `--slides-secondscreen` / `--slides-intercalado`). |
| `.\make.bat slides-clean` | `make slides-clean` | Remove auxiliares e previews de ambos os builds (preserva PDFs, mídias de `resources/` e roteiro). |
| `.\make.bat slides-cleanall` | `make slides-cleanall` | Remove toda a pasta `slides/build/` (preserva `slides/resources/`). |

---

## 🧩 Macros prontas (`slides/tema-ifs.sty`)

| Macro | Uso |
| :--- | :--- |
| `\carregarmetadadostcc{../src/metadados.tex}` | Importa metadados + helpers `\ifstitulo`, `\ifsdatadefesa`, `\ifshorariodefesa`, `\semodoprojeto`, etc. |
| `\ifsnota[Tempo \| Origem]{palavras}{tela}{complemento}{não esquecer}{transição}` | Cartão estruturado de fala (invisível sem notas; editorial em `apresentacao-notas.pdf` e parseado em `roteiro-fala.md`). |
| `\ifsencerramentonota{...}` | Injeta a nota **dentro** de `\ifsslideencerramento` (evita página extra fantasma em `secondscreen`). |
| `\ifsconfigbibcompacta` / `\ifsprintbibcolunas` | Referências ABNT em **1 única página** com 2 colunas equilibradas. |
| `\ifsbadge[variante]{texto}` / `\ifsbadgebar[rótulo]{...}` | Selos semânticos e faixas centralizadas (WCAG 1.4.1). |
| `\ifsvideobotoes[rótulo]{run_target}{web_url}` | Botão local (`run:<arquivo>`) + botão online opcional (`https://`). |
| `\keytakeaway`, `\metriccard`, `\stepitem`, `\calloutitem`, `\caveatnote`, `\slidefonte` | Componentes visuais editoriais IFS. |
| `\ifsnavbutton`, `\ifsreturnbutton`, `\backupbegin`/`\backupend`, `\ifsslideencerramento` | Navegação, backups fora de `X/N` e encerramento padronizado. |

---

## 🎛️ Ajustando espaçamentos e fontes das notas (`\ifsnota*`)

Você pode testar qualquer espaçamento ou tamanho de fonte das notas diretamente no preâmbulo de `slides/apresentacao.tex` (logo após `\usepackage{tema-ifs}`), sem editar `tema-ifs.sty`:

```latex
\setlength{\ifsnotaheaderheight}{0.74cm}  % Altura da barra escura NOTAS DO ORADOR
\setlength{\ifsnotaaccentheight}{0.06cm}  % Espessura do filete verde
\setlength{\ifsnotamarginx}{0.65cm}       % Margens laterais
\setlength{\ifsnotacontenttop}{0.24cm}    % Folga filete verde -> título
\setlength{\ifsnotatitletobar}{4pt}       % Folga título -> linha cinza
\setlength{\ifsnotabartonote}{6pt}        % Folga linha cinza -> Tempo | Origem
\setlength{\ifsnotametagap}{4pt}          % Gap após Tempo | Origem
\setlength{\ifsnotakwlabelgap}{2pt}       % Gap "Palavras-chave:" -> badges
\setlength{\ifsnotakwgap}{5pt}            % Gap após badges
\setlength{\ifsnotatelagap}{5pt}          % Gap após caixa "Na tela:"
\setlength{\ifsnotacomplabelgap}{2pt}     % Gap "Complemento:" -> bullets
\setlength{\ifsnotacompitemsep}{2pt}      % Espaço entre cada \item
\setlength{\ifsnotacompgap}{5pt}          % Gap após lista de complemento
\setlength{\ifsnotaalertgap}{5pt}         % Gap após caixa "Não esquecer:"
\setlength{\ifsnotaboxpad}{3.5pt}         % Padding vertical interno das caixas

\renewcommand{\ifsnotafontheader}{\scriptsize\bfseries}
\renewcommand{\ifsnotafonttitle}{\small\bfseries}
\renewcommand{\ifsnotafontmeta}{\scriptsize\bfseries}
\renewcommand{\ifsnotafontbody}{\scriptsize} % Teste \footnotesize se desejar corpo maior
```

Ciclo rápido de teste: `.\make.bat slides-check --secondscreen --strict` seguido de `.\make.bat preview 2,15 --slides-secondscreen`.

Guia complementar: [`docs/guias/guia-preparacao-defesa-e-slides.md`](../docs/guias/guia-preparacao-defesa-e-slides.md).
