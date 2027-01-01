---
name: "Editorial Científico IFS"
description: "Sistema de design unificado para o Portal Web Acadêmico (GitHub Pages) e as Apresentações Beamer 16:9 do Instituto Federal de Sergipe (IFS)."
source: "Stitch — IFS Academic Thesis Portal Redesign (projects/8327597405199496143)"
---

# DESIGN.md — Sistema de Design Unificado (Portal Web + Slides Beamer 16:9)

Este documento consolida a identidade visual **Editorial Científico IFS**, originada no projeto Stitch *IFS Academic Thesis Portal Redesign* (`projects/8327597405199496143`), servindo como fonte única de tokens, tipografia, geometria, componentes flexíveis e limites máximos de densidade tanto para o **Portal Web Acadêmico** ([`web/template.html`](./web/template.html)) quanto para os **Slides de Defesa em Beamer 16:9** ([`slides/tema-ifs.sty`](./slides/tema-ifs.sty)).

---

## 1. Visão Geral Editorial

O sistema substitui convenções frias ou carregadas por uma estética editorial sóbria, confiável e legível, inspirada em periódicos científicos e editoras universitárias:

- **Superfície quente de papel arquivístico** (`#FAFBF9` / `#F3F6F2`) no lugar de branco puro ofuscante, com camadas tonais discretas (`#EBF3EB`, `#E9F4E0`) e bordas *hairline* (`#C0C9C1`).
- **Verde institucional do IFS (`#359830`) com sobriedade:** reservado a selos institucionais, filetes estruturais, barras de progresso e marcação de seção.
- **Verdes acessíveis para texto e controles (`#006E0C` / `#005306`):** atendem aos critérios WCAG AA/AAA sobre superfícies claras, resolvendo o baixo contraste do `#359830` puro (~3,4:1) em textos pequenos e botões projetados.
- **Modo escuro deliberado (Portal Web):** neutro ardósia-floresta (`#111613` / `#161D19`), nunca preto puro (`#000000`).

---

## 2. Tokens de Cor Unificados (Stitch / CSS ↔ LaTeX `tema-ifs.sty`)

