---
name: Fluxo de Slides da Defesa e Roteiro de Fala (slide_deck_workflow)
description: Constrói, audita e sincroniza apresentações Beamer 16:9 com o TCC como única fonte de verdade, exigindo tela enxuta vs. fala rica, \slidefonte em ativos, \note estruturada em 5 camadas (15–20 min), validação em src/capitulos/, roteiro em Markdown (slides-roteiro), validação estrita (slides-check --strict) e checklist humano.
---

# Fluxo de Slides da Defesa (`slide_deck_workflow`)

## Objetivo

Orquestrar a criação, revisão e validação de `slides/apresentacao.tex` (16:9, arquivo único compatível com `pdflatex` e Overleaf) usando a monografia (`src/capitulos/`) e `src/metadados.tex` como **única fonte de verdade**, sem manifestos externos paralelos (`.yml`/`.json`) e com roteiro de fala estruturado em camadas extraído diretamente das macros `\note{...}`.

---

## 1. Leitura Prévia e Validação Obrigatória em `src/capitulos/` (Antes de Editar)

1. Leia [`DESIGN.md`](../../../DESIGN.md) (tokens unificados Portal + Slides, contraste acessível WCAG AA/AAA, geometria 16:9 e tetos anti-poluição) e [`references/catalogo-layouts-slides.md`](./references/catalogo-layouts-slides.md) (9 arquétipos prontos copiáveis e regras de escalonamento flexível).
2. Leia [`docs/guias/guia-preparacao-defesa-e-slides.md`](../../../docs/guias/guia-preparacao-defesa-e-slides.md) (arquitetura proporcional, orçamento de tempo, clareza visual e cartão de fala).
3. Leia [`src/metadados.tex`](../../../src/metadados.tex) e confirme que os slides usam `\carregarmetadadostcc{../src/metadados.tex}` (nunca duplique título, autor, orientação, data ou banca manualmente) e qual modo está ativo (`\modotcc{projeto}` ou `\modotcc{final}`).
4. Consulte [`src/referencias.bib`](../../../src/referencias.bib) (use apenas chaves já cadastradas).
5. **Checklist obrigatório de validação cruzada capítulo a capítulo (`src/capitulos/`):** antes de redigir os slides e as `\note{...}`, confira na monografia e extraia os detalhes factuais que enriquecerão **exclusivamente o bloco `COMPLEMENTO` da fala** (sem sobrecarregar a tela):
   - **Cap. 1 (Introdução):** dor prática documentada, definição operacional das métricas, justificativa dos critérios de seleção do recorte, pergunta de pesquisa, hipótese e objetivos (geral e específicos).
   - **Cap. 2 (Referencial e Correlatos):** resultados literais, metodologias e limitações de cada trabalho relacionado citado (números, datasets, ausência ou presença de integração/avaliação empírica).
   - **Cap. 3 (Metodologia):** normas/artigos aplicáveis, personas/amostra/casos emblemáticos, unidade estatística independente, controles experimentais, testes estatísticos escolhidos e ressalvas de calibração do piloto.
   - **Cap. 4 (Desenvolvimento):** arquitetura, nomes reais das ferramentas/contratos, estrutura da base normativa (regras ativas e revogadas), decisões de acessibilidade/IHC e latências de integração real.
   - **Cap. 5 (Resultados e Discussão):** métricas globais e estratificadas exatas, contrastes pareados, comportamento anômalo ou casos de borda concretos (com IDs reais), auditoria de falhas e telemetria completa.
   - **Cap. 6 (Considerações Finais):** resposta objetiva à hipótese/objetivos, limites, salvaguardas, **separação clara entre resultados experimentais e subprodutos reutilizáveis** e recomendações institucionais.

---

## 2. Regra Tela Enxuta ≠ Fala Rica, Integridade e Contrato de `\note{...}`

### 2.1 Tela Enxuta ≠ Fala Rica (Anti-Leitura)
- **Proibido escrever `\note{...}` que apenas parafraseie ou leia o que está projetado.**
- **Na tela:** rótulos curtos, palavras-chave, métricas, gráficos, badges e conclusões telegráficas.
- **Na fala (`\note{...}`):** explicações, exemplos concretos, justificativas metodológicas, números secundários e contexto extraído de `src/capitulos/`.

