# Diretrizes e Instruções do Projeto (Gemini & Antigravity)

Este repositório segue a especificação padronizada de regras do **Antigravity** (`v3.2.0`).

As diretrizes operacionais completas, comandos, arquitetura de Fonte Única (`src/metadados.tex`), guias Lakatos/Severino + IN nº 06/2024 e catálogo das **19 skills** estão definidos em:
👉 **[AGENTS.md](./AGENTS.md)**

---

## ⚡ Regras Rápidas e Princípios Fundamentais

1. **Idioma Obrigatório:** Sempre se comunique exclusivamente em Português do Brasil (pt-BR).
2. **Fonte Única de Verdade (`src/metadados.tex`):** título, autor, orientação (com flexão de gênero), banca examinadora, fase (`\modotcc{projeto|final}`) e links públicos (`\linkartefato`) alimentam simultaneamente LaTeX, Slides Beamer (`\carregarmetadadostcc`) e Portal Web 2.0 (`make portal`).
3. **ABNT NBR 10520:2023 e `src/referencias.bib`:**
   - Citações no texto usam **inicial maiúscula**: `(Silva, 2026)`, `(Brasil, 2024)` (siglas seguem em caixa alta: `(IFS, 2024)`, `(IBGE, 2022)`).
   - No `.bib`, **não** grave `BRASIL` todo em maiúsculas; o `biblatex-abnt` converte automaticamente na lista final de Referências (NBR 6023).
4. **Uso Obrigatório do Makefile / make.bat:** `init`, `banca`, `figures`, `build`, `check --strict`, `check-refs`, `doctor`, `preview`, `slides`, `slides-notas`, `slides-check --all --strict`, `slides-roteiro`, `slides-all`, `slides-clean`, `slides-cleanall`, `portal`, `diff`, `add-ref`, `update`, `all`, `clean`, `cleanall`.
5. **Privacidade da Banca & Autoria Intelectual:** nunca altere semântica autoral sem aprovação (`.agents/rules/autonomia.md`), mantenha notas táticas em `docs/banca/privado/` (ignorado no Git) e nunca tente burlar CAPTCHAs do Lattes.
6. **Integração Opcional com Google Docs / Drive (`mcp-gdocs-latex`):** siga `.agents/rules/mcp_gdocs.md` (v2.2.0 — 22 ferramentas ortogonais) quando o servidor MCP estiver conectado.
