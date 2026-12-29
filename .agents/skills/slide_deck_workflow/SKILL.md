---
name: Fluxo de Slides da Defesa e Roteiro de Fala (slide_deck_workflow)
description: Constrói, audita e sincroniza apresentações Beamer 16:9 com o TCC como única fonte de verdade, exigindo \slidefonte em ativos, \note cronometrada (15–20 min), roteiro em Markdown (slides-roteiro), validação estrita (slides-check --strict) e checklist humano.
---

# Fluxo de Slides da Defesa (`slide_deck_workflow`)

## Objetivo

Orquestrar a criação, revisão e validação de `slides/apresentacao.tex` (16:9, arquivo único compatível com `pdflatex` e Overleaf) usando a monografia e `src/metadados.tex` como **única fonte de verdade**, sem manifestos externos paralelos (`.yml`/`.json`) e com roteiro de fala extraído diretamente das macros `\note{...}`.

---

## 1. Leitura Prévia Obrigatória (Antes de Editar)

1. Leia [`DESIGN.md`](../../../DESIGN.md) (tokens unificados Portal + Slides, contraste acessível WCAG AA/AAA, geometria 16:9 e tetos anti-poluição) e [`references/catalogo-layouts-slides.md`](./references/catalogo-layouts-slides.md) (8 arquétipos prontos copiáveis e regras de escalonamento flexível).
2. Leia [`docs/guias/guia-preparacao-defesa-e-slides.md`](../../../docs/guias/guia-preparacao-defesa-e-slides.md) (arquitetura proporcional de 10–14 slides, orçamento de tempo, clareza visual e cartão de fala).
3. Leia [`src/metadados.tex`](../../../src/metadados.tex) e confirme que os slides usam `\carregarmetadadostcc{../src/metadados.tex}` (nunca duplique título, autor, orientação ou banca manualmente) e qual modo está ativo (`\modotcc{projeto}` ou `\modotcc{final}`).
4. Consulte [`src/referencias.bib`](../../../src/referencias.bib) (use apenas chaves já cadastradas) e os capítulos/tabelas/figuras reais do TCC que serão apresentados.

---

## 2. Regras de Integridade e Rastreabilidade

- **TCC como fonte única:** reaproveite gráficos, diagramas e capturas originais via `\graphicspath` (`../src/figuras/...`). **Nunca** invente, complete, arredonde silenciosamente ou redesenhe dados experimentais para "ficar bonito".
- **Tema protegido (Zona 1):** preserve [`slides/tema-ifs.sty`](../../../slides/tema-ifs.sty) sem alterações ad hoc; reutilize seus helpers nativos (`\keytakeaway`, `\caveatnote`, `\metriccard[tam]`, `\stepitem[cor]`, `\calloutitem`, `\ifsbadge[variante]`, `\slidefonte`, `\ifsnavbutton`, `\ifsreturnbutton`, `\backupbegin`, `\backupend`, `\ifsslideencerramento`).
- **Rastreabilidade obrigatória no `.tex`:**
  - Todo slide com imagem (`\includegraphics`), gráfico ou tabela deve incluir `\slidefonte{...}` fiel à origem (ex.: capítulo, tabela/figura ou elaboração própria). **Não** encapsule `\includegraphics` ou `\slidefonte` em macros do `.sty`, pois o `slides-check --strict` audita explicitamente cada frame no `.tex`.
  - Todo slide (principais e backups) deve manter `\note{[Tempo: XXs | Origem: Cap. X] ...}` concisa e sincronizada com o conteúdo projetado, somando **15 a 20 minutos** nos quadros centrais (IN nº 06/2024, Art. 18, IV).
  - Formatos de tempo reconhecidos pelo auditor: `[Tempo: 90s]`, `60--75s` (usa média), `1m30s`, `1,5 min`.
- **Estrutura recomendada:** arquivo único `slides/apresentacao.tex` (10–14 quadros centrais + 1 página compacta de Referências antes do encerramento + backups `B1..Bn` fora da contagem `X/N`). Se o deck crescer muito em backups, a única separação sugerida é `slides/backups.tex`.
- **Sem dependências extras:** mantenha compatibilidade total com `pdflatex` e Overleaf. Use recursos nativos comentados (`handout`, `pgfpages`, overlays intencionais) apenas quando solicitado.

---

## 3. Arquitetura Visual, Seleção de Modelos e Teto de Densidade (Anti-Poluição)

Antes de escrever ou editar frames, escolha o arquétipo adequado em [`references/catalogo-layouts-slides.md`](./references/catalogo-layouts-slides.md):