### 2.2 Contrato Estruturado de Notas (`\ifsnota` — 5 Camadas)
Todo slide (principais e backups) deve manter notas cronometradas somando **15 a 20 minutos** nos quadros centrais (IN nº 06/2024, Art. 18, IV), usando a macro nativa **`\ifsnota`** de `slides/tema-ifs.sty` (reconhecida por `slides-roteiro` e renderizada como cartão visual em `apresentacao-notas.pdf`):

```latex
\ifsnota[Tempo: XXs | Origem: Cap. X — Seção]{%
  gancho 1; gancho 2; gancho 3%        % Palavras-chave (badges verdes)
}{%
  Onde guiar o olhar da banca.%         % Na tela (1 frase curta)
}{%
  \item Tópico complementar 1.%         % Complemento (além do slide — bullets curtos!)
  \item Tópico complementar 2.%
}{%
  Números, termos ou ressalvas chave.%  % Não esquecer
}{%
  Frase-ponte para o próximo slide.%    % Transição
}
```

- Para o slide de encerramento (`\ifsslideencerramento`), use **`\ifsencerramentonota{\ifsnota[...]{...}{...}{...}{...}{...}}`** imediatamente antes (injeta a nota dentro do frame e evita página extra fantasma em `secondscreen`).
- Formatos de tempo reconhecidos pelo auditor: `[Tempo: 90s]`, `60--75s` (usa média), `1m30s`, `1,5 min`.
- **Atenção LaTeX:** dentro de `\ifsnota` / `\note`, **sempre** escape `\%` e `\_` (ou use texto limpo como `Kclass`, `p de Holm`) e use `"cerca de"` no lugar de `~`.
- *Compatibilidade:* `\note{[Tempo: ...] PALAVRAS-CHAVE: ...}` e `\note{...}` livres continuam funcionando no auditor.

### 2.3 TCC como Fonte Única e Recursos Completos de `slides/tema-ifs.sty`
- **Nunca** invente, complete, arredonde silenciosamente ou redesenhe dados experimentais.
- **Tema protegido (Zona 1):** preserve [`slides/tema-ifs.sty`](../../../slides/tema-ifs.sty) sem alterações ad hoc; utilize suas macros prontas:
  - **Metadados automáticos:** `\carregarmetadadostcc`, `\ifstitulo`, `\ifsautor`, `\ifsorientador`, `\ifsdatadefesa`, `\ifshorariodefesa`, `\ifsmodalidadedefesa`, `\ifslocaldefesa`, `\ifslinkdefesa`, `\semodoprojeto{A}{B}`, `\semodofinal{X}`.
  - **Notas e geração dupla:** `\ifsnota`, `\ifsencerramentonota`, modo automático via `\def\ifscomnotas{1}` (`secondscreen` padrão 32:9 ou `intercalado` 16:9) e **painel parametrizável** `\ifsnota*` (alturas, folgas e fontes ajustáveis via `\setlength` / `\renewcommand` no preâmbulo).
  - **Referências em 1 página:** `\ifsconfigbibcompacta` (no preâmbulo, após `\usepackage{biblatex}`) + `\ifsprintbibcolunas` (dentro do frame de `Referências Bibliográficas`, em 2 colunas antes do encerramento).
  - **Componentes visuais:** `\keytakeaway[rótulo]{texto}`, `\metriccard[tam]{valor}{legenda}`, `\stepitem[cor]{num}{título}{desc}`, `\calloutitem{título}{desc}`, `\ifsbadge[verde|neutro|aviso|alerta]{texto}`, `\ifsbadgebar[rótulo]{badges}`, `\ifsvideobotoes[rótulo]{run_target}{web_url}` e `\caveatnote{texto}` *(máx. 1 linha)*.
  - **Navegação e estrutura:** `\slidefonte{...}`, `\ifsnavbutton{alvo}{rótulo}`, `\ifsreturnbutton{alvo}{rótulo}`, `\backupbegin`/`\backupend`, `\ifsslideencerramento[atalhos]` e `\ifssectionframe` *(opcional)*.
- **Rastreabilidade obrigatória no `.tex`:** todo slide com `\includegraphics`, gráfico ou tabela deve incluir `\slidefonte{...}` explícito no frame.