| Papel semântico | Token Stitch / CSS (Claro) | Hex Claro | Token CSS (Escuro) | Macro LaTeX (`tema-ifs.sty`) | Uso e contraste (sobre `#FAFBF9`) |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Acento institucional** | `--ifs-green` / `ifs-green` | `#359830` | `#359830` | `IFSVerde` | Barras, filetes, marcadores gráficos e capa *(~3,4:1 — **não** usar em texto pequeno)*. |
| **Primária acessível** | `--primary` / `light.primary` | `#006E0C` | `#79DD6B` | `IFSPrimaria` | Links, numeração ativa, valores de `\metriccard`, botões e ícones *(≥ 6,3:1 — WCAG AA)*. |
| **Primária profunda** | `--primary-hover` / `ifs-green-deep` | `#005306` | `#94EA87` | `IFSVerdeProfundo` | Texto sobre `IFSVerdeSuave`, títulos de `block`, `\keytakeaway` e botões *(≥ 9,2:1 — WCAG AAA)*. |
| **Acento luminoso** | `dark.primary` | `#79DD6B` | `#79DD6B` | `IFSVerdeClaro` | Subtítulos/filetes sobre fundo escuro (capa e encerramento) e série primária de barras. |
| **Verde secundário médio** | `light.secondary` | `#42673A` | `#A7D29B` | `IFSVerdeMedio` | Subitens de lista e traços discretos em fundo claro *(≥ 6,1:1)*. |
| **Fundo suave verde** | `--primary-soft` / `ifs-green-tint` | `#E9F4E0` | `#005306` | `IFSVerdeSuave` | Títulos de `block`, `\metriccard`, `\keytakeaway`, badges `verde` e botões. |
| **Superfície principal** | `--bg-surface` / `light.surface` | `#FAFBF9` | `#161D19` | `IFSFundo` | Fundo geral dos slides e cartões principais (papel editorial quente). |
| **Superfície baixa** | `--bg-base` / `surface-container-low` | `#F3F6F2` | `#111613` | `IFSSuperficieBaixa` | Corpo de `block`, `\caveatnote`, `\calloutitem` e fundo da página do Portal. |
| **Superfície média** | `--bg-subtle` / `surface-container` | `#EBF3EB` | `#1E2621` | `IFSSuperficie` | `exampleblock`, badge `neutro` e cabeçalhos sutis. |
| **Tinta principal** | `--text-main` / `light.on-surface` | `#161D19` | `#EBF3EB` | `IFSGrafite` | Títulos, corpo principal e fundo escuro de capa/encerramento *(≥ 16:1)*. |
| **Tinta secundária** | `--text-muted` / `on-surface-variant` | `#414943` | `#C0C9C1` | `IFSCinzaTexto` | Subtítulos, rodapé, `\slidefonte`, legendas e notas *(≥ 8,7:1)*. |
| **Borda sutil** | `--border-subtle` / `outline-variant` | `#C0C9C1` | `#2F3832` | `IFSCinzaClaro` | Linhas divisórias, contornos de cartões e trilha da barra de progresso. |
| **Borda forte / eixo** | `--border-control` / `outline` | `#717973` | `#8B938C` | `IFSBordaForte` | Controles de formulário, eixos de gráficos e série de linha de base *(≥ 3:1 — WCAG 1.4.11)*. |
| **Aviso / parcial** | `--status-fg` | `#7A4500` | `#FDE68A` | `IFSAviso` | Texto de selo `Parcial` / ressalvas moderadas *(sobre `IFSAvisoSuave`)*. |
| **Fundo de aviso** | `--status-bg` | `#FEF3C7` | `#451A03` | `IFSAvisoSuave` | Fundo do `\ifsbadge[aviso]`. |
| **Alerta / erro** | `colors.error` | `#BA1A1A` | `#F87171` | `IFSVermelho` | Apenas `alertblock`, riscos, salvaguardas ou falhas reais *(nunca para etapas normais)*. |
| **Fundo de alerta** | — | `#FCEEEE` | — | `IFSAlertaSuave` | Fundo suave de `alertblock` e `\ifsbadge[alerta]`. |

### Regras de Uso Semântico de Cor (WCAG 1.4.1)

1. **Nunca use cor sozinha para indicar status:** em matrizes comparativas, combine cor e rótulo textual (`\ifsbadge[verde]{Atende}`, `\ifsbadge[aviso]{Parcial}`, `\ifsbadge[neutro]{Não trata}`).
2. **Sem vermelho decorativo:** não use `IFSVermelho` para numerar ou diferenciar etapas normais de metodologia ou cronograma; reserve-o para `alertblock`, falhas, exceções críticas ou riscos.
3. **Respeite o piso de contraste em projeção:** sobre fundo claro (`IFSFundo`, `IFSSuperficieBaixa`, `IFSVerdeSuave`), textos `\scriptsize` ou menores devem usar `IFSGrafite`, `IFSCinzaTexto`, `IFSPrimaria`, `IFSVerdeProfundo`, `IFSAviso` ou `IFSVermelho`.

---

## 3. Tipografia e Piso de Legibilidade

### Portal Web (`web/template.html`)
- **Títulos e Resumo/Abstract (`--font-editorial`):** `Gelasio` (serifa transicional editorial, `400/600/700`).
- **Interface, navegação e listas (`--font-body`):** `PT Sans` (`400/700`).
- **BibTeX, commits, paginação e métricas (`--font-mono`):** `Red Hat Mono` (`400/500`) com `font-variant-numeric: tabular-nums`.

