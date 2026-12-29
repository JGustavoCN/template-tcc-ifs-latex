# 🎤 Slides da Banca (Beamer 16:9 — IFS)

> **Template Oficial de Apresentação de Defesa de TCC em LaTeX**
> Instituto Federal de Educação, Ciência e Tecnologia de Sergipe (IFS) — *Campus* Lagarto
> Bacharelado em Sistemas de Informação

Este diretório (`slides/`) concentra a apresentação Beamer da defesa. Ela funciona **100% localmente** (via `Makefile`/`make.bat`) e é compatível com `pdflatex` e Overleaf. O TCC continua sendo a **única fonte de verdade**: título, autor, orientação, banca, data e artefatos vêm de [`src/metadados.tex`](../src/metadados.tex), as citações de [`src/referencias.bib`](../src/referencias.bib) e as figuras de `src/figuras/`.

---

## 📁 Estrutura

```text
slides/
├── apresentacao.tex   ← [Área do Aluno] Roteiro completo do deck (arquivo único, 15–20 min)
├── tema-ifs.sty       ← [Core / Área Restrita] Tema institucional e componentes (preservado pelo make update)
├── README.md          ← Este guia
└── build/             ← [Gerado] apresentacao.pdf, logs, previews/ e roteiro-fala.md
```

> **💡 Dica:** não edite `tema-ifs.sty` nem coloque dados pessoais nos slides. Mude título, autor e banca em `src/metadados.tex`; o deck os lê via `\carregarmetadadostcc`.

---

## 🛠️ Comandos

Execute sempre da **raiz do repositório** (nunca rode `pdflatex` manualmente):

| Comando (Windows) | Comando (Linux/Mac) | Finalidade |
| :--- | :--- | :--- |
| `.\make.bat slides` | `make slides` | Compila `slides/apresentacao.tex` em `slides/build/apresentacao.pdf`. |
| `.\make.bat slides-check --strict` | `make slides-check ARGS="--strict"` | Audita log (`Overfull`/`Underfull`), ativos, hyperlinks, `\slidefonte`, `\note` (15–20 min) e metadados. *(Node.js)* |
| `.\make.bat slides-roteiro` | `make slides-roteiro` | Gera `slides/build/roteiro-fala.md` a partir das macros `\note{...}`. *(Node.js)* |
| `.\make.bat slides-all` | `make slides-all` | Pipeline: `slides` → `slides-check` → `slides-roteiro` → `slides-clean`. |
| `.\make.bat slides-clean` / `slides-cleanall` | `make slides-clean` / `slides-cleanall` | Remove auxiliares e `previews/` (ou tudo, inclusive PDF e roteiro). |

---

## 🧩 Macros e componentes principais

| Macro | Uso |
| :--- | :--- |
| `\carregarmetadadostcc{../src/metadados.tex}` | Importa os metadados do TCC (com flexão *Orientador/Orientadora*). |
| `\semodoprojeto{A}{B}` / `\semodofinal{X}` | Conteúdo condicional a `\modotcc{projeto}` ou `\modotcc{final}`. |
| `\slidefonte{...}` | Fonte obrigatória de figuras, tabelas e dados. |
| `\note{...}` | Fala cronometrada do slide (base do roteiro e da auditoria de tempo). |
| `\keytakeaway`, `\metriccard`, `\stepitem`, `\calloutitem`, `\caveatnote`, `\ifsbadge` | Componentes visuais do tema. |
| `\ifsnavbutton`, `\ifsreturnbutton`, `\backupbegin`/`\backupend`, `\refsbegin` | Navegação, slides de backup e referências. |
| `\linkartefato` | Links públicos (repositório, demo, vídeo) definidos em `metadados.tex`. |

---

## ✅ Boas práticas

1. Mantenha **um único arquivo** (`apresentacao.tex`); se crescer, extraia apenas backups para `slides/backups.tex` e use `\input`.
2. Todo ativo (figura, tabela, dado) precisa de `\slidefonte`; todo slide, de `\note` (meta: 15–20 min).
3. Antes da defesa: `slides-check --strict` sem avisos e ensaio com `roteiro-fala.md`.
4. Notas táticas da banca ficam **somente** em `docs/banca/privado/` (fora do Git).
5. O PDF dos slides é publicado no Portal Web (`make portal`) ao lado da Monografia.

Guia complementar: [`docs/guias/guia-preparacao-defesa-e-slides.md`](../docs/guias/guia-preparacao-defesa-e-slides.md).
