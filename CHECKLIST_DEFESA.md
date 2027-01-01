# 🎓 Checklist de Defesa e Entrega Final do TCC (IFS)

> Guia prático alinhado à **Instrução Normativa nº 06/2024 do IFS** (Portaria nº 1.279/2024 — síntese completa em [`docs/normas/in-06-2024-e-projeto-ifs.md`](./docs/normas/in-06-2024-e-projeto-ifs.md)) e às normas **ABNT NBR 14724 / 6023 / 6028 / 10520:2023**.
>
> **⚠️ Atenção aos prazos:** Confirme sempre as datas exatas no calendário acadêmico do semestre vigente e junto à Coordenação do Curso / SUAP.

---

## 📋 Fase 1 — Validação Técnica no Template (Antes de Enviar à Banca)

- [ ] **Garantir modo final em [`src/metadados.tex`](./src/metadados.tex):** `\modotcc{final}` ativo, título/autor/orientador(a) sem abreviações indevidas, flexão de gênero correta (`\orientadorfeminino`, `\bancaumfeminino` etc.) e `\linkartefato` preenchidos (opcional).
- [ ] **Sincronizar a banca examinadora** (se usar `docs/banca/banca.json`):
  ```bash
  .\make.bat banca sync        # Windows
  make banca ARGS="sync"       # Linux / macOS
  ```
- [ ] **Compilar diagramas, monografia e slides (com auditoria e roteiro de fala):**
  ```bash
  .\make.bat all
  .\make.bat slides-all --strict
  .\make.bat portal
  ```
- [ ] **Executar auditoria estrita completa (LaTeX + Referências + Retratações) sem erros nem avisos:**
  ```bash
  .\make.bat check --strict --floats
  .\make.bat check-refs --strict --md
  ```
  - [ ] `Total de Erros: 0` e `Total de Avisos: 0` (incluindo `Overfull \hbox`, `Float Drift` e geometria do PDF).
  - [ ] `make check-refs`: nenhum `DOI_NOT_FOUND`, `DOI_MISMATCH`, `RETRACTED` ou `EXPRESSION_OF_CONCERN` não tratado (fontes nacionais/leis sem DOI ficam `UNVERIFIABLE` com `exit 0`).
  - [ ] [`src/pre-textuais/siglas.tex`](./src/pre-textuais/siglas.tex) em ordem alfabética, sem siglas ausentes/órfãs e com 1ª ocorrência por extenso.
  - [ ] **Declaração de Uso de IA + Auditoria dos 7 Modos de Falha de IA** (final da Metodologia em [`src/capitulos/03-metodologia.tex`](./src/capitulos/03-metodologia.tex) ou tabela em [`src/pre-textuais/declaracao-ia.tex`](./src/pre-textuais/declaracao-ia.tex)): preenchida com ferramentas/modelos e versões reais (ou Declaração Negativa), sem *placeholders*, com os **7 modos de falha** conferidos ([protocolo](./.agents/skills/entrega_tcc/references/modos-falha-ia-e-pos-banca.md)) e conformidade verificada com a **Resolução CNE/CP nº 1/2026** ([síntese](./docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md)).
  - [ ] [`src/referencias.bib`](./src/referencias.bib) em conformidade com a **ABNT NBR 10520:2023** (`(Silva, 2026)`, `(Brasil, 2024)` no texto; `SILVA,`, `BRASIL.` nas Referências; siglas como `(IBGE, 2022)` / `(IFS, 2024)`).
  - [ ] Quadros (`\begin{quadro}`, bordas fechadas) e Tabelas (`\begin{table}`, `booktabs`) devidamente separados, com `\caption`, `\fonte` e `\autoref{...}`.
- [ ] **Conferir Portal Web 2.0 (`public/`):** toggle `Monografia | Slides`, Resumo/Abstract, cards da Banca (sem dados privados!) e botão **Citar este Trabalho**.

---

## 📨 Fase 2 — Submissão à Banca e Preparação Oral (IN nº 06/2024, Arts. 18–20)

