---
name: Atualizador Seguro do Template (Template Updater)
description: Fluxo seguro para verificar novas versões do template oficial, fazer bootstrap em projetos antigos, simular (--dry-run), atualizar infraestrutura (--sync-infra) sem tocar no texto autoral e validar via doctor/check/preview.
---

# Atualizador Seguro do Template TCC IFS (`template_updater`)

## Objective

Permitir que o agente de IA verifique se existe uma nova versão do repositório oficial **[template-tcc-ifs-latex](https://github.com/JGustavoCN/template-tcc-ifs-latex)** e atualize com segurança projetos novos ou antigos (inclusive com histórico Git independente, pastas próprias como `docs/guias/`, `docs/pdfs/`, `resources/`, `cache/` e capítulos personalizados) **sem jamais sobrescrever ou apagar conteúdo autoral do aluno**.

Referência visual completa com fluxograma Mermaid: [`docs/GUIA_ATUALIZACAO_TEMPLATE.md`](../../../docs/GUIA_ATUALIZACAO_TEMPLATE.md).

---

## Workflow Obrigatório (Siga na Ordem Exata)

### Passo 0 — Verificação de Bootstrap (Projetos Antigos < v2.5.0)
Antes de qualquer coisa, verifique se `scripts/update_template.js` local já suporta `--sync-infra`:
1. Execute `node scripts/update_template.js --help` (ou inspecione se o arquivo contém `--sync-infra`).
2. **Se NÃO suportar `--sync-infra` (versão antiga do template ou repositório sem a skill `template_updater`):**
   - Verifique `git status --porcelain`. Se houver alterações locais não commitadas, **PARE** e peça ao usuário para salvar um commit primeiro.
   - Baixe **exclusivamente** o novo `scripts/update_template.js` (sem tocar em nenhum outro arquivo):
     - **Cenário A — GitHub oficial (após `git push` na `main`):** `git fetch upstream main` (configurando `upstream` se necessário) e `git checkout upstream/main -- scripts/update_template.js`, ou via `irm https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/update.ps1 | iex` (opção `[3]` para instalar apenas o kit da IA).
     - **Cenário B — Clone local offline (antes do `git push` no GitHub):** dentro da pasta raiz do TCC alvo, execute `& "C:\caminho\para\template-tcc-ifs-latex\update.ps1" -SourceDir "C:\caminho\para\template-tcc-ifs-latex" -PrepareAI` (ou `-Auto -SkipConfig` / sem flags para `--wizard`). Nos passos seguintes com `node scripts/update_template.js`, passe `--source-dir="C:\caminho\para\template-tcc-ifs-latex"`.
   - Informe ao usuário que o atualizador foi atualizado para a v3.0 e prossiga para o Passo 1.

### Passo 1 — Diagnóstico de Ambiente e Simulação (`doctor` + `--dry-run`)
1. Verifique o working tree (`git status --porcelain`). Se estiver sujo, avise o usuário que é obrigatório fazer commit antes de aplicar qualquer mudança.
2. Se `scripts/doctor.js` já existir, execute `node scripts/doctor.js --json` para diagnosticar dependências.
3. Execute a simulação read-only:
   ```bash
   node scripts/update_template.js --dry-run --json
   ```
4. Apresente ao usuário um resumo claro dividido nas **3 Zonas**:
   - **Versão local $\to$ Versão oficial** e tipo de histórico Git (compartilhado ou independente).
   - **🟢 Zona 1 (Infraestrutura):** quantos e quais arquivos serão atualizados/criados (incluindo `scripts/*` como `banca.js`, `init_project.js`, `check_refs.js`, `check_slides.js` e `build_share_card.js`, `update.ps1`, `update.sh`, `.devcontainer/*`, `.vscode/{extensions,tasks}.json`, `assets/logo-template.svg`, `assets/README.md`, `web/{template.html,favicon.png,og-cover-default.png}`, `docs/normas/in-06-2024-e-projeto-ifs.md`, `docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md` + PDF oficial `brasil2026cne1-diretrizes-ia-educacao.pdf`, `docs/banca/banca.example.json`, `README.tcc-example.md`, `.agents/rules/{autonomia,mcp_gdocs}.md`, 19 skills — como `setup_tcc`, `projeto_tcc`, `entrega_tcc`, `banca_intelligence`, `slide_deck_workflow` e protocolos em `.agents/skills/*/references/*.md` —, `slides/README.md`, `slides/tema-ifs.sty` e `src/config.tex`) + novas entradas no `.gitignore` (`slides/build/`, `slides/_notas_entry.tex`, `docs/banca/privado/`, `docs/banca/lattes/`, `docs/normas/*.pdf`, `!docs/normas/brasil2026cne1-diretrizes-ia-educacao.pdf`). Em `createIfMissing` entram também `.vscode/settings.json`, `slides/resources/README.md` e os 10 guias em `docs/guias/*.md` (criados apenas se ainda não existirem, jamais sobrescrevendo guias próprios).
   - **🟡 Zona 2 (Assistida):** pendências opcionais detectadas em `src/main.tex` (incluindo adoção opcional de `src/pre-textuais/declaracao-ia.tex`), `src/metadados.tex`, `slides/apresentacao.tex`, `.vscode/settings.json`, `AGENTS.md` / `GEMINI.md` e alerta opcional para `logo.svg` legado na raiz (nunca aplicadas automaticamente). Confirme que arquivos `.tex` de exemplo (`src/pre-textuais/siglas.tex`, `src/pre-textuais/declaracao-ia.tex`, `src/projeto/cronograma.tex`) **nunca** são inseridos em projetos existentes pelo `--sync-infra`.
   - **🔴 Zona 3 (Sagrada):** confirme explicitamente quais pastas/arquivos autorais foram detectados e permanecerão 100% intocados (`src/capitulos/`, `src/projeto/`, `src/pre-textuais/`, `src/pre-textuais.tex`, `src/siglas.tex`, `src/figuras/`, `src/referencias.bib`, `slides/resources/`, `docs/banca/README.md`, `docs/banca/*.md`, `docs/banca/banca.json`, `docs/banca/privado/`, `docs/banca/lattes/`, `docs/guias/`, `docs/pdfs/`, `resources/`, `cache/`, `example/`).
5. **Pergunte ao usuário antes de aplicar (atenção especial para `src/config.tex` na `v3.0.0`):**
   - Na `v3.0.0`, `src/config.tex` introduz `\modotcc{projeto|final}`, flexão de gênero, `\imprimirlistascondicionais`, opção comentada de cabeçalho minimalista (`\aliaspagestyle{abntheadings}{simple}`, mantendo o cabeçalho clássico `abntheadings` por padrão), `\@fptop=0pt`, numeração contínua de `Código` e `LISTA DE FIGURAS`.
   - Deseja aplicar a atualização completa (`--sync-infra`) ou preservar `src/config.tex` (`--sync-infra --skip-config`, **fortemente recomendado se o PDF já foi entregue à banca ou às vésperas da defesa**)?

### Passo 2 — Execução Segura com Branch Isolada, Tag de Backup e Comparativo Real
Somente após aprovação explícita do usuário:
1. Confirme que o working tree está limpo (ou apenas com arquivos legítimos de bootstrap: `scripts/update_template.js`, `.agents/skills/template_updater/SKILL.md`, `docs/GUIA_ATUALIZACAO_TEMPLATE.md`).
2. Recomende aplicar em **branch isolada (`--branch`)** já com verificação pós-update (`--verify`) — ou `--auto --json` se o usuário autorizou o fluxo completo direto (incluindo self-update e backup automático):
   ```bash
   node scripts/update_template.js --sync-infra --branch --verify --json
   # ou, se o usuário pediu para manter config.tex intacto:
   node scripts/update_template.js --sync-infra --branch --skip-config --verify --json
   # ou modo direto 1 comando (após aprovação explícita do usuário):
   node scripts/update_template.js --auto --json
   ```
   *(Observação: quando `src/config.tex` está na lista de atualização, `--verify` e `--auto` garantem automaticamente a existência de `.aux`/`.log` pré-update — compilando o estado antigo antes se necessário — e já retornam o bloco `verification.configImpactComparison` comparando paginação e flutuadores Antes vs. Depois.)*

### Passo 3 — Migração Assistida `v2.5.0 → v3.0.0` (Zona 2 — Opcional e Progressiva)
- Nunca edite `src/main.tex`, `src/metadados.tex`, `slides/apresentacao.tex`, `AGENTS.md`, `GEMINI.md` ou `README.md` sem aprovação explícita.
- **Retrocompatibilidade garantida sem mexer em nada na Zona 2:** projetos com `src/pre-textuais.tex` único e `\begin{siglas}` dentro de `src/main.tex` continuam compilando, passando por `check.js` (que detecta automaticamente `\begin{siglas}` em `src/main.tex`) e gerando o Portal Web (`build_portal.js`) sem obrigação de refatoração.
- Se o usuário quiser ativar novos recursos da `v3.0.0` (sempre mostrando o Antes vs. Depois via `.agents/skills/change_review/SKILL.md` antes de editar):
  - **`src/metadados.tex`:** adicionar `\modotcc{final}` (ou `projeto`), `\orientadorfeminino{nao}`, links públicos da banca (`\bancaumlattes`, `\bancaumorcid`, `\bancaumarea`), e `\linkartefato[codigo]{Repositório}{https://...}` (alimenta automaticamente o Portal Web 2.0).
  - **`src/main.tex`:** opcionalmente modularizar `src/pre-textuais/` (`dedicatoria.tex`, `agradecimentos.tex`, `epigrafe.tex`, `resumo.tex`, `siglas.tex`), adotar a **Declaração de Uso de IA** (`src/pre-textuais/declaracao-ia.tex` + `@legislation{brasil2026cne1}` em `src/referencias.bib` + `\input{pre-textuais/declaracao-ia}` em `src/main.tex`), trocar `title={Referências}` por `title={REFERÊNCIAS}`, e adotar `\imprimirlistascondicionais`, `\imprimirfolhadeaprovacao` e `\inserirfichacatalografica`.
  - **`slides/apresentacao.tex`:** opcionalmente trocar metadados manuais por `\carregarmetadadostcc{../src/metadados.tex}`. Se mantiver metadados manuais, o `tema-ifs.sty` v3.0 usa `\insertshorttitle` automaticamente no rodapé central (ou pode definir `\setifsfootline{IFS · Campus Lagarto · BSI}`).
  - **Banca (`make banca`):** opcionalmente executar `.\make.bat banca init` para criar `docs/banca/banca.json` preservando integralmente dossiês `.md` e `docs/banca/README.md` já existentes.
  - **Higiene e auditoria estrita:** `.\make.bat check --strict`, `.\make.bat check-refs --strict`, `.\make.bat slides-all --strict` (ou `slides-check --all --strict` + `slides-roteiro`), `.\make.bat portal` e `.\make.bat update --prune-backups`.

### Passo 4 — Checklist Obrigatório de Certeza Pós-Atualização e Relatório Final
Antes de declarar sucesso, confirme todos estes itens no JSON retornado ou via comandos locais:
1. **Geração real dos artefatos de compilação:** verifique que `src/build/main.pdf`, `src/build/main.aux` e `src/build/main.log` foram gerados após a atualização (`buildDiagnostics.hasBuildFiles: true`, `buildConverged: true`, `layoutAudit.hasAux: true`). Se o PDF ainda estiver desatualizado ou sem `.aux`, execute `.\make.bat build` (ou `make build`) e `.\make.bat check --json` novamente.
2. **Prova de integridade da Zona 3 e Zona 2:** verifique `sacredIntact: true` e confirme via `git diff --name-status backup/pre-update-*` que nenhum arquivo em `src/capitulos/`, `src/projeto/`, `src/pre-textuais/`, `src/pre-textuais.tex`, `src/siglas.tex`, `src/figuras/`, `src/referencias.bib`, `src/main.tex`, `src/metadados.tex`, `docs/banca/` (exceto eventual `banca.example.json` novo), `docs/guias/`, `docs/pdfs/`, `resources/` ou `cache/` foi alterado.
3. **Auditoria v3.0.0 (siglas, NBR 10520:2023 e sincronia):** confira `acronymsAudit` (qual fonte foi detectada, ex.: `src/main.tex` ou `src/pre-textuais/siglas.tex`, `outOfOrder`, `missingFromList`, `unusedInText`), `bibAbnt2023Issues` e `syncIssues`. Rode `.\make.bat check --strict --no-build` quando o autor quiser validar rigorosamente esses critérios.
4. **Resíduos e órfãos:** verifique se há `saveErrorFiles` (`*-SAVE-ERROR`) — limpe com `.\make.bat clean` — e alerte (sem apagar sozinho) se existirem scripts/PDFs/arquivos legados órfãos (ex.: `scripts/verify_abnt.js`, `scripts/main.pdf`, ou `logo.svg` na raiz substituído por `assets/logo-template.svg`).
5. **Comparativo de `src/config.tex` (`configImpactComparison`):** compare páginas (`before.pages` vs. `after.pages`), deslocamento dos flutuadores (`floatsShifted`), `Underfull \vbox`, `Overfull \hbox`, `floatDrifts` e `hyphenatedPageBreaks`. Se houver alerta visual, rode `.\make.bat preview --issues`.
6. **Entregue o Relatório Final de Validação** contendo:
   - **Branches e Backup (sem apagar nenhuma branch sem pedido explícito):** estado da branch original, nome da branch isolada criada, tag `backup/pre-update-*` e **qual branch o usuário deve manter ativa para continuar escrevendo o TCC** após aprovar/integrar;
   - **Prova da Zona 3** (`git status`/`git diff`, incluindo `docs/banca/`);
   - **Saúde e Comparativo (`doctor` + `check` + `configImpactComparison` + `acronymsAudit`/`bibAbnt2023Issues`/`syncIssues`)** confirmando `.aux`/`.log` gerados e zero regressões;
   - **Decisão recomendada:** commitar e integrar na branch de trabalho, reaplicar com `--skip-config` ou desfazer 100% com `node scripts/update_template.js --rollback`.
   - **Bloco contextual ("O que revisar agora no seu TCC"):** quando o JSON retornar `contextualNextSteps` não vazio, apresente de forma objetiva apenas as pendências reais detectadas (campos vazios/placeholders em `src/metadados.tex`, divergência de ano entre `metadados.tex` e `slides/apresentacao.tex`, fluxo de `make banca` se `banca.json` estiver ausente/vazio, ou limpeza opcional de `src/pre-textuais.tex` legado).

---

## Nota Operacional — Sandbox Windows (Antigravity)

No Windows, dentro do sandbox padrão do Antigravity:
- `git tag` pode falhar com `Permission denied` ao gravar `.git/refs/tags/backup/pre-update-*.lock`;
- Binários do MiKTeX (`pdflatex`, `latexmk`, `biber`, `kpsewhich`, `pdftotext`, `pdftoppm`, `pdfcrop`) podem encerrar com `exitCode: 3221226505` (fazendo `doctor.js` relatar pacotes ausentes se executado dentro do sandbox);
- `check_refs.js` (sem `--offline`) exige acesso à rede para consultar CrossRef/OpenAlex/DataCite/arXiv/Oasisbr/BDTD.

Quando algum desses bloqueios ocorrer, execute apenas o comando afetado (`--sync-infra --branch --verify`, `doctor.js`, `make build`/`slides`/`portal` ou `check_refs.js`) fora do sandbox com autorização do usuário.

---

## Boundaries

- ✅ **Always:** Execute `--dry-run --json` e aguarde aprovação antes de rodar `--sync-infra`.
- ✅ **Always:** Exija working tree limpo para que a tag `backup/pre-update-*` capture 100% do estado prévio do TCC.
- 🚫 **Never:** Nunca rode `git merge upstream/main --allow-unrelated-histories` nem `git reset --hard` fora do `--rollback` autorizado.
- **Nunca** sobrescreva ou delete arquivos da Zona 3 (`src/capitulos/`, `src/projeto/`, `src/pre-textuais/`, `src/pre-textuais.tex`, `src/siglas.tex`, `src/figuras/`, `src/referencias.bib`, `docs/banca/README.md`, `docs/banca/*.md`, `docs/banca/banca.json`, `docs/banca/privado/`, `docs/banca/lattes/`, `docs/pdfs/`, `docs/guias/`, `resources/`, `cache/`).
- **Limpeza de backups antigos:** após estabilizar a atualização, o usuário pode remover tags `backup/pre-update-*` antigas com `make update ARGS="--prune-backups"` (ou `--prune-all` para remover todas).
