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
3. **Auditoria Estrita Completa (LaTeX + Referências Reais + 7 Modos de Falha de IA):**
   ```bash
   .\make.bat all
   .\make.bat check --strict --floats
   .\make.bat check-refs --strict --md
   ```
   Critérios de aprovação:
   - `0 erros` e `0 avisos` (incluindo `Float Drift`, `Overfull \hbox` em listas e geometria do PDF);
   - `src/pre-textuais/siglas.tex` em ordem A–Z, sem siglas ausentes ou órfãs e com 1ª ocorrência expandida;
   - **Integridade de referências (`make check-refs`):** nenhum DOI inexistente (`DOI_NOT_FOUND`), divergente (`DOI_MISMATCH`), retratado (`RETRACTED`) ou com expressão de preocupação/deriva sem justificativa; entradas nacionais/legislativas sem DOI permanecem `UNVERIFIABLE` (exit 0);
   - **Auditoria dos 7 Modos de Falha em Pesquisa Assistida por IA:** leia e execute integralmente a **Parte A** de [`references/modos-falha-ia-e-pos-banca.md`](./references/modos-falha-ia-e-pos-banca.md) (bugs silenciosos, citações/atribuições, resultados sem lastro bruto, atalhos/viés, bugs reempacotados como surpresa, deriva metodológica e *frame-lock*), vinculando a conferência humana à **Declaração de Uso de IA** (`src/capitulos/03-metodologia.tex` ou `src/pre-textuais/declaracao-ia.tex`) e à **Resolução CNE/CP nº 1/2026** ([síntese](../../../docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md));
   - *(Opcional e recomendado antes de congelar o PDF):* execute uma rodada `advogado-do-diabo` via skill [`banca_intelligence`](../banca_intelligence/SKILL.md) para estressar os pontos vulneráveis da argumentação;
   - `src/referencias.bib` em conformidade com a **ABNT NBR 10520:2023** (`Brasil` em vez de `BRASIL`, poupando siglas reais);
   - Sincronia validada entre `banca.json`, `src/metadados.tex` e `slides/apresentacao.tex`.
4. **Vitrine e Apresentação:**
   - Compile, audite estritamente (versão normal + com notas) e gere o roteiro de fala dos slides seguindo a skill [`slide_deck_workflow`](../slide_deck_workflow/SKILL.md) e [`docs/guias/guia-preparacao-defesa-e-slides.md`](../../../docs/guias/guia-preparacao-defesa-e-slides.md) (10–14 slides, `\slidefonte{...}`, `\ifsnota[Tempo: ... | Origem: ...]` + `\ifsencerramentonota`, ensaio cronometrado para **15–20 min** — IN 06/2024, Art. 18, IV — e 1 página de Referências antes do `Obrigado!`):
     ```bash
     .\make.bat slides-all --strict
     # ou individualmente:
     .\make.bat slides-check --all --strict
     .\make.bat slides-roteiro
     ```
   - Gere o Portal Web (`.\make.bat portal`) e valide toggle `Monografia | Slides`, Resumo, Banca e links de artefatos (`\linkartefato`, incluindo `[inpi]`/`[registro]` se houver). Se a defesa já estiver marcada, preencha `\defesastatus{Agendada}`, `\datadefesa`, `\horariodefesa`, `\modalidadedefesa`, `\localdefesa` e `\linkdefesa` para gerar automaticamente o banner e o kit social (`convite-defesa-post/feed/story.png` + `kits-compartilhamento.md`).
   - Crie uma tag semântica de entrega para publicar a **GitHub Release** oficial:
     ```bash
     git tag -a marco/entrega-banca -m "Versão entregue à banca examinadora"
     git push origin main --tags
     ```

---

## Fase 2 — Pós-Defesa e Depósito Institucional (RIFS)

> **Atenção:** em aprovação com restrições/correções (Art. 19, V da IN 06/2024), o prazo regulamentar para conclusão das correções é de **1 (uma) semana**.

1. **Montar a Matriz de Rastreabilidade Pós-Banca e aplicar correções da Ata:**
   - Leia a **Parte B** de [`references/modos-falha-ia-e-pos-banca.md`](./references/modos-falha-ia-e-pos-banca.md) e estruture `docs/banca/privado/matriz-pos-banca.md` separando **obrigatoriedade da Ata** (`obrigatorio` | `recomendado` | `opcional`), **tipo de compromisso** (alteração no manuscrito vs. `apenas_esclarecimento`) e **triagem explícita do autor** (`atender` | `justificar-e-manter` | `fora-do-escopo`).
   - Apresente Antes vs. Depois via [`change_review`](../change_review/SKILL.md) quando houver reescrita semântica.
2. **Gerar relatório visual de revisão e verificar "Evidência antes da Persuasão":**
   ```bash
   .\make.bat diff --html
   ```
   - Confira primeiro o diff e os trechos reais no `.tex` antes de marcar cada item da matriz como `ATENDIDO`, `PARCIAL` (com lacuna residual explícita), `NAO_ATENDIDO`, `PIOROU_REGRESSAO`, `JUSTIFICADO_POR_REPLICA` ou `NAO_VERIFICAVEL` (classificando achados novos em `regressao` vs. `preexistente`).
3. **Atualizar data oficial de aprovação** em `\dataaprovacao{...}`, `\defesastatus{Aprovado}` e `\notadefesa{...}` (opcional) no `src/metadados.tex`.
4. **Obter e inserir a Ficha Catalográfica** (Art. 22, § 1º):
   - Requisite o Termo de Aprovação (Apêndice 6 com coorientador ou Apêndice 7 sem coorientador);
   - Solicite a Ficha Catalográfica à Biblioteca do campus;
   - Salve o PDF em `src/figuras/ficha-catalografica.pdf` e descomente `\semodofinal{\inserirfichacatalografica{figuras/ficha-catalografica.pdf}}` em `src/main.tex`.
5. **Reauditar e publicar versão definitiva:**
   - Rode `.\make.bat all`, `.\make.bat check --strict --floats`, `.\make.bat check-refs --strict`, `.\make.bat slides-all --strict` e `.\make.bat portal`;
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
