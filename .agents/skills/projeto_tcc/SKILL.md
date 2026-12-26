---
name: Criação e Estruturação de Projeto de TCC (TCC 1)
description: Guia completo para iniciar um novo TCC ou estruturar o Projeto de Pesquisa (TCC 1) no modo \modotcc{projeto}, incluindo cronograma, metodologia no futuro e conformidade com a IN nº 06/2024 do IFS e Lakatos/Severino.
---

# Criação e Estruturação de Projeto de TCC (`projeto_tcc`)

## Objetivo

Conduzir o estudante desde a inicialização do repositório (`make init`) até a entrega de um **Projeto de Pesquisa (TCC 1)** completo e em conformidade com a **IN nº 06/2024 do IFS** ([`docs/normas/in-06-2024-e-projeto-ifs.md`](../../../docs/normas/in-06-2024-e-projeto-ifs.md)) e os guias metodológicos de Lakatos & Marconi e Severino em [`docs/guias/`](../../../docs/guias/).

---

## Fluxo Passo a Passo

### 1. Inicialização da Fonte Única (`src/metadados.tex`)
- Execute o assistente interativo ou via flags:
  ```bash
  .\make.bat init          # Windows (interativo)
  make init                # Linux / macOS
  # ou direto:
  node scripts/init_project.js --modo=projeto --titulo="..." --autor="..." --orientador="..." --gerar-readme
  ```
- Confirme que `\modotcc{projeto}` está ativo em `src/metadados.tex`. Nesse modo, o template **automaticamente**:
  - Ajusta `\tipotrabalho` e `\preambulo` para **Projeto de TCC I**;
  - Omite Folha de Aprovação, Ficha Catalográfica, Dedicatória, Agradecimentos e Epígrafe;
  - Exibe listas (Figuras, Quadros, Tabelas) apenas se houver itens (`\imprimirlistascondicionais`);
  - Inclui `src/projeto/cronograma.tex` no lugar de Resultados e Conclusão.

### 2. Estrutura Científica Obrigatória do Projeto (ABNT / IN 06/2024)
1. **Introdução (`src/capitulos/01-introducao.tex`):**
   - Contextualização e delimitação do tema;
   - Problema de pesquisa (formulado como pergunta clara, empírica e delimitada);
   - Hipóteses (quando aplicável, testáveis e relacionando variáveis);
   - Objetivo Geral (único, verbo no infinitivo) e Objetivos Específicos (etapas instrumentais);
   - Justificativa (relevância teórica, prática e social/institucional).
2. **Referencial Teórico (`src/capitulos/02-referencial.tex`):**
   - Consulte [`docs/guias/guia-referencial-teorico.md`](../../../docs/guias/guia-referencial-teorico.md) e [`docs/guias/guia-secao-trabalhos-relacionados.md`](../../../docs/guias/guia-secao-trabalhos-relacionados.md);
   - Respeite a **ABNT NBR 10520:2023** (`(Silva, 2026)`, `(Brasil, 2024)` e siglas `{{IBGE}}`/`{{IFS}}`).
3. **Metodologia (`src/capitulos/03-metodologia.tex`):**
   - Consulte [`docs/guias/guia-metodologia-lakatos-severino.md`](../../../docs/guias/guia-metodologia-lakatos-severino.md);
   - **Tempo verbal no futuro** (ex.: *a pesquisa será conduzida...*, *os dados serão coletados...*);
   - Classificação quanto à natureza (básica/aplicada), objetivos (exploratória/descritiva/explicativa), procedimentos técnicos e instrumentos.
4. **Cronograma (`src/projeto/cronograma.tex`):**
   - Formate em ambiente `\begin{quadro}[!htbp]` (bordas fechadas, ABNT/IBGE) com atividades e meses alinhados ao calendário acadêmico do campus.
5. **Siglas (`src/pre-textuais/siglas.tex`):**
   - Mantenha em ordem alfabética e garanta expansão por extenso na 1ª ocorrência no texto.
6. **Transparência no Uso de IA (`src/pre-textuais/declaracao-ia.tex`):**
   - Registre desde o TCC 1 eventuais ferramentas/modelos de IA, versões, finalidades e verificação humana conforme a **Resolução CNE/CP nº 1/2026** ([`docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md`](../../../docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md)).
   - Distinga automação convencional (compilação LaTeX e *scripts* determinísticos — Verbete 17, não é IA) de agentes/LLMs (Verbetes 3 e 87). Se não utilizar IA, adote a declaração negativa comentada no arquivo.
   - **LGPD (Verbete 87):** nunca submeta dados pessoais de participantes sem anonimização/autorização ética ou documentos sigilosos a plataformas externas de IA. Confira também normas específicas do IFS/PPC.

### 3. Validação do Projeto
```bash
.\make.bat all
.\make.bat check --strict --floats
```
- Confirme `0 erros`, siglas sincronizadas, `quadro:cronograma` posicionado corretamente e zero citações ausentes.
- Quando iniciar o TCC 2, ative a skill **`entrega_tcc`** e mude `\modotcc{projeto}` para `\modotcc{final}`.

---

## Regras de Autonomia
- **Nunca** invente problema, hipótese ou resultados sem validação explícita do autor (`autonomy_rules`).
- Ao propor reescritas de capítulos, siga `.agents/skills/change_review/SKILL.md`.
