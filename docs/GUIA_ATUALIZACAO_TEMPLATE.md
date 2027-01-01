# 🔄 Guia Seguro de Atualização do Template TCC IFS (Humanos & IAs)

Este guia documenta o protocolo oficial para atualizar qualquer projeto criado a partir de uma versão anterior do **[template-tcc-ifs-latex](https://github.com/JGustavoCN/template-tcc-ifs-latex)** — inclusive repositórios criados via botão **"Use this template"** no GitHub (com histórico Git independente) e projetos que possuem capítulos extras, `resources/`, `docs/guias/`, `docs/pdfs/` ou `cache/` — **sem risco de perder uma única linha escrita do seu TCC**.

---

## 🛡️ O Modelo de 3 Zonas (`template-manifest.json`)

Toda atualização obedece estritamente às 3 zonas declaradas em [`template-manifest.json`](../template-manifest.json):

| Zona | O que contém | Comportamento do `--sync-infra` |
| :--- | :--- | :--- |
| **🟢 Zona 1 — Infraestrutura Pura** | `scripts/*` (incluindo `banca.js`, `init_project.js`, `check_refs.js`, `check_slides.js`, `build_share_card.js`), `update.ps1`, `update.sh`, `.devcontainer/*`, `.vscode/{extensions,tasks}.json`, `assets/{logo-template.svg,README.md}`, `web/{template.html,favicon.png,og-cover-default.png}`, `Makefile`, `make.bat`, `.gitattributes`, `setup-windows.ps1`, `.github/workflows/*`, `src/config.tex` *(opcional com `--skip-config`)*, `slides/README.md`, `slides/tema-ifs.sty`, `CHECKLIST_DEFESA.md`, `README.tcc-example.md`, `docs/normas/in-06-2024-e-projeto-ifs.md`, `docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md` + PDF oficial `brasil2026cne1-diretrizes-ia-educacao.pdf`, `docs/banca/banca.example.json`, `.agents/rules/{autonomia,mcp_gdocs}.md`, 19 skills em `.agents/skills/*` *(incluindo `setup_tcc`, `projeto_tcc`, `entrega_tcc`, `banca_intelligence`, `slide_deck_workflow` e protocolos em `.agents/skills/*/references/*.md`)*, `template-manifest.json` | Atualizada automaticamente a partir de `upstream/main` após criar tag de backup. |
| **📦 `createIfMissing`** | `.vscode/settings.json`, `slides/apresentacao.tex`, `slides/resources/README.md`, `docs/banca/README.md`, `docs/pdfs/README.md`, 10 guias em `docs/guias/*.md`, `.gitkeep` em `src/figuras/{diagramas,graficos,capturas}/` | Criados **somente se ainda não existirem**. Arquivos autorais existentes (ex.: `docs/banca/README.md` com dossiê próprio ou guias já personalizados) **nunca** são sobrescritos, e `.tex` de exemplo (`siglas.tex`, `declaracao-ia.tex`, `cronograma.tex`) **nunca** são despejados em TCCs existentes. |
| **🟡 Zona 2 — Híbrida / Assistida** | `src/main.tex`, `src/metadados.tex`, `src/pre-textuais/siglas.tex`, `src/siglas.tex`, `.gitignore`, `.vscode/settings.json`, `AGENTS.md`, `GEMINI.md`, `README.md`, `src/README.md`, `slides/apresentacao.tex` | **NUNCA sobrescrita cegamente.** O `.gitignore` recebe apenas *append* idempotente de regras novas (`slides/build/`, `slides/_notas_entry.tex`, `docs/pdfs/*.pdf`, `docs/banca/privado/`, `docs/banca/lattes/`, `docs/normas/*.pdf`, `!docs/normas/brasil2026cne1-diretrizes-ia-educacao.pdf`); demais arquivos recebem apenas relatório opcional de migração assistida. |
| **🔴 Zona 3 — Sagrada / Autoral** | `src/capitulos/**`, `src/projeto/**`, `src/pre-textuais/**`, `src/pre-textuais.tex`, `src/siglas.tex`, `src/referencias.bib`, `src/apendices/**`, `src/anexos/**`, `src/figuras/**`, `slides/resources/**`, `docs/banca/README.md`, `docs/banca/*.md`, `docs/banca/banca.json`, `docs/banca/privado/**`, `docs/banca/lattes/**`, `docs/pdfs/**`, `docs/guias/**`, `docs/normas/*.pdf`, `resources/**`, `cache/**`, `example/**` | **PROIBIÇÃO ABSOLUTA** de sobrescrita, limpeza ou remoção. |

---

## ⚡ Jeito Mais Rápido: 1 Comando (Humanos) ou 1 Prompt (IA)

Você **não precisa decorar vários comandos** — mesmo se o seu projeto for muito antigo e não tiver a pasta `scripts/`, nem `upstream` configurado, nem a skill da IA:

### 🖥️ Opção 1 — 1 Comando Direto (Zero Perguntas) ou Assistente Guiado

- **🔥 Modo 100% Direto (`--auto` / `-y` — faz automaticamente o caminho mais seguro recomendado):**
  - Salva eventual alteração local pendente num commit de segurança, faz *self-update* do próprio script, cria tag de backup + **branch isolada**, sincroniza **somente a Zona 1** e já roda a validação completa (`Zona 3 + doctor + check`). Sempre reversível 100% com `--rollback`!
  ```powershell
  # Se já está na v2.5.0+:
  .\make.bat update --auto       # Linux/macOS: make update ARGS="--auto"

  # Se o projeto é antigo (< v2.5.0 ou sem scripts/) — Windows PowerShell:
  $env:TCC_UPDATE_AUTO=1; irm https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/update.ps1 | iex
  ```
  ```bash
  # Se o projeto é antigo (< v2.5.0) — Linux / macOS:
  curl -fsSL https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/update.sh | bash -s -- --auto
  ```
- **🧭 Modo Assistente Interativo (`--wizard` — escolhe cada opção no menu `[1/2/3/0]`):**
  ```powershell
  # Se já está na v2.5.0+:
  .\make.bat update --wizard     # Linux/macOS: make update ARGS="--wizard"

  # Se o projeto é antigo (< v2.5.0 ou sem scripts/) — Windows PowerShell:
  irm https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/update.ps1 | iex
  ```
  ```bash
  # Se o projeto é antigo (< v2.5.0) — Linux / macOS:
  curl -fsSL https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/update.sh | bash
  ```

> **🔄 Self-Update Automático (v2.3+):** a partir da v2.5.0, sempre que você rodar `--auto`, `--wizard` ou `--sync-infra`, o script verifica automaticamente se existe uma versão mais recente de si mesmo no repositório oficial e se auto-atualiza antes de rodar — eliminando a necessidade de repetir o Passo 0 no futuro!

No assistente `--wizard`, você tem 4 escolhas claras:
- **`[1]`** Atualizar em **branch isolada** + validação automática (`Zona 3 + doctor + check`);
- **`[2]`** Atualizar em **branch isolada mantendo `src/config.tex`** intacto (ideal perto da banca);
- **`[3]`** Trazer apenas o **kit mínimo para IA** (3 arquivos: script + skill + guia) sem alterar o TCC;
- **`[0]`** Cancelar (limpando automaticamente qualquer arquivo temporário de bootstrap).

### 🧪 Como atualizar um repositório existente que ainda NÃO tem a skill `template_updater`

- **Cenário A — A partir do GitHub oficial (após `git push` na `main`):** dentro da pasta raiz do seu TCC, execute `irm https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/update.ps1 | iex` (no menu, escolha **`[3]`** para instalar apenas o kit da IA ou **`[1]`/`[2]`** para atualizar direto), ou use o prompt pronto para projetos antigos abaixo.
- **Cenário B — Teste local offline a partir de um clone local do template (antes do `git push` no GitHub):** dentro da pasta raiz do TCC alvo, execute:
  ```powershell
  # Instala apenas o kit mínimo (script + skill + guia) a partir do clone local:
  & "C:\caminho\para\template-tcc-ifs-latex\update.ps1" -SourceDir "C:\caminho\para\template-tcc-ifs-latex" -PrepareAI

  # Ou roda o assistente interativo / modo direto mantendo src/config.tex intacto:
  & "C:\caminho\para\template-tcc-ifs-latex\update.ps1" -SourceDir "C:\caminho\para\template-tcc-ifs-latex"
  & "C:\caminho\para\template-tcc-ifs-latex\update.ps1" -SourceDir "C:\caminho\para\template-tcc-ifs-latex" -Auto -SkipConfig
  ```
  *(Antes do `git push` no template, lembre-se de passar `--source-dir="C:\caminho\para\template-tcc-ifs-latex"` ao `node scripts/update_template.js` quando conduzir manualmente ou via IA.)*

### 🤖 Opção 2 — Prompt Pronto para IA (Copie e Cole)

- **Se o seu projeto já tem a v2.5.0+ (ou você rodou a opção `[3]` acima):**
  ```text
  Use a skill template_updater para verificar e atualizar a infraestrutura do template oficial em branch isolada e me entregar um relatório detalhado com as branches (não apague nenhuma branch e me diga claramente em qual devo continuar trabalhando), tag de backup, confirmação de que .aux/.log/.pdf foram gerados antes e depois, prova de que a Zona 3 ficou intacta, resultado de doctor/check, comparativo de paginação de src/config.tex e eventuais arquivos órfãos ou *-SAVE-ERROR.
  ```
- **Se o seu projeto é antigo (< v2.5.0 e ainda não tem a skill instalada):**
  ```text
  Leia o guia oficial em https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/docs/GUIA_ATUALIZACAO_TEMPLATE.md e conduza a atualização segura deste projeto antigo:
  1. Verifique git status primeiro (se houver alterações locais pendentes, pare e me pergunte antes de commitar).
  2. Baixe apenas scripts/update_template.js do repositório oficial e rode node scripts/update_template.js --dry-run --json, me mostrando as 3 Zonas e os eventuais riscos antes de aplicar.
  3. Após minha aprovação, garanta o build atual (para gerar .aux/.log de baseline) e aplique em branch isolada com node scripts/update_template.js --sync-infra --branch --verify --json.
  4. Me entregue um relatório detalhado contendo: branch original (confirmando que permaneceu 100% intacta), branch isolada criada, tag de backup, em qual branch devo continuar meu TCC (não apague nenhuma branch), confirmação de que .aux/.log/.pdf foram gerados e não restou *-SAVE-ERROR, confirmação via git status/diff de que nenhum arquivo da Zona 3 foi alterado, resultado completo de doctor e check, comparativo Antes vs. Depois de paginação e flutuadores (impacto de src/config.tex) e a recomendação clara entre manter (commit/merge), usar --skip-config ou desfazer com --rollback.
  ```

---

## 🛠️ Passo 0 Manual (Alternativa Git explícita sem `irm | iex`)

Se você prefere baixar manualmente apenas o novo `scripts/update_template.js` via Git antes de rodar `--wizard` ou `--dry-run`:

### Opção A — Via Git (Recomendado)
```bash
# 1. Garanta que suas alterações locais estão salvas em commit:
git status

# 2. Conecte o repositório oficial (se ainda não existir 'upstream'):
git remote add upstream https://github.com/JGustavoCN/template-tcc-ifs-latex.git

# 3. Baixe SOMENTE o novo atualizador do upstream:
git fetch upstream main
git checkout upstream/main -- scripts/update_template.js
```

### Opção B — Via PowerShell (Windows) ou `curl` (Linux/macOS)
```powershell
# Windows (PowerShell):
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/scripts/update_template.js" -OutFile "scripts/update_template.js"
```
```bash
# Linux / macOS:
curl -fsSL "https://raw.githubusercontent.com/JGustavoCN/template-tcc-ifs-latex/main/scripts/update_template.js" -o scripts/update_template.js
```

> **Confirmação rápida:** rode `node scripts/update_template.js --help`. Se aparecer `--sync-infra`, `--dry-run` e `--rollback`, o bootstrap está pronto! (Antes de rodar `--sync-infra`, faça commit do novo script ou rode `--dry-run` primeiro.)

---

## 🧭 Fluxograma Completo da Atualização Segura

```mermaid
flowchart TD
    START["Iniciar Verificação de Atualização"] --> CHECK_VER{"scripts/update_template.js\njá suporta --sync-infra?"}
    CHECK_VER -- Não --> BOOT["Passo 0 (Bootstrap):\nBaixar apenas scripts/update_template.js\nvia git checkout upstream/main ou curl"]
    BOOT --> SAVE_PRE["Salvar commit limpo local\ngit add . && git commit"]
    CHECK_VER -- Sim --> DIRTY{"Working tree\nestá limpo?"}
    DIRTY -- Não --> SAVE_PRE
    DIRTY -- Sim --> DRY["1. Simular sem alterar nada:\nnode scripts/update_template.js --dry-run"]
    SAVE_PRE --> DRY

    DRY --> HAS_UPD{"Existem arquivos\ndesatualizados?"}
    HAS_UPD -- Não --> DONE_OK["✅ Projeto já está na versão mais recente"]
    HAS_UPD -- Sim --> REVIEW["2. Revisar lista de mudanças:\n🟢 Zona 1 (auto) | 🟡 Zona 2 (assistida) | 🔴 Zona 3 (intocada)"]

    REVIEW --> NEAR_DEF{"TCC perto da banca?\n(Não quer mudar paginação)"}
    NEAR_DEF -- Sim --> SYNC_SKIP["3A. Aplicar mantendo config.tex:\nnode scripts/update_template.js --sync-infra --skip-config"]
    NEAR_DEF -- Não --> SYNC_FULL["3B. Aplicar infra completa:\nnode scripts/update_template.js --sync-infra"]

    SYNC_SKIP --> TAG["Tag Git automática criada:\nbackup/pre-update-YYYYMMDD-HHMMSS"]
    SYNC_FULL --> TAG

    TAG --> DOC["4. Verificar dependências:\n.\\make.bat doctor"]
    DOC --> Z2["5. Revisão opcional da Zona 2:\nsrc/main.tex, src/metadados.tex, AGENTS.md"]
    Z2 --> VALIDATE["6. Validar compilação e geometria:\n.\\make.bat check --json + .\\make.bat preview --issues"]

    VALIDATE --> GOOD{"PDF e layout\n100% aprovados?"}
    GOOD -- Sim --> COMMIT["7. Commitar atualização:\ngit add . && git commit"]
    GOOD -- Não --> CHOICE{"Ajuste simples\nou desfazer?"}
    CHOICE -- Ajustar --> VALIDATE
    CHOICE -- Desfazer --> ROLLBACK["Rollback em 1 comando:\nnode scripts/update_template.js --rollback"]
```

---

## 🛠️ Passo a Passo Operacional

### 1. Salve seu trabalho atual (Obrigatório)
Nunca atualize com arquivos sem commit:
```bash
git add .
git commit -m "chore: snapshot antes de atualizar template"
```

### 2. Simule a atualização sem tocar em nada (`--dry-run`)
```bash
node scripts/update_template.js --dry-run
# Ou para consumo estruturado por IA:
node scripts/update_template.js --dry-run --json
```
O comando exibirá:
- Sua versão local vs. versão oficial (`upstream/main`);
- Se o histórico Git é compartilhado ou independente (*Use this template*);
- A lista exata de arquivos da **Zona 1** que serão atualizados/criados;
- As linhas novas que serão acrescentadas ao `.gitignore` (sem apagar regras locais como `cache/`);
- Pendências opcionais da **Zona 2** (`src/main.tex`, `src/metadados.tex`);
- Todos os diretórios autorais da **Zona 3** que permanecerão intocados.

### 3. Aplique a atualização da infraestrutura (`--sync-infra`)
- **Em uma branch isolada (máxima segurança — mantém sua branch principal intocada até você testar):**
  ```bash
  node scripts/update_template.js --sync-infra --branch
  ```
- **Direto na branch atual (com tag de backup automática):**
  ```bash
  node scripts/update_template.js --sync-infra
  ```
- **Modo conservador perto da banca (preserva `src/config.tex` e paginação atual):**
  ```bash
  node scripts/update_template.js --sync-infra --branch --skip-config
  ```
O script cria automaticamente uma tag Git `backup/pre-update-YYYYMMDD-HHMMSS` e grava a lista exata de arquivos novos em `.git/template-update-last.json` antes de modificar qualquer arquivo. Se você rodar `--rollback`, ele restaura a tag, remove **somente** os arquivos novos criados pelo update (sem nunca tocar em arquivos seus) e, caso tenha usado `--branch`, retorna automaticamente à sua branch original!

### 4. Guia de Migração Assistida `v2.5.0 → v3.0.0` (Zona 2 — Opcional e Progressiva)

> **Retrocompatibilidade garantida:** Projetos em `v2.5.0` que usam `src/pre-textuais.tex` único e `\begin{siglas}` dentro de `src/main.tex` **continuam compilando, passando no `check.js` e gerando o Portal Web (`build_portal.js`) sem nenhuma obrigação de refatoração.**

#### Decisão crítica: `src/config.tex` (`--skip-config` vs. completo)
Na `v3.0.0`, `src/config.tex` adiciona:
- `\modotcc{projeto|final}`, flexão de gênero (`\orientadorfeminino`, `\bancaumfeminino` etc.) e `\imprimirlistascondicionais`;
- Opção comentada de cabeçalho minimalista (`\aliaspagestyle{abntheadings}{simple}`), mantendo o cabeçalho clássico (`abntheadings`) por padrão;
- `\@fptop=0pt` (alinhamento superior de flutuadores isolados);
- Numeração contínua de `Código` (`\counterwithout{lstlisting}{chapter}`);
- `\renewcommand{\listfigurename}{LISTA DE FIGURAS}` e `\hypersetup{pageanchor=false}` na capa.

> **⚠️ Recomendação pré-defesa:** Se o seu PDF já foi entregue à banca ou você está às vésperas da defesa e não quer alterar nenhuma quebra de página, **use `--skip-config`**:
> ```powershell
> node scripts/update_template.js --sync-infra --branch --skip-config --verify
> ```

#### Snippets opcionais para adotar os recursos da `v3.0.0`

- **`src/metadados.tex` (TCC 1/2, gênero, Portal Web 2.0 e Slides):**
  ```latex
  \modotcc{final} % ou {projeto} para TCC 1
  \orientadorinstituicao{Instituto Federal de Educação, Ciência e Tecnologia de Sergipe -- IFS}
  \orientadorfeminino{nao}
  \dataaprovacao{Lagarto -- SE, \underline{\hspace{1cm}} de \underline{\hspace{3cm}} de 2026.}
  \bancaum{Prof. Dr. Avaliador Um}
  \bancauminstituicao{Instituto Federal de Educação, Ciência e Tecnologia de Sergipe -- IFS}
  % \bancaumlattes{http://lattes.cnpq.br/...}
  % \bancaumorcid{0000-0000-0000-0000}
  % \bancaumarea{Engenharia de Software; IA}
  \bancadois{Prof. Me. Avaliador Dois}
  \bancadoisinstituicao{Instituto Federal de Educação, Ciência e Tecnologia de Sergipe -- IFS}
  % Links públicos exibidos automaticamente no Portal Web 2.0:
  % \linkartefato[codigo]{Repositório no GitHub}{https://github.com/usuario/projeto}
  ```
- **`src/main.tex` (opcional: modularização, listas condicionais e caixa alta em Referências):**
  ```latex
  % Logo após \imprimirfolhaderosto:
  % \inserirfichacatalografica{figuras/ficha-catalografica.pdf}
  \imprimirfolhadeaprovacao

  % Opção v3.0.0 (requer src/config.tex atualizado):
  % \imprimirlistascondicionais

  % Título em caixa alta conforme ABNT:
  \printbibliography[heading=bibintoc, title={REFERÊNCIAS}]
  ```
  *(Opcionalmente, você pode dividir `src/pre-textuais.tex` e `\begin{siglas}` em `src/pre-textuais/{dedicatoria,agradecimentos,epigrafe,resumo,siglas}.tex`.)*
- **Declaração de Uso de IA — Resolução CNE/CP nº 1/2026 (opcional na Zona 2/3):**
  1. Copie manualmente `src/pre-textuais/declaracao-ia.tex` do template oficial para o seu TCC (e adicione a entrada `@legislation{brasil2026cne1, ...}` em `src/referencias.bib`);
  2. Inclua `\input{pre-textuais/declaracao-ia}` em `src/main.tex` logo após o Resumo/Abstract e antes da Lista de Abreviaturas e Siglas;
  3. Ajuste a tabela com as ferramentas/versões efetivamente utilizadas (ou ative a declaração negativa comentada no arquivo) e remova a caixa editorial de aviso antes da defesa.
- **Limpeza opcional de arquivos legados na raiz/scripts:**
  - `logo.svg` na raiz: a logo oficial agora reside em `assets/logo-template.svg` (`build_portal.js` prioriza `assets/logo-template.svg` automaticamente); se `logo.svg` for apenas resíduo antigo, você pode removê-lo opcionalmente.
  - `scripts/verify_abnt.js`: encaminhador legado opcionalmente removível em favor de `scripts/check.js`.
- **`slides/apresentacao.tex` (sincronia com `src/metadados.tex`):**
  ```latex
  \usepackage{tema-ifs}
  \carregarmetadadostcc{../src/metadados.tex} % preenche título, autor, orientador, banca e rodapé
  ```
  *(Se preferir manter os metadados manuais nos slides, o `tema-ifs.sty` v3.0 usa `\insertshorttitle` automaticamente no centro do rodapé — ou você pode definir `\setifsfootline{IFS · Campus Lagarto · BSI}`.)*
- **Ecossistema da banca (`make banca`):**
  ```powershell
  .\make.bat banca init   # cria docs/banca/banca.json preservando dossiês .md e README.md existentes
  ```

### 5. Valide Ambiente, Build, Rigor ABNT e Portal Web
```bash
.\make.bat doctor                 # Linux/Mac: make doctor
.\make.bat check --strict         # Linux/Mac: make check ARGS="--strict" (inclui siglas, NBR 10520:2023 e sincronia)
.\make.bat slides-all --strict           # Linux/Mac: make slides-all ARGS="--strict" (normal + notas + auditoria + roteiro)
.\make.bat slides-check --all --strict  # Linux/Mac: make slides-check ARGS="--all --strict" (MD5, log, ativos, vídeos, geometria e \ifsnota)
.\make.bat portal                 # Linux/Mac: make portal
.\make.bat preview --issues       # Se houver qualquer aviso visual, inspecione em PNG
```

### 6. Confirme no Git, Limpe Backups Antigos ou Desfaça em 1 Comando
- **Tudo certo:**
  ```bash
  git diff --stat
  git add .
  git commit -m "chore(template): sincroniza infraestrutura do template oficial v3.0.0"
  # Opcional após estabilizar: remove tags backup/pre-update-* antigas (mantém a mais recente)
  .\make.bat update --prune-backups
  ```
- **Quer voltar exatamente ao estado anterior:**
  ```bash
  node scripts/update_template.js --rollback
  ```