### Slides Beamer 16:9 (`slides/tema-ifs.sty` — 100% `pdflatex`)
- **Família base:** `Latin Modern Sans` (`lmodern` + `professionalfonts`), garantindo nitidez vetorial sem dependências de fontes externas no Overleaf.
- **Escala recomendada e piso mínimo:**
  - Título do slide (`frametitle`): `\Large\bfseries`
  - Subtítulo (`framesubtitle`): `\small\mdseries` em `IFSCinzaTexto`
  - Valor de destaque (`\metriccard`): `\LARGE\bfseries` *(ou `\Large` para rótulos longos)* em `IFSPrimaria`
  - Corpo principal e `\keytakeaway`: `\normalsize` ou `\footnotesize`
  - Legendas, `\caveatnote`, `\calloutitem`, rodapé e descrições de `\stepitem`: `\scriptsize`
  - `\tiny`: **exclusivo** para `\slidefonte`, `\ifsbadge` e slide único de `Referências`.

---

## 4. Geometria Espacial

### Portal Web
- **Contêiner desktop:** até `1280px` centrado, grade espacial estrita de `4px / 8px`, cantos de `6px` (`--radius-sm`), `8px` (`--radius-md`) e `12px` (`--radius-lg`).
- **Identidade institucional e autoria do template:** o header (`.topbar`) exibe exclusivamente a logo oficial do template (`favicon.png`, sem badge `IFS • LAGARTO` repetido); a marca institucional (`src/logo_ifs.png` e opcional `src/logo_horizontal.png` ou `assets/logo-instituicao-horizontal.png` para o IFS) fica concentrada no Hero, Ficha Técnica, `og-cover.png` (`1200×630` na paleta editorial) e JSON-LD (`Organization.logo`). O favicon e o rodapé `.template-credit` (`data-nosnippet`) preservam a logo do template (`assets/logo-template.svg`).
- **Banca Examinadora (`.banca-grid`):** grade separada de `.card-header` (`repeat(auto-fit, minmax(min(100%, 280px), 1fr))`), garantindo distribuição simétrica em 100% da largura interna sem coluna vazia; 4 membros usam `2×2` em larguras intermediárias.
- **Referências Utilizadas (`#referencias`):** posicionada após `#banca` e antes de `#citacao`/`#ficha`, exibindo **somente obras citadas** (`.bbl` / fallback `.tex`) dentro de `.refs-scroll-shell` com altura máxima (`min(64dvh, 560px)`), scrollbar estilizada e sombras de rolagem. Cards compactos exibem até 3 autores (`et al. (N autores)`) e abrem o modal nativo `<dialog id="refDetailDialog">` com 100% dos metadados do `.bib` (todos os autores, ficha `<dl>`, nota, resumo, palavras-chave e BibTeX copiável), busca `<search>` e chips de filtro (garantidos via `:where([hidden]:not([hidden="until-found"])) { display: none !important; }`).
- **Leitor `#leitor` adaptativo:**
  - Modo **Monografia (A4):** `height: 88dvh` (`min-height: 680px`).
  - Modo **Slides (16:9):** `aspect-ratio: 16 / 10` (`max-height: 82dvh`, `min-height: 420px`) com `#view=Fit` para exibir cada slide inteiro sem corte vertical.
- **Banner dinâmico de defesa (`.defense-banner`, `v3.1.0`):** `<section>` semântica exibida abaixo do Hero **somente** quando `\defesastatus` indica `Agendada` (enquanto `#shareDialog` segue ativo em `Agendada` e `Aprovado`), com cabeçalho/ações compactados em `.defense-banner-top`, detalhes em `<dl class="defense-details-grid">`, camada tonal editorial (`--bg-base`), canto `--radius-md` e filete lateral de `3px` (`--ifs-green`), kicker em `--primary` sem transparência reduzida e valores numéricos em `tabular-nums`.
- **Otimização de renderização e memória (`v3.1.0`):** modais `<dialog>` usam `contain: layout style paint` com scrim translúcido leve (sem `backdrop-filter`), previews de `#shareDialog` usam `loading="lazy" fetchpriority="low"`, seções abaixo da dobra (`#banca`, `#referencias`, `#citacao`, `#ficha`, `.site-footer`, `.ref-card`) aplicam `content-visibility: auto` com `contain-intrinsic-size`, e `#tcc-portal-data` carrega apenas os campos dinâmicos necessários ao script.
- **Busca acessível no conteúdo oculto:** abas `Resumo (PT-BR)` e `Abstract (EN)` usam `hidden="until-found"` e evento `beforematch` para preservar o `Ctrl+F` nativo.

