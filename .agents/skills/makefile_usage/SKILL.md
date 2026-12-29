---
name: Uso Obrigatório do Makefile
description: Força o uso exclusivo do Makefile para compilações locais (LaTeX) em vez de comandos manuais no terminal.
---

# Uso Obrigatório do Makefile

## Objective

Garantir que a compilação do TCC seja feita de forma determinística e automatizada, resolvendo todas as referências (BibTeX) através do Makefile.

## Commands

- **Compilar o TCC em LaTeX (enxuto):** `make build` (ou `.\make.bat build` no Windows).
- **Compilar diagramas Mermaid em PDF:** `make figures` (ou `.\make.bat figures`).
- **Diagnóstico inteligente & Auditoria ABNT (siglas, NBR 10520:2023, sincronia):** `make check` (ou `.\make.bat check --strict`).
- **Auditoria online de referências, DOIs e retratações (CrossRef/OpenAlex/DataCite/arXiv + S2 opcional):** `make check-refs` / `make check-refs ARGS="--strict --md"` (ou `.\make.bat check-refs --strict --md`).
- **Diagnóstico de dependências do ambiente:** `make doctor` (ou `.\make.bat doctor`).
- **Prévia visual de páginas em PNG (monografia ou `--slides`):** `make preview PAGES=14` / `make preview ARGS="--issues"` (ou `.\make.bat preview 14` / `--slides`).
- **Comparativo word-diff por seção e relatório HTML/MD:** `make diff` (ou `.\make.bat diff --html`).
- **Inicializar projeto (TCC 1 ou TCC 2 + README):** `make init` (ou `.\make.bat init`).
- **Ecossistema da banca (OpenAlex/Lattes/sync/crossref):** `make banca ARGS="init|fetch|import-lattes|sync|crossref"` (ou `.\make.bat banca ...`).
- **Compilar slides Beamer 16:9:** `make slides` (ou `.\make.bat slides`).
- **Auditar slides Beamer (log, ativos, links, `\slidefonte` e `\note`):** `make slides-check` / `make slides-check ARGS="--strict"` (ou `.\make.bat slides-check --strict`).
- **Gerar roteiro de fala dos slides (`slides/build/roteiro-fala.md`):** `make slides-roteiro` (ou `.\make.bat slides-roteiro`).
- **Pipeline completo dos slides (`slides` → `slides-check` → `slides-roteiro` → `slides-clean`):** `make slides-all` (ou `.\make.bat slides-all`).
- **Limpar auxiliares/previews dos slides (preserva PDF e roteiro):** `make slides-clean` (ou `.\make.bat slides-clean`).
- **Limpeza total dos slides (PDF, previews e roteiro):** `make slides-cleanall` (ou `.\make.bat slides-cleanall`).
- **Gerar Portal Web (GitHub Pages):** `make portal` (ou `.\make.bat portal`).
- **Importar referência via DOI:** `make add-ref DOI=<DOI>` (ou `.\make.bat add-ref <DOI>`).
- **Atualizar template com segurança:** `make update` (ou `.\make.bat update --auto` / `--prune-backups`).
- **Pipeline completo da monografia (`figures` → `build` → `clean`):** `make all` (ou `.\make.bat all`).
- **Limpar arquivos auxiliares e previews da monografia:** `make clean` (ou `.\make.bat clean`).
- **Limpeza completa da monografia (PDF e previews):** `make cleanall` (ou `.\make.bat cleanall`).
- **Ajuda de comandos disponíveis:** `make help` (ou `.\make.bat help`).

## Boundaries

- ✅ **Always:** Utilize o `make check` (ou `node scripts/check.js --json`) para verificar o estado da compilação, problemas de layout (`Underfull \vbox`) e referências sem ler logs gigantescos.
- 🚫 **Never:** Não peça para o usuário rodar comandos manuais avulsos como `pdflatex main.tex` diretamente.
