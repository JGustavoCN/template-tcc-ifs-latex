# 🎓 Ecossistema da Banca Examinadora (`docs/banca/`)

Esta pasta centraliza o **fluxo integrado da banca examinadora**, conectando pesquisa acadêmica pública, ingestão local de currículos Lattes, `src/metadados.tex`, Folha de Aprovação, Slides Beamer, Portal Web (GitHub Pages) e preparação para arguição.

---

## 🔒 Separação Obrigatória: Público vs. Privado

| Caminho | Versionado no Git? | Publicado no Portal? | Finalidade |
| :--- | :---: | :---: | :--- |
| `docs/banca/banca.json` | ✅ Sim | Indiretamente (via `src/metadados.tex`) | **Dados acadêmicos públicos:** nome, titulação, papel, gênero, instituição, áreas, Lattes, ORCID, Scholar e publicações-chave. |
| `docs/banca/<id>.md` | ✅ Sim | ❌ Não | Dossiê público legível gerado automaticamente a partir de `banca.json`. |
| `docs/banca/lattes/` | 🚫 **Ignorado** (`.gitignore`) | ❌ Não | Exportações manuais locais do CNPq Lattes (`.xml`, `.html` ou `.pdf`). |
| `docs/banca/privado/` | 🚫 **Ignorado** (`.gitignore`) | ❌ Não | Notas estratégicas de arguição, possíveis perguntas e roteiro de respostas. |

> **Regra de Ouro:** o `scripts/build_portal.js` **lê exclusivamente `src/metadados.tex`** (nunca lê `docs/banca/privado/`).

---

## ⚡ Fluxo Passo a Passo (`make banca` / `.\make.bat banca`)

1. **Inicializar a estrutura** (lê os nomes já presentes em `src/metadados.tex`):
   ```bash
   .\make.bat banca init        # Windows
   make banca ARGS="init"       # Linux / macOS
   ```
2. **Coletar dados públicos na internet (sem CAPTCHA — OpenAlex, ORCID, CrossRef):**
   ```bash
   .\make.bat banca fetch
   ```
3. **Importar Currículo Lattes exportado manualmente (opcional, recomendado):**
   - Abra `http://buscatextual.cnpq.br/buscatextual/busca.do`, resolva o CAPTCHA no navegador e baixe o currículo em **XML**, **HTML** ou **PDF** para `docs/banca/lattes/`.
   - Em seguida execute:
   ```bash
   .\make.bat banca import-lattes
   ```
4. **Sincronizar com `src/metadados.tex`** (atualiza Folha de Aprovação, Slides e Portal Web):
   ```bash
   .\make.bat banca sync
   ```
5. **Cruzar aderência temática com seu `src/referencias.bib` e capítulos:**
   ```bash
   .\make.bat banca crossref
   ```
6. **Treinar para a defesa:** ative a skill `.agents/skills/banca_intelligence/SKILL.md` com os modos `auditar-slides`, `simular-banca` ou `testar-narrativa`.

---

## 📄 Schema de `docs/banca/banca.json`

Consulte o modelo em [`banca.example.json`](./banca.example.json). Nunca adicione notas privadas de arguição ou dados pessoais sensíveis (CPF, endereço, telefone) dentro de `banca.json`.