### Slides Beamer 16:9 (`16,0 × 9,0 cm`)
- **Margens laterais unificadas:** `text margin left=1.0cm`, `text margin right=1.0cm` → **`14,0 cm` de área útil** (87,5% da largura), alinhando título, corpo, cartões e rodapé no mesmo eixo vertical.
- **Cabeçalho (`frametitle`):** `\vspace*{0.30cm}` no topo, `\vspace*{0.15cm}` antes/depois do bloco de título e `3pt` entre título e subtítulo → libera **~0,75 cm** extras de altura útil.
- **Rodapé (`footline`):** ancorado a **`\vspace*{0.20cm}`** da borda inferior, com 3 caixas **matematicamente simétricas** (`0.35 / 0.30 / 0.35` de `\paperwidth`) para centralizar o texto do meio exatamente em **50%** da largura.
- **Largura adaptativa dos cartões:** `\caveatnote`, `\keytakeaway`, `\metriccard`, `\stepitem` e `\calloutitem` sempre calculam `text width` a partir de `\linewidth` (nunca apenas `\textwidth`), adaptando-se automaticamente tanto à largura cheia quanto ao interior de colunas.
- **Painel de Notas do Orador (`note page`, `v3.2`):** barra escura `0.74cm` (`\ifsnotaheaderheight`), filete verde `0.06cm` (`\ifsnotaaccentheight`), margens laterais `0.65cm` (`\ifsnotamarginx`), folga filete → título `0.24cm` (`\ifsnotacontenttop`), título → linha cinza `4pt` (`\ifsnotatitletobar`, `\hrule height 0.6pt`) e linha → metadados `6pt` (`\ifsnotabartonote`). Todos os espaçamentos e fontes (`\ifsnota*`) podem ser sobrescritos no preâmbulo de `apresentacao.tex`.

---

## 5. Componentes Flexíveis e Limites Máximos Anti-Poluição

### Componentes do Portal Web (Stitch)
- **Badge:** selo institucional, fase do TCC (`--phase-*`), status de defesa (`.badge-scheduled` em `--bg-subtle`/`--primary`/`--ifs-green`, `.badge-approved` em `--primary-soft`/`--ifs-green` e `.badge-grade` em `--primary` com `--font-mono` `tabular-nums`, ou variante `.badge-grade.is-pending` exibindo `Nota: — / 10` antes do lançamento da nota, espelhada na Ficha Técnica `#ficha`), tipos de referência e contadores (`tabular-nums`).
- **Button:** ações claras com verbos concretos (`Ler Monografia`, `Baixar PDF`, `Copiar ABNT`, `Copiar BibTeX`, `Compartilhar Convite`).
- **Card:** banca examinadora (`.banca-grid`), referências citadas (`#referencias`), citação (ABNT/BibTeX) e artefatos públicos clicáveis — incluindo selo dedicado **INPI** (`.artifact-type.is-inpi`, aceitando `[inpi]` ou `[registro]` em `\linkartefato`) com emblema vetorial geométrico e tokens `--phase-*` (azul institucional com contraste WCAG AA/AAA).
- **Tabs, Modal & Disclosure:** `Resumo | Abstract`, `Monografia | Slides`, `ABNT | BibTeX`, modal nativo `#shareDialog` com rótulos curtos em linha única (`Cartão`: `Post 4:5 | Horizontal | Story 9:16`; `Texto`: `WhatsApp | Stories | LinkedIn` com `hidden="until-found"` e navegação por teclado; rodapé: `Copiar link · Baixar .md · Enviar · Copiar texto`; cartões PNG com colofão discreto exibindo a mini-logo do template e GitHub) e `<details>` para resumo das referências.