### 2.4 Vídeo Clicável Multi-Leitor e Pasta `slides/resources/`
- Mantenha ativos exclusivos dos slides (como vídeos comprimidos `*.mp4`/`*.webm`, abaixo de 50 MB) em **`slides/resources/`** (versionada fora de `slides/build/`).
- Durante `make slides`, `make slides-notas` e `make slides-all`, todos os vídeos de `slides/resources/` são copiados automaticamente para `slides/build/apresentacao/` e `slides/build/notas/`.
- Envolva a miniatura em `\movie[externalviewer]{...}{<video.mp4>}` (para **Pympress / pdfpc / Okular**) e use `\ifsvideobotoes{\demoVideoTarget}{\demoVideoWebUrl}` *(ou `\ifsvideobotoes[Abrir vídeo local (MP4)]{...}{...}`)* para ação `/Launch` no Acrobat + botão `Assistir online` opcional em navegadores.

---

## 3. Arquitetura Visual, Seleção de Modelos e Teto de Densidade (Anti-Poluição)

Antes de escrever ou editar frames, escolha o arquétipo adequado em [`references/catalogo-layouts-slides.md`](./references/catalogo-layouts-slides.md):

| Função do slide | Modelo visual recomendado (`tema-ifs.sty`) |
| :--- | :--- |
| Problema, lacuna e proposta | 3 colunas telegráficas + `\keytakeaway[Pergunta norteadora]{...}` |
| Objetivos e delimitação | `block` (geral) + `\stepitem` (2×2) + faixa de `\ifsbadge[neutro]` |
| Trabalhos relacionados | Matriz `tabularx` compacta (≤ 4–5 linhas × 4 critérios) + `\ifsbadge[verde\|aviso\|neutro]` |
| Metodologia / protocolo | Tabela `Controle vs. Proposta` com `\ifsbadge` + coluna `\stepitem` + `\caveatnote` de 1 linha |
| Arquitetura / artefato | Fluxo TikZ (3 nós) ou `\includegraphics` vetorial + `\slidefonte` + faixa de 1 linha |
| Resultados quantitativos | 2–3 `\metriccard[tam]` + tabela sintética (≤ 4–5 linhas) |
| Gráfico, captura ou diagrama | Layout **58% evidência + 38% `\calloutitem`** ou gráfico amplo + faixa de `\ifsbadge` |
| Conclusão experimental | `\keytakeaway[Resposta central]{...}` + 2 colunas enxutas |
| Subprodutos e impacto institucional | `exampleblock` (fora do experimento) vs. `alertblock` (barreiras) + `\keytakeaway[Chamada institucional]` |
| TCC 1 (`\modotcc{projeto}`) | Troque *Resultados/Discussão* por *Protocolo de Validação*, *Resultados Esperados* e *Cronograma* |

### Limites Máximos Estritos por Slide Principal
- **1** ideia central por slide; prefira títulos em 1 linha que expressem a mensagem/achado quando sustentado pelos dados.
- **Alvo oral enxuto:** **35–65 palavras** em slides conceituais (teto absoluto ~90–100 palavras). Gráficos devem ser acompanhados por **faixa compacta de `\ifsbadge` ou `\caveatnote` de 1 linha** — nunca parágrafos explicativos longos.
- **Máx. 3** colunas ou `\metriccard` lado a lado (use 2 colunas quando houver pouco conteúdo).
- **Máx. 4–5 linhas de dados** em tabelas principais (tabelas completas vão para `\backupbegin` ligadas por `\ifsnavbutton`).
- **Máx. 4** `\stepitem` por coluna; **sem `\tiny`** fora de `\slidefonte`, `\ifsbadge` e slide único de `Referências`.
- **Semântica de cores (`DESIGN.md`):** nunca use `IFSVermelho` em etapas neutras; nunca use `#359830` puro em texto pequeno (use `IFSPrimaria`/`IFSVerdeProfundo`); nunca comunique status apenas por cor (combine `\ifsbadge` com rótulo textual).

### Adaptação por Natureza da Pesquisa e Ponte com `banca_intelligence`
- **Software/Artefato:** priorize arquitetura limpa + vídeo multi-leitor + Plano B offline. **Experimental:** destaque controle vs. intervenção, amostra e incerteza. **Qualitativo / Estudo de Caso:** use categorias/contrastes e exemplos curtos sem forçar quantificação. **Revisão:** priorize protocolo de busca e matriz comparativa.
- **Integração com [`banca_intelligence`](../banca_intelligence/SKILL.md):** para cada simplificação relevante feita no slide principal (recorte de tabela, caso de borda, trabalhos relacionados, auditoria forense), crie o par `\ifsnavbutton{bX}{...}` ↔ `Backup BX` com `\ifsreturnbutton`.