| Função do slide | Modelo visual recomendado (`tema-ifs.sty`) |
| :--- | :--- |
| Problema, lacuna e proposta | 3 colunas curtas + `\keytakeaway[Pergunta norteadora]{...}` |
| Objetivos (geral e específicos) | `block` (geral) + `\stepitem` (em 2 colunas) ou `enumerate` |
| Trabalhos relacionados | Matriz `tabularx` compacta (≤ 4–5 linhas × 4 critérios) + `\ifsbadge[verde\|aviso\|neutro]` |
| Metodologia / protocolo | Tabela `Controle vs. Proposta` + coluna `\stepitem` + `\caveatnote` de reprodutibilidade |
| Arquitetura / artefato | Fluxo TikZ (3 nós) ou `\includegraphics` vetorial + `\slidefonte` |
| Resultados quantitativos | 2–3 `\metriccard[tam]` + tabela sintética (≤ 4–5 linhas) |
| Gráfico, captura ou diagrama | Layout **58% evidência + 38% leitura guiada** (2–3 `\calloutitem`) |
| Contribuições e fechamento | `\keytakeaway[Resposta central]{...}` + 2 colunas enxutas |
| TCC 1 (`\modotcc{projeto}`) | Troque *Resultados/Discussão* por *Protocolo de Validação*, *Resultados Esperados* e *Cronograma* (`\stepitem` + `\ifsbadge`) |

### Limites Máximos Estritos por Slide Principal
- **1** ideia central por slide; prefira títulos que expressem a mensagem/achado quando sustentado pelos dados.
- **Máx. 3** colunas ou `\metriccard` lado a lado (use 2 colunas quando houver pouco conteúdo).
- **Máx. 35–40 palavras** por bloco/coluna e **~100 palavras** totais no slide.
- **Máx. 4–5 linhas de dados** em tabelas principais (tabelas completas vão para `\backupbegin` ligadas por `\ifsnavbutton`).
- **Máx. 4** `\stepitem` por coluna; **sem `\tiny`** fora de `\slidefonte`, `\ifsbadge` e slide único de `Referências`.
- **Semântica de cores (`DESIGN.md`):** nunca use `IFSVermelho` em etapas neutras; nunca use `#359830` puro em texto pequeno (use `IFSPrimaria`/`IFSVerdeProfundo`); nunca comunique status apenas por cor (combine `\ifsbadge` com rótulo textual).

### Adaptação por Natureza da Pesquisa e Ponte com `banca_intelligence`
- **Software/Artefato:** priorize arquitetura limpa + Plano B offline (vídeo local 60–90s sem áudio). **Experimental:** destaque controle vs. intervenção, amostra e incerteza. **Qualitativo / Estudo de Caso:** use categorias/contrastes e exemplos curtos sem forçar quantificação. **Revisão:** priorize protocolo de busca e matriz comparativa.
- **Integração com [`banca_intelligence`](../banca_intelligence/SKILL.md):** para cada simplificação relevante feita no slide principal (ex.: recorte de tabela, caso de borda, trabalhos relacionados), crie o par `\ifsnavbutton{bX}{...}` ↔ `Backup BX` com `\ifsreturnbutton`, pronto para os modos `auditar-slides`, `simular-banca` e `testar-narrativa`.

---

## 4. Pipeline de Compilação, Auditoria e Roteiro

Sempre use o `Makefile` / `make.bat` (nunca rode `pdflatex` avulso):

1. **Auditar estritamente (auto-compila se necessário):**
   ```bash
   .\make.bat slides-check --strict    # Windows
   make slides-check ARGS="--strict"   # Linux / macOS
   ```
   Critérios: `buildOk: true`, `0` erros, `0` `Overfull`/`Underfull` (`hbox`/`vbox`), `0` avisos acionáveis (incluindo `\includegraphics` sem `\slidefonte`), `0` quadros vazios, `0` hyperlinks quebrados, `0` citações/referências indefinidas e tempo estimado em **15–20 min**.
2. **Gerar o roteiro de fala em Markdown** (`slides/build/roteiro-fala.md`):
   ```bash
   .\make.bat slides-roteiro           # Windows
   make slides-roteiro                 # Linux / macOS
   ```
3. **Executar o pipeline completo** (`slides` → `slides-check` → `slides-roteiro` → `slides-clean`):
   ```bash
   .\make.bat slides-all               # Windows (aceita --strict)
   make slides-all                     # Linux / macOS (aceita ARGS="--strict")
   ```
4. **Inspecionar visualmente os PNGs** (principalmente capa, slides densos, gráficos, referências, encerramento e backups):
   ```bash
   .\make.bat preview 1-14 --slides --dpi=120
   ```
   *(Saída em `slides/build/previews/`. Use `slides-clean` para limpar auxiliares e previews preservando `apresentacao.pdf` e `roteiro-fala.md`, ou `slides-cleanall` para limpeza total.)*

---

## 5. Checklist de Verificação Humana (Apresentar ao Final)

Sempre encerrar a entrega listando o que exige checagem humana fora da automação:

- [ ] Testar o clique real em eventuais links/vídeos dentro do leitor PDF da máquina da banca.
- [ ] Revisar a projeção em tela cheia 16:9 (contraste, margens e legibilidade de gráficos/tabelas à distância).
- [ ] Manter cópia local dos vídeos (preferencialmente curtos, 60–90s, sem áudio embutido) e capturas estáticas fora do PDF como Plano B offline.

---

## Limites de Autonomia

- **Nunca** altere números, achados ou conclusões do TCC nos slides sem aprovação explícita do autor (`.agents/skills/autonomy_rules/SKILL.md`).
- **Nunca** edite `slides/tema-ifs.sty` (Zona 1) sem aprovação arquitetural (`.agents/skills/architecture_guardian/SKILL.md`).
