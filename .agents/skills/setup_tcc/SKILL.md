---
name: Configuração Inicial e Personalização do TCC (setup_tcc)
description: Conduz entrevista guiada para configurar um novo TCC do zero (TCC 1 ou TCC 2), preenchendo src/metadados.tex (autor, Lattes/ORCID/site, banca e \linkartefato), logos/capa OG, domínio do GitHub Pages, Declaração de Uso de IA e validação final.
---

# Configuração Inicial e Personalização do TCC (`setup_tcc`)

## Objetivo

Guiar qualquer estudante ou pesquisador na configuração ponta a ponta do repositório logo após clicar em **"Use this template"** (tanto para **TCC 1 / Projeto** quanto para **TCC 2 / Monografia Final**), preservando `src/metadados.tex` como **Fonte Única de Verdade** que alimenta LaTeX, Slides Beamer e Portal Web.

---

## Fluxo Guiado (5 Passos)

### Passo 1 — Fase e Metadados Principais (`make init`)
Pergunte ao usuário os campos essenciais (oferecendo pular opcionais) e execute o assistente ou as flags diretas:
- Fase: `projeto` (TCC 1) ou `final` (TCC 2);
- Título, nome completo do(a) autor(a), orientação (e se é *Orientadora* → `--orientadora`);
- Sigla, instituição, campus, curso, cidade/UF e ano;
- Opcionais do autor para o Portal Web: `--lattes`, `--orcid`, `--site` (ou demo pública) e `--gerar-readme` (substitui `README.md` pelo modelo de aluno [`README.tcc-example.md`](../../../README.tcc-example.md)).

```bash
.\make.bat init     # Windows (interativo)
make init           # Linux / macOS
# ou direto:
node scripts/init_project.js --modo=final --titulo="..." --autor="..." --orientador="..." --lattes="..." --site="..." --gerar-readme
```

### Passo 2 — Banca Examinadora (`make banca`)
1. Quando os nomes da banca estiverem definidos, inicialize e sincronize:
   ```bash
   .\make.bat banca init
   .\make.bat banca sync
   ```
2. Preencha manualmente ou via `make banca fetch` / `import-lattes` os campos públicos opcionais em [`src/metadados.tex`](../../../src/metadados.tex): `lattes`, `orcid`, `scholar` e `area` de cada membro (`orientador*`, `coorientador*`, `bancaum*`, `bancadois*`, `bancatres*`).
3. **Privacidade:** notas estratégicas e exportações brutas do Lattes ficam **somente** em `docs/banca/privado/` e `docs/banca/lattes/` (ignorados no Git).

### Passo 3 — Artefatos, Identidade Visual e GitHub Pages
- **Links de subprodutos no Portal Web (`src/metadados.tex`):** descomente ou adicione `\linkartefato[software|demo|dataset|inpi|registro|docs|outro]{Rótulo}{https://...}` (ignorado no PDF LaTeX e exibido automaticamente no Hero do Portal; `[inpi]`/`[registro]` exibem emblema dedicado e `SoftwareApplication` no JSON-LD).
- **Defesa e Kit Social (`src/metadados.tex`):** mantenha `\defesastatus{Em elaboração}` durante a redação; quando houver data marcada, preencha `\datadefesa`, `\horariodefesa`, `\modalidadedefesa`, `\localdefesa` e `\linkdefesa` (ou `\notadefesa` após aprovação) para ativar automaticamente o banner e os 3 cards com QR Code (`Post 4:5`, `Horizontal`, `Story 9:16`) no Portal.
- **Logos:** substitua `src/logo_ifs.png` (vertical/emblema `~1:1`), opcionalmente adicione `src/logo_horizontal.png` (`~3,5:1` para Hero do Portal e slides Beamer) e, para a identidade do template, `assets/logo-template.svg`. Regenere `assets/favicon.png`, `assets/readme-banner.png` e `assets/og-cover-default.png` com:
  ```bash
  node scripts/build_portal.js --sync-assets
  ```
- **Capa de compartilhamento (`og-cover.png`, `1200×630`):** gerada automaticamente a partir de `src/metadados.tex` (ou coloque override manual em `web/og-cover.png`).
- **URL canônica / Domínio customizado:** se usar domínio próprio no GitHub Pages, salve o hostname em `web/CNAME` (ou configure a variável `PAGES_URL` em *Settings → Secrets and variables → Actions → Variables*).
- **Google Search Console (opcional):** para verificar propriedade sem editar `web/template.html`, cadastre o token (somente o valor de `content="..."`) na variável de repositório `GOOGLE_SITE_VERIFICATION` em *Actions → Variables*.

### Passo 4 — Declaração de Uso de IA e Estilo de Cabeçalho
- **Declaração de Uso de IA (Resolução CNE/CP nº 1/2026):**
  - Padrão enxuto (2 parágrafos) no final de `src/capitulos/03-metodologia.tex` (com opção de declaração negativa comentada).
  - Página pré-textual dedicada com tabela completa: descomente `\input{pre-textuais/declaracao-ia}` em `src/main.tex` e remova a seção equivalente da Metodologia.
- **Cabeçalho das páginas textuais (`src/config.tex`):**
  - Padrão atual: `abntheadings` clássico (título em itálico + linha horizontal + número).
  - Minimalista (caso a Biblioteca exija apenas número no topo direito): descomente `\aliaspagestyle{abntheadings}{simple}` em `src/config.tex` (exige aprovação do usuário por ser Área Restrita).

### Passo 5 — Validação Inicial Completa
Antes de começar a escrever (ou ao publicar o primeiro push):
```bash
.\make.bat doctor
.\make.bat all
.\make.bat check --strict
.\make.bat slides-all
.\make.bat portal
```

---

## Limites de Autonomia
- **Nunca** altere `src/metadados.tex` ou `src/config.tex` sem confirmação explícita dos dados/preferências pelo usuário.
- **Nunca** invente URLs de Lattes, ORCID, Scholar ou artefatos — deixe vazio `{}` quando o usuário ainda não possuir.
- **Nunca** execute `git push` ou ative `PAGES_URL` remotamente por conta própria.