### Componentes Nativos do Beamer (`slides/tema-ifs.sty`)
| Macro | Função | Adaptação por volume de informação |
| :--- | :--- | :--- |
| `\keytakeaway[rótulo]{texto}` | Destaque de protagonismo (*Pergunta Norteadora*, *Hipótese*, *Resposta Central*) | Barra lateral `IFSVerde`; máximo de **2 linhas**. |
| `\caveatnote{texto}` | Ressalva metodológica, reprodutibilidade ou nota de interpretação | Discreta em `IFSSuperficieBaixa`; máximo de **2 linhas**. |
| `\metriccard[tam]{valor}{legenda}` | Cartão de indicador numérico de resultados | Padrão `[\LARGE]`; use `[\Large]` para valores extensos (ex.: `1,42×`, `p < 0,01`). |
| `\stepitem[cor]{num}{título}{desc}` | Etapa numerada de metodologia ou cronograma (TCC 1) | Padrão `[IFSPrimaria]`; máximo de **4 etapas por coluna**. |
| `\calloutitem{título}{desc}` | Leitura guiada ao lado de gráficos, diagramas ou prints | Ideal na coluna `0.38\textwidth` ao lado de mídia `0.58\textwidth` (**2–3 itens**). |
| `\ifsbadge[variante]{texto}` | Chip inline para matrizes comparativas (`verde`, `neutro`, `aviso`, `alerta`) | Sempre combina texto + cor acessível em `tabularx` ou slides principais. |
| `\ifsbadgebar[rótulo]{badges}` | Faixa centralizada e espaçada de selos `\ifsbadge` | Ideal abaixo de gráficos ou para delimitar fronteiras de escopo. |
| `\ifsvideobotoes[rótulo]{run_target}{web_url}` | Botão local (`run:<arquivo>`) + botão online opcional (`https://`) | Reprodução multi-leitor mantendo `\includegraphics` e `\slidefonte` explícitos. |
| `\ifsconfigbibcompacta` / `\ifsprintbibcolunas` | Compactação e impressão ABNT em 2 colunas equilibradas | Permite encerrar Referências Bibliográficas em **1 única página**. |
| `\ifsnota[Tempo \| Origem]{kw}{tela}{comp}{nao_esq}{trans}` | Cartão estruturado de fala em 5 camadas | Invisível sem notas; cartão editorial parametrizável (`\ifsnota*`) em `apresentacao-notas.pdf` e parseado em `roteiro-fala.md`. |
| `\ifsencerramentonota{...}` | Injeta `\ifsnota` dentro de `\ifsslideencerramento` | Evita página extra fantasma no modo `secondscreen` (32:9). |
| `\slidefonte{texto}` | Rastreabilidade obrigatória de imagens, gráficos e tabelas | Exigido pelo `slides-check --strict` em todo frame com `\includegraphics`. |
| `\ifsnavbutton` / `\ifsreturnbutton` | Navegação bidirecional entre slide principal e `Backup Bn` | Usa `IFSVerdeProfundo` sobre `IFSVerdeSuave`. |

### Tetos Máximos por Slide Principal (Anti-Poluição)
- **1** ideia central por slide.
- **Máx. 3** colunas ou cartões `\metriccard` lado a lado.
- **Máx. 35–40 palavras** por bloco/coluna e **~100 palavras** totais no slide.
- **Máx. 4–5 linhas de dados** em tabelas principais (tabelas completas vão para `\backupbegin` com `\ifsnavbutton`).
- **Máx. 4** itens `\stepitem` ou tópicos por lista/coluna.
- **Zero** `Overfull`/`Underfull` em `.\make.bat slides-check --strict`.
- Catálogo completo de 9 arquétipos copiáveis em [`.agents/skills/slide_deck_workflow/references/catalogo-layouts-slides.md`](./.agents/skills/slide_deck_workflow/references/catalogo-layouts-slides.md).