- [ ] **Validar versão de defesa com o(a) orientador(a)** e confirmar frequência mínima de **75%** nas orientações (Art. 19, II).
- [ ] **Confirmar composição e homologação da banca** (pelo menos 1 docente do curso; orientador(a) preside; videoconferência permitida — Art. 18).
- [ ] **Enviar o PDF da via de defesa** aos avaliadores respeitando o prazo do curso (e congelar a paginação desse PDF até a defesa!). *(Nota: pela Resolução CNE/CP nº 1/2026, Art. 41, X, é vedada sanção acadêmica fundada exclusivamente em detector automatizado de IA — manter a declaração transparente reforça a integridade metodológica perante a banca.)*
- [ ] **Atualizar metadados da sessão em [`src/metadados.tex`](./src/metadados.tex)** (opcional, para ativar o banner e o kit social com QR Code no Portal): `\defesastatus{Agendada}`, `\datadefesa`, `\horariodefesa`, `\modalidadedefesa`, `\localdefesa` e `\linkdefesa` (se Online/Híbrida) → rodar `.\make.bat portal` para gerar `convite-defesa-post.png` (4:5), `convite-defesa-feed.png` (1200×630), `convite-defesa-story.png` (9:16) e `kits-compartilhamento.md`.
- [ ] **Publicar marco oficial via tag semântica** (gera Release com `main.pdf`, `apresentacao.pdf` e ZIP do Overleaf):
  ```bash
  git tag -a marco/entrega-banca -m "Via entregue à banca examinadora"
  git push origin main --tags
  ```
- [ ] **Preparar a apresentação oral (15 a 20 minutos — Art. 18, IV):**
  - [ ] Validar layout, `\slidefonte{...}`, `\ifsnota[...]` (e `\ifsencerramentonota`) e orçamento de tempo com a skill `slide_deck_workflow` (`.\make.bat slides-all --strict` ou `.\make.bat slides-check --all --strict` + `.\make.bat slides-roteiro`, gerando `slides/build/roteiro-fala.md`, `slides/build/apresentacao/apresentacao.pdf` e `slides/build/notas/apresentacao-notas.pdf`).
  - [ ] Treinar perguntas com a skill `banca_intelligence` (`auditar-slides`, `advogado-do-diabo`, `simular-banca`, `testar-narrativa` — com protocolo anti-bajulação em `references/protocolo-adversarial.md`).
  - [ ] Ter **Plano B** (vídeo curto gravado sem áudio embutido) fora do PDF caso haja falha de rede ou demonstração.
  - [ ] Lembrar que **apresentação oral é condição obrigatória para avaliação escrita** (Art. 20, § 4º) e média mínima é **6,0** (Art. 19, III).

---

## 🛠️ Fase 3 — Pós-Defesa: Correções da Banca e Ficha Catalográfica

- [ ] **Registrar todas as correções solicitadas na Ata (Apêndice 4 ou 5) e preencher a Matriz de Rastreabilidade Pós-Banca** (`docs/banca/privado/matriz-pos-banca.md`, modelo em [`modos-falha-ia-e-pos-banca.md`](./.agents/skills/entrega_tcc/references/modos-falha-ia-e-pos-banca.md): Ata → Obrigatoriedade → Triagem do autor → Arquivo/Seção → Verificação pelo diff real).
- [ ] **Prazo em aprovação com restrições (Art. 19, V):** concluir os ajustes e submeter ao(à) orientador(a) em até **1 (uma) semana**.
- [ ] **Gerar relatório visual de revisão para o(a) orientador(a):**
  ```bash
  .\make.bat diff --html
  ```
- [ ] **Atualizar `\dataaprovacao{...}`, `\defesastatus{Aprovado}` e `\notadefesa{...}` (opcional)** em [`src/metadados.tex`](./src/metadados.tex) — o `.\make.bat portal` passa a exibir a nota final e atualiza o kit social para modo Aprovação.
- [ ] **Obter o Termo de Aprovação assinado** (Apêndice 6 com coorientador ou Apêndice 7 sem coorientador — Art. 13, III).
- [ ] **Solicitar a Ficha Catalográfica à Biblioteca do campus** (Art. 13, IV e Art. 22, § 1º), salvar em `src/figuras/ficha-catalografica.pdf` e descomentar `\semodofinal{\inserirfichacatalografica{figuras/ficha-catalografica.pdf}}` em [`src/main.tex`](./src/main.tex).
- [ ] **Reexecutar `.\make.bat all`, `.\make.bat check --strict --floats`, `.\make.bat check-refs --strict`, `.\make.bat slides-all --strict` e `.\make.bat portal`.**

---

## 🏛️ Fase 4 — Entrega Definitiva e Depósito no RIFS (Art. 22)

- [ ] **Preencher e assinar o Termo de Consentimento para Disponibilização de Livre Acesso** (Apêndice 8 — portal RIFS: `https://repositorio.ifs.edu.br/biblioteca`).
- [ ] **Confirmar o encaminhamento do PDF final em conformidade ABNT à Biblioteca** pela Coordenadoria/Orientador(a) para publicação no Repositório Institucional do IFS (**RIFS**).
- [ ] **Arquivar a versão definitiva no GitHub** com tag semântica:
  ```bash
  git tag -a v1.0-versao-final -m "Versão final aprovada pela banca (IFS)"
  git push origin main --tags
  ```