---

## 4. Pipeline de Compilação, Auditoria e Roteiro

Sempre use o `Makefile` / `make.bat` (nunca rode `pdflatex` avulso):

1. **Compilar sem notas e/ou com notas:**
   ```bash
   .\make.bat slides                      # sem notas -> slides/build/apresentacao/apresentacao.pdf
   .\make.bat slides-notas                # com notas 32:9 (secondscreen) -> slides/build/notas/apresentacao-notas.pdf
   .\make.bat slides-notas intercalado    # com notas 16:9 alternadas
   ```
2. **Auditar estritamente por variante (auto-compila e sincroniza vídeos de `slides/resources/` se necessário):**
   ```bash
   .\make.bat slides-check --strict                # normal (16:9 sem notas)
   .\make.bat slides-check --secondscreen --strict # notas em segunda tela (32:9)
   .\make.bat slides-check --intercalado --strict  # notas intercaladas (16:9 alternado)
   .\make.bat slides-check --all --strict          # audita normal + notas
   make slides-check ARGS="--all --strict"         # Linux / macOS
   ```
   Critérios: `buildOk: true`, `0` erros, `0` erros do Biber, `0` `Overfull`/`Underfull` (`hbox`/`vbox`), `0` `Missing character`, `0` estouros geométricos no PDF, `0` avisos acionáveis (incluindo `\includegraphics` sem `\slidefonte`, vídeo sem cópia no build ou `.run.xml` não convergido), `0` quadros vazios, `0` hyperlinks quebrados, `0` citações/referências indefinidas e tempo estimado em **15–20 min**. Em `--no-build`, o relatório alerta alterações detectadas via MD5 (`.fdb_latexmk`) e divergências de modo (`secondscreen` vs `intercalado`) com `nextActions`.
3. **Gerar o roteiro de fala estruturado em Markdown** (`slides/build/roteiro-fala.md`):
   ```bash
   .\make.bat slides-roteiro           # Windows
   make slides-roteiro                 # Linux / macOS
   ```
4. **Executar o pipeline completo** (`slides` → `slides-notas` → `slides-check` → `slides-roteiro` → `slides-clean`):
   ```bash
   .\make.bat slides-all --strict      # Windows
   make slides-all ARGS="--strict"     # Linux / macOS
   ```
5. **Inspecionar visualmente os PNGs de cada versão (ou somente páginas com alerta via `--issues`):**
   ```bash
   .\make.bat preview 1,2,8,14,15 --slides --dpi=120
   .\make.bat preview 1,2,8,14,16 --slides-secondscreen --dpi=120
   .\make.bat preview 1-4 --slides-intercalado --dpi=120
   .\make.bat preview --issues --slides
   .\make.bat preview --issues --slides-notas
   ```
   *(Saídas em `slides/build/apresentacao/previews/` e `slides/build/notas/previews/`. Execute `slides-check --no-build` **antes** de `slides-clean`, pois `slides-clean` remove `.log`, `.aux`, `.nav` e `.fdb_latexmk`; `slides-clean` preserva os PDFs, mídias de `resources/` e `roteiro-fala.md`, e `slides-cleanall` remove toda `slides/build/` preservando `slides/resources/`.)*

---

## 5. Checklist de Verificação Humana (Apresentar ao Final)

Sempre encerrar a entrega listando o que exige checagem humana fora da automação:

- [ ] Testar o clique real em eventuais links/vídeos dentro do leitor PDF da máquina da banca (Pympress/Acrobat para vídeo local; navegador para link `https://`).
- [ ] Revisar a projeção em tela cheia 16:9 (contraste, margens e legibilidade de gráficos, tabelas e Referências à distância).
- [ ] Manter cópia local dos vídeos (preferencialmente curtos, 60–90s, sem áudio embutido) e capturas estáticas fora do PDF como Plano B offline.
- [ ] Fazer ao menos um ensaio cronometrado com `slides/build/roteiro-fala.md` usando apenas as **palavras-chave** como âncora visual (sem ler os slides).

---

## Limites de Autonomia

- **Nunca** altere números, achados ou conclusões do TCC nos slides sem aprovação explícita do autor (`.agents/skills/autonomy_rules/SKILL.md`).
- **Nunca** edite `slides/tema-ifs.sty` (Zona 1) sem aprovação arquitetural (`.agents/skills/architecture_guardian/SKILL.md`).
