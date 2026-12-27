---
name: Fechamento, Auditoria Final e Depósito do TCC (TCC 2)
description: Fluxo ponta a ponta para migrar de TCC 1 para TCC 2 (\modotcc{final}), auditar rigorosamente (make check --strict --floats), alinhar slides/Portal Web, aplicar correções pós-defesa e depositar no RIFS conforme a IN nº 06/2024 do IFS.
---

# Fechamento, Auditoria Final e Depósito do TCC (`entrega_tcc`)

## Objetivo

Conduzir o fechamento técnico e normativo do **TCC 2 (Monografia Final)** para submissão à banca e depósito definitivo no **Repositório Institucional do IFS (RIFS)**, seguindo os **Arts. 13, 18–22** da **IN nº 06/2024** ([`docs/normas/in-06-2024-e-projeto-ifs.md`](../../../docs/normas/in-06-2024-e-projeto-ifs.md)) e [`CHECKLIST_DEFESA.md`](../../../CHECKLIST_DEFESA.md).

---

## Fase 1 — Pré-Banca (Antes de Enviar o PDF aos Avaliadores)

1. **Ativar modo final em `src/metadados.tex`:**
   - Confirme `\modotcc{final}` (ativa Folha de Aprovação, Dedicatória/Agradecimentos/Epígrafe, `04-resultados.tex`, `05-conclusao.tex`, Apêndices e Anexos; oculta `cronograma.tex`).
   - Revise os verbos da Metodologia (**passado**), Resumo/Abstract ([`docs/guias/guia-resumo-lakatos-severino.md`](../../../docs/guias/guia-resumo-lakatos-severino.md)), Resultados ([`docs/guias/guia-resultados-discussao-lakatos-severino.md`](../../../docs/guias/guia-resultados-discussao-lakatos-severino.md)), Conclusão ([`docs/guias/guia-conclusao-lakatos-severino.md`](../../../docs/guias/guia-conclusao-lakatos-severino.md)) e a proporção/extensão textual ([`docs/guias/guia-controle-extensao-sintese-lakatos-severino.md`](../../../docs/guias/guia-controle-extensao-sintese-lakatos-severino.md)).
2. **Sincronizar Banca Examinadora:**
   - Se `docs/banca/banca.json` estiver em uso, execute `make banca ARGS="sync"` para atualizar `src/metadados.tex`.
3. **Auditoria Estrita Completa:**
   ```bash
   .\make.bat all
   .\make.bat check --strict --floats
   ```
   Critérios de aprovação:
   - `0 erros` e `0 avisos` (incluindo `Float Drift`, `Overfull \hbox` em listas e geometria do PDF);
   - `src/pre-textuais/siglas.tex` em ordem A–Z, sem siglas ausentes ou órfãs e com 1ª ocorrência expandida;
   - **Declaração de Uso de IA (`src/pre-textuais/declaracao-ia.tex`)** revisada: ferramentas/versões reais preenchidas (ou bloco de declaração negativa / comentado se não houve uso relevante de IA), caixa editorial de aviso removida, e conformidade conferida com a **Resolução CNE/CP nº 1/2026** ([síntese](../../../docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md)) e normas vigentes do IFS/PPC;
   - `src/referencias.bib` em conformidade com a **ABNT NBR 10520:2023** (`Brasil` em vez de `BRASIL`, poupando siglas reais);
   - Sincronia validada entre `banca.json`, `src/metadados.tex` e `slides/apresentacao.tex`.
4. **Vitrine e Apresentação:**
   - Compile, audite estritamente e gere o roteiro de fala dos slides seguindo a skill [`slide_deck_workflow`](../slide_deck_workflow/SKILL.md) e [`docs/guias/guia-preparacao-defesa-e-slides.md`](../../../docs/guias/guia-preparacao-defesa-e-slides.md) (10–14 slides, `\slidefonte{...}`, `\note{[Tempo: ... | Origem: ...]}`, ensaio cronometrado para **15–20 min** — IN 06/2024, Art. 18, IV — e 1 página de Referências antes do `Obrigado!`):
     ```bash
     .\make.bat slides-check --strict
     .\make.bat slides-roteiro
     ```
   - Gere o Portal Web (`.\make.bat portal`) e valide toggle `Monografia | Slides`, Resumo, Banca e links de artefatos (`\linkartefato`).
   - Crie uma tag semântica de entrega para publicar a **GitHub Release** oficial:
     ```bash
     git tag -a marco/entrega-banca -m "Versão entregue à banca examinadora"
     git push origin main --tags
     ```

---

## Fase 2 — Pós-Defesa e Depósito Institucional (RIFS)

> **Atenção:** em aprovação com restrições/correções (Art. 19, V da IN 06/2024), o prazo regulamentar para conclusão das correções é de **1 (uma) semana**.

1. **Aplicar correções da Ata** (apresentando Antes vs. Depois via `change_review` quando houver reescrita semântica).
2. **Gerar relatório visual de revisão para o orientador:**
   ```bash
   .\make.bat diff --html
   ```
3. **Atualizar data oficial de aprovação** em `\dataaprovacao{...}` e `\defesastatus{Aprovado}` no `src/metadados.tex`.
4. **Obter e inserir a Ficha Catalográfica** (Art. 22, § 1º):
   - Requisite o Termo de Aprovação (Apêndice 6 com coorientador ou Apêndice 7 sem coorientador);
   - Solicite a Ficha Catalográfica à Biblioteca do campus;
   - Salve o PDF em `src/figuras/ficha-catalografica.pdf` e descomente `\semodofinal{\inserirfichacatalografica{figuras/ficha-catalografica.pdf}}` em `src/main.tex`.
5. **Reauditar e publicar versão definitiva:**
   - Rode `.\make.bat all`, `.\make.bat check --strict --floats`, `.\make.bat slides-check --strict`, `.\make.bat slides-roteiro` e `.\make.bat portal`;
   - Preencha o **Termo de Consentimento para Disponibilização de Livre Acesso** (Apêndice 8 — RIFS: `https://repositorio.ifs.edu.br/biblioteca`);
   - Crie a tag final:
     ```bash
     git tag -a v1.0-versao-final -m "Versão final aprovada pela banca (IFS)"
     git push origin main --tags
     ```

---

## Limites de Autonomia
- **Nunca** altere texto entregue à banca antes da defesa sem aprovação explícita (preserve a paginação do PDF lido pelos avaliadores).
- **Nunca** crie tags ou execute `git push` sem autorização do usuário.
