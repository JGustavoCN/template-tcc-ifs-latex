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
- **Inicializar projeto (TCC 1 ou TCC 2 + README):** `make init` (ou `.\make.bat init`).
- **Ecossistema da banca (OpenAlex/Lattes/sync/crossref):** `make banca ARGS="init|fetch|import-lattes|sync|crossref"` (ou `.\make.bat banca ...`).
- **Compilar slides Beamer 16:9:** `make slides` (ou `.\make.bat slides`).
- **Gerar Portal Web (GitHub Pages):** `make portal` (ou `.\make.bat portal`).
- **Importar referência via DOI:** `make add-ref DOI=<DOI>` (ou `.\make.bat add-ref <DOI>`).
- **Atualizar template com segurança:** `make update` (ou `.\make.bat update --auto` / `--prune-backups`).
- **Pipeline completo (figures -> build -> clean):** `make all` (ou `.\make.bat all`).
- **Limpar arquivos auxiliares:** `make clean` (ou `.\make.bat clean`).
- **Limpeza completa (inclusive PDF):** `make cleanall` (ou `.\make.bat cleanall`).

## Boundaries

- ✅ **Always:** Utilize o `make check` (ou `node scripts/check.js --json`) para verificar o estado da compilação, problemas de layout (`Underfull \vbox`) e referências sem ler logs gigantescos.
- 🚫 **Never:** Não peça para o usuário rodar comandos manuais avulsos como `pdflatex main.tex` diretamente.
