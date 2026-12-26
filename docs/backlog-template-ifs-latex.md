# Backlog de Decisões e Melhorias — `template-tcc-ifs-latex`

> **Status (`v3.0.0` — 25/12/2026):** Todos os 6 itens originais deste backlog foram **implementados e resolvidos** na `v3.0.0`, junto com o ecossistema integrado de TCC 1/TCC 2, Banca Examinadora, Slides Beamer automáticos, Portal Web 2.0, Auditor de Siglas e Blindagem ABNT NBR 10520:2023.

---

## 1. Política de Releases e Tags no `.github/workflows/build-latex.yml` — ✅ Resolvido (`v3.0.0`)
- Implementada a **Opção A**: deploy do Portal no GitHub Pages em todo `push` na `main`, e criação de **GitHub Release apenas em tags semânticas/marcos** (`v*` ou `marco/*`), anexando `main.pdf`, `tcc-overleaf-import.zip` e `apresentacao.pdf` (quando existir).

## 2. Falso-Positivo de `biber` no `scripts/doctor.js` (Windows / MiKTeX) — ✅ Resolvido (`v3.0.0`)
- `probeCommand` em `scripts/doctor.js` agora filtra traces internos do MiKTeX (`INFO/WARN/ERROR/FATAL`), exige assinatura válida de versão ou `exit 0`, amplia timeout do `biber` para `35s`, realiza retry automático e usa fallback `where biber` quando ocorre timeout de aquecimento inicial do binário PAR.

## 3. Falso-Positivo de `denseParagraphIssues` em Tabelas no `scripts/check.js` — ✅ Resolvido (`v3.0.0`)
- `scripts/check.js` remove blocos de ambientes não textuais (`table`, `quadro`, `figure`, `lstlisting`, `equation`, `align`, `tabular`, `tabularx`, `longtable`) preservando as quebras de linha antes de contar palavras dos parágrafos.

## 4. Documentação e Limpeza de Tags Herdadas / Backups — ✅ Resolvido (`v3.0.0`)
- Adicionado suporte a `make update ARGS="--prune-backups"` (e `--prune-all`) em `scripts/update_template.js` para limpar tags locais `backup/pre-update-*`, além de instrução explícita no `README.md` recomendando o botão **"Use this template"** no GitHub.

## 5. Separação entre `README.md` do Template e `README.md` do Aluno — ✅ Resolvido (`v3.0.0`)
- Criado `README.tcc-example.md` e o wizard `make init` (`scripts/init_project.js`), que gera opcionalmente o `README.md` personalizado do aluno preservando `README.md` protegido na Zona 2 (nunca sobrescrito pelo `make update`).

## 6. Suporte Opcional a Slides Beamer no CI (`build-latex.yml`) — ✅ Resolvido (`v3.0.0`)
- `.github/workflows/build-latex.yml` detecta automaticamente `slides/apresentacao.tex`, compila `slides/build/apresentacao.pdf`, copia para `public/apresentacao.pdf` (ativando a aba **Slides** no Portal Web 2.0) e anexa nas Releases por tag.
