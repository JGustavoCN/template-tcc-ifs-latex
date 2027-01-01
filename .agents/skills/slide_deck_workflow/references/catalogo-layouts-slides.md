# Catálogo de Layouts e Arquétipos — Slides Beamer 16:9 (`DESIGN.md`)

Este catálogo reúne os **9 arquétipos prontos** do tema [`slides/tema-ifs.sty`](../../../../slides/tema-ifs.sty), alinhados ao sistema de design unificado [`DESIGN.md`](../../../../DESIGN.md) (*Editorial Científico IFS* / Stitch `projects/8327597405199496143`) e à regra **Tela Enxuta ≠ Fala Rica**.

> **Regra de ouro:** adapte o layout ao volume real de informação mantendo a tela telegráfica (**35–65 palavras** em slides conceituais). Todo complemento explicativo, exemplo de caso ou justificativa metodológica validada em `src/capitulos/` vai para o bloco `COMPLEMENTO:` da `\note{...}`.

---

## Referência Rápida das Macros (`slides/tema-ifs.sty`)

| Macro | Parâmetros | Uso indicado |
| :--- | :--- | :--- |
| `\keytakeaway[rótulo]{texto}` | `[Síntese]` (opcional) | Protagonismo: *Pergunta Norteadora*, *Resposta Central*, *Chamada Institucional* (1–2 linhas). |
| `\caveatnote{texto}` | obrigatório | Ressalva discreta em **no máximo 1 linha** (evite usar como parágrafo de resumo abaixo de gráficos). |
| `\metriccard[tam]{valor}{legenda}` | `[\LARGE]` (opcional) | Indicador numérico em destaque; use `[\Large]` para valores extensos (`p < 0,001`). |
| `\stepitem[cor]{num}{título}{desc}` | `[IFSPrimaria]` (opcional) | Etapas numeradas de metodologia ou cronograma (nunca use `IFSVermelho` em etapa neutra). |
| `\calloutitem{título}{desc}` | obrigatório | Cartão curto de leitura guiada ao lado de gráfico, captura ou diagrama (**2–3 itens**). |
| `\ifsbadge[variante]{texto}` | `[verde]` (`verde\|neutro\|aviso\|alerta`) | Chip inline semântico para matrizes **e slides principais** (combina texto + cor — WCAG 1.4.1). |
| `\ifsbadgebar[rótulo]{badges}` | `[ ]` (opcional) | Faixa centralizada e espaçada de badges (ex.: abaixo de gráficos ou fronteiras de escopo). |
| `\ifsvideobotoes[rótulo]{run_target}{web_url}` | `[Abrir vídeo local]` (opcional) | Botão local (`run:<arquivo>`) + botão online opcional (`https://`). |
| `\ifsconfigbibcompacta` / `\ifsprintbibcolunas` | — | Referências ABNT em **1 única página** com 2 colunas equilibradas antes do encerramento. |
| `\ifsnota[Tempo \| Origem]{kw}{tela}{comp}{nao_esq}{trans}` | `[ ]` (opcional) | Cartão de fala estruturado (invisível sem notas; cartão visual em `apresentacao-notas.pdf` e parseado em `roteiro-fala.md`). |
| `\ifsencerramentonota{...}` | obrigatório | Injeta `\ifsnota` **dentro** de `\ifsslideencerramento` (evita página extra fantasma em `secondscreen`). |
| `\slidefonte{texto}` | obrigatório em mídia/tabela | Origem rastreável exigida pelo `slides-check --strict` quando há `\includegraphics`. |
| `\ifsnavbutton{alvo}{rótulo}` | `hypertarget` | Botão discreto do slide principal para um backup (`B1..Bn`). |
| `\ifsreturnbutton{alvo}{rótulo}` | `hypertarget` | Botão de retorno do backup para o slide principal ou encerramento (`fim`). |
| `\ifstitulo`, `\ifsautor`, `\ifsorientador`, `\ifsdatadefesa`, `\ifshorariodefesa`, `\ifsmodalidadedefesa`, `\ifslocaldefesa`, `\ifslinkdefesa`, `\semodoprojeto{A}{B}`, `\semodofinal{X}` | — | Helpers de metadados carregados por `\carregarmetadadostcc` (evitam *hardcode*). |
| `\ifssectionframe` | — | Divisor automático de seção (opcional; geralmente omitido em defesas curtas de 15–20 min). |

**Tokens de cor principais (`DESIGN.md`):** `IFSFundo` (`#FAFBF9`), `IFSSuperficieBaixa` (`#F3F6F2`), `IFSSuperficie` (`#EBF3EB`), `IFSVerdeSuave` (`#E9F4E0`), `IFSGrafite` (`#161D19`), `IFSCinzaTexto` (`#414943`), `IFSVerde` (`#359830` — barras/filetes), `IFSPrimaria` (`#006E0C` — texto/números AA), `IFSVerdeProfundo` (`#005306` — AAA), `IFSVerdeClaro` (`#79DD6B`), `IFSBordaForte` (`#717973`), `IFSAviso` / `IFSAvisoSuave`, `IFSVermelho` / `IFSAlertaSuave`.

---

## Contrato Padrão de `\ifsnota` (5 Camadas — Parseado por `slides-roteiro`)

```latex
\ifsnota[Tempo: 80s | Origem: Cap. X — Seção]{%
  âncora 1; âncora 2; âncora 3%
}{%
  Onde apontar ou destacar primeiro.%
}{%
  \item Contexto, casos reais e justificativas de src/capitulos/ que NÃO estão no slide.%
  \item Segundo detalhe complementar curto e escaneável.%
}{%
  Números, termos ou ressalvas obrigatórias.%
}{%
  Frase-ponte natural para o próximo slide.%
}
```

*(Para o slide de encerramento, envolva `\ifsnota` com `\ifsencerramentonota{...}`. Lembre-se de escapar `\%` e `\_` e preferir `"cerca de"` a `~`. O formato legado `\note{[Tempo: ...] PALAVRAS-CHAVE: ...}` continua suportado para retrocompatibilidade.)*

### Painel de Controle de Espaçamento e Fontes das Notas (`\ifsnota*`)

Todas as dimensões e fontes da página de notas podem ser ajustadas no preâmbulo de `slides/apresentacao.tex` (após `\usepackage{tema-ifs}`) sem editar `tema-ifs.sty`:

| Variável | Padrão | Controla |
| :--- | :---: | :--- |
| `\ifsnotaheaderheight` / `\ifsnotaaccentheight` | `0.74cm` / `0.06cm` | Altura da barra escura `NOTAS DO ORADOR` e filete verde |
| `\ifsnotamarginx` / `\ifsnotacontenttop` | `0.65cm` / `0.24cm` | Margens laterais e folga abaixo do filete verde até o título |
| `\ifsnotatitletobar` / `\ifsnotabartonote` | `4pt` / `6pt` | Folga título → linha cinza e linha cinza → `Tempo \| Origem` |
| `\ifsnotametagap` / `\ifsnotakwlabelgap` / `\ifsnotakwgap` | `4pt` / `2pt` / `5pt` | Espaços em torno de `Tempo \| Origem` e badges de palavras-chave |
| `\ifsnotatelagap` / `\ifsnotacompgap` / `\ifsnotaalertgap` | `5pt` / `5pt` / `5pt` | Gaps após `Na tela:`, `Complemento:` e `Não esquecer:` |
| `\ifsnotacomplabelgap` / `\ifsnotacompitemsep` / `\ifsnotaboxpad` | `2pt` / `2pt` / `3.5pt` | Respiro entre rótulo/itens do complemento e padding das caixas |
| `\ifsnotafontheader` / `\ifsnotafonttitle` / `\ifsnotafontmeta` / `\ifsnotafontbody` | `\scriptsize\bfseries` / `\small\bfseries` / `\scriptsize\bfseries` / `\scriptsize` | Hierarquia tipográfica (troque `\ifsnotafontbody` para `\footnotesize` para testar corpo maior) |

---

## Os 9 Arquétipos Prontos (Snippets Copiáveis)

### 1. Tríade Argumentativa + Pergunta Norteadora
*Quando usar:* Slide de Problema, Lacuna e Proposta (ou 3 pilares conceituais).

```latex
\begin{frame}{Contextualização, Problema e Lacuna}
  \framesubtitle{Recorte do domínio em 1 linha}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.31\textwidth}
      \raggedright
      \begin{block}{Problema}
        Dor prática em até 18 palavras~\cite{chave}.
      \end{block}
    \end{column}
    \begin{column}{0.31\textwidth}
      \raggedright
      \begin{block}{Lacuna}
        O que a literatura ainda não testa de forma integrada.
      \end{block}
    \end{column}
    \begin{column}{0.31\textwidth}
      \raggedright
      \begin{exampleblock}{Este TCC}
        Abordagem adotada e critério objetivo de avaliação.
      \end{exampleblock}
    \end{column}
  \end{columns}
  \vspace{0.14cm}
  \keytakeaway[Pergunta norteadora]{Questão central e hipótese em até duas linhas.}
  \note{[Tempo: 75s | Origem: Cap. 1 e Cap. 2]
PALAVRAS-CHAVE: dor institucional; lacuna; pergunta e hipótese.
NA TELA: Percorrer as três colunas da esquerda para a direita e fechar na caixa verde.
COMPLEMENTO: Detalhes do problema e dos trabalhos correlatos que NÃO estão na tela.
NAO ESQUECER: Hipótese H1 e recorte avaliado.
TRANSICAO: "Para responder a essa pergunta, definimos objetivos e fronteiras."}
\end{frame}
```

### 2. Objetivo Geral + Etapas Operacionais + Fronteiras em Badges
*Quando usar:* Slide de Objetivos (geral + 3 a 4 macro-etapas + delimitação compacta).

```latex
\begin{frame}{Objetivos e delimitação do recorte}
  \framesubtitle{Alinhamento entre pergunta norteadora, entregas e fronteiras}
  \begin{block}{Objetivo Geral}
    Promessa verificável em uma frase objetiva.
  \end{block}
  \vspace{0.10cm}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.48\textwidth}
      \stepitem{1}{Mapear}{Fontes e requisitos do domínio.}
      \stepitem{2}{Projetar}{Protótipo ou instrumento.}
    \end{column}
    \begin{column}{0.48\textwidth}
      \stepitem{3}{Avaliar}{Experimento controlado e métricas.}
      \stepitem{4}{Analisar}{Comparação crítica e limitações.}
    \end{column}
  \end{columns}
  \vspace{0.08cm}
  \centering\scriptsize\textbf{Fronteiras:}\hspace{6pt}\ifsbadge[neutro]{Escopo A}\hspace{5pt}\ifsbadge[neutro]{Escopo B}\hspace{5pt}\ifsbadge[neutro]{Escopo C}
  \note{[Tempo: 60s | Origem: Cap. 1 — Objetivos e Delimitação]
PALAVRAS-CHAVE: objetivo geral; 4 macro-entregas; fronteiras explícitas.
NA TELA: Ligar o objetivo geral às 4 etapas e apontar rapidamente os selos de escopo.
COMPLEMENTO: Justificar por que os itens excluídos ficaram fora da avaliação.
NAO ESQUECER: Rastreabilidade entre objetivos específicos e resultados.
TRANSICAO: "Com esse recorte fechado, passo ao método."}
\end{frame}
```

### 3. Matriz Comparativa de Trabalhos Relacionados
*Quando usar:* Comparação objetiva (máx. **4–5 linhas × 4 critérios**; versões maiores vão para Backup `Bn`).

```latex
\begin{frame}{Trabalhos Relacionados — Comparação Objetiva}
  \hypertarget{b9}{}%
  \framesubtitle{Critérios verificáveis com rótulo textual e cor (WCAG 1.4.1)}
  \scriptsize
  \begin{tabularx}{\textwidth}{@{}>{\raggedright\arraybackslash}X cccc@{}}
    \toprule
    \textbf{Trabalho} & \textbf{Critério A} & \textbf{Critério B} & \textbf{Critério C} & \textbf{Avaliação} \\
    \midrule
    Autor A (2024) & \ifsbadge[verde]{Atende} & \ifsbadge[aviso]{Parcial} & \ifsbadge[neutro]{Não trata} & \ifsbadge[neutro]{Não trata} \\
    Autor B (2025) & \ifsbadge[verde]{Atende} & \ifsbadge[neutro]{Não trata} & \ifsbadge[aviso]{Parcial} & \ifsbadge[neutro]{Não trata} \\
    \textbf{Este TCC} & \ifsbadge[verde]{Atende} & \ifsbadge[verde]{Atende} & \ifsbadge[verde]{Atende} & \ifsbadge[verde]{Atende} \\
    \bottomrule
  \end{tabularx}
  \slidefonte{Elaborado pelo autor com base no Cap. 2.}
  \note{[Tempo: 60s | Origem: Cap. 2 — Trabalhos Relacionados]
PALAVRAS-CHAVE: evolução da literatura; lacuna de integração; avaliação empírica.
NA TELA: Comparar as últimas duas colunas até a linha Este TCC.
COMPLEMENTO: Citar números e métricas exatas dos correlatos lidos no Cap. 2.
NAO ESQUECER: Limitação específica de cada estudo mais próximo.
TRANSICAO: "Por isso adotamos o desenho experimental a seguir."}
\end{frame}
```

### 4. Delineamento Metodológico (`Controle vs. Proposta` + Etapas)
*Quando usar:* Explicar desenho experimental, amostra, métricas e fluxo de coleta.

```latex
\begin{frame}{Metodologia e Protocolo Experimental}
  \framesubtitle{Delineamento, comparação controle vs.\ intervenção e etapas}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.54\textwidth}
      \raggedright\footnotesize
      \begin{tabularx}{\linewidth}{@{}l >{\raggedright\arraybackslash}X >{\raggedright\arraybackslash}X@{}}
        \toprule
        & \textbf{Controle} & \textbf{Intervenção} \\
        \midrule
        Fator A & \ifsbadge[neutro]{Base} & \ifsbadge[verde]{Ativa} \\
        \bottomrule
      \end{tabularx}
      \slidefonte{Elaborado pelo autor (Cap. 3).}
    \end{column}
    \begin{column}{0.42\textwidth}
      \stepitem{1}{Preparação}{Amostra e critérios.}
      \stepitem{2}{Piloto}{Calibração do roteiro.}
      \stepitem{3}{Coleta}{Execução padronizada.}
    \end{column}
  \end{columns}
  \vspace{0.08cm}
  \caveatnote{\textbf{Controle:} parâmetros fixos, sessão limpa e \textit{tags} Git imutáveis.}
  \note{[Tempo: 95s | Origem: Cap. 3 — Metodologia]
PALAVRAS-CHAVE: desenho fatorial; separação infraestrutura vs. experimento; controles.
NA TELA: Matriz à esquerda e fluxo em 3 etapas à direita.
COMPLEMENTO: Detalhar tamanho da amostra, critérios de inclusão e testes estatísticos.
NAO ESQUECER: Unidade estatística independente.
TRANSICAO: "Para avaliar as saídas sem subjetividade, definimos a rubrica."}
\end{frame}
```

### 5. Arquitetura / Pipeline de Alto Nível
*Quando usar:* Mostrar entrada → processamento → saída (use `\includegraphics` vetorial ou TikZ de 3 nós).

```latex
\begin{frame}{Arquitetura da Solução}
  \framesubtitle{Visão de alto nível (poucos nós e fluxo legível)}
  \centering
  \includegraphics[width=0.92\textwidth,height=0.52\textheight,keepaspectratio]{diagramas/arquitetura.pdf}
  \slidefonte{Elaborado pelo autor (Cap. 4, Figura X).}
  \caveatnote{\textbf{Separação:} regras e validação ficam no servidor; decisão permanece humana.}
  \note{[Tempo: 85s | Origem: Cap. 4 — Desenvolvimento]
PALAVRAS-CHAVE: camadas; ferramentas; determinismo vs. LLM.
NA TELA: Percorrer entrada → mediação → fontes.
COMPLEMENTO: Nomear ferramentas, stack e justificar escolhas frente a alternativas (ex.: estruturado vs. vetorial).
NAO ESQUECER: Controle de contexto entre condições experimentais.
TRANSICAO: "Vejamos como o resultado aparece para o usuário."}
\end{frame}
```

### 6. Painel Quantitativo de Resultados
*Quando usar:* 2 ou 3 KPIs principais + tabela resumida (até 4–5 linhas).

```latex
\begin{frame}{Resultados — Visão Geral}
  \framesubtitle{Principais indicadores frente à linha de base}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.31\textwidth}\metriccard{94,2\%}{Precisão média\\(cenário proposto)}\end{column}
    \begin{column}{0.31\textwidth}\metriccard[\Large]{p < 0,01}{Significância\\(teste adotado)}\end{column}
    \begin{column}{0.31\textwidth}\metriccard{100\%}{Cenários\\reproduzidos}\end{column}
  \end{columns}
  \vspace{0.20cm}
  \centering\small
  \begin{tabular}{@{}lccc@{}}
    \toprule
    \textbf{Cenário} & \textbf{Métrica 1} & \textbf{Métrica 2} & \textbf{Métrica 3} \\
    \midrule
    Linha de base & 78,4 & 420 & 81,0 \\
    \textbf{Proposta} & \textbf{94,2} & \textbf{380} & \textbf{97,8} \\
    \bottomrule
  \end{tabular}
  \slidefonte{Cap. 5, Tabela X (valores exatos da monografia).}
  \note{[Tempo: 75s | Origem: Cap. 5 — Resultados]
PALAVRAS-CHAVE: magnitude do ganho; significância; comparação direta.
NA TELA: Cartões de destaque no topo e tabela resumida abaixo.
COMPLEMENTO: Explicar vitórias/derrotas/empates e contrastes que ficam no backup.
NAO ESQUECER: Teste estatístico e nível de significância ajustado.
TRANSICAO: "O próximo gráfico mostra por que esse ganho ocorre."}
\end{frame}
```

### 7. Evidência Visual (58% + Callouts **ou** Gráfico Amplo + Faixa de Badges)
*Quando usar:* Gráfico principal, curva, matriz de confusão ou captura de protótipo. **Evite** colocar parágrafos longos abaixo do gráfico — use `\calloutitem` ao lado ou uma faixa horizontal compacta de `\ifsbadge`.

```latex
\begin{frame}{Resultados — Análise Visual}
  \framesubtitle{Mensagem sustentada pelos dados em 1 linha}
  \centering
  \includegraphics[width=0.90\textwidth,height=0.58\textheight,keepaspectratio]{graficos/resultado.pdf}
  \par\vspace{6pt}
  \ifsbadge[verde]{Proposta: 86,8\%}\hspace{8pt}
  \ifsbadge[verde]{Controle normativo: 0\% erro}\hspace{8pt}
  \ifsbadge[alerta]{Sem norma: pico de risco}
  \slidefonte{Cap. 5, Figura Y.}
  \note{[Tempo: 85s | Origem: Cap. 5 — Resultados]
PALAVRAS-CHAVE: padrão central; contraste anômalo; causa observada.
NA TELA: Apontar primeiro a barra de referência, depois o desvio crítico e o resultado final.
COMPLEMENTO: Interpretar o mecanismo observado com casos concretos do Cap. 5.
NAO ESQUECER: Valores exatos das barras principais.
TRANSICAO: "Agora examinamos o efeito por subgrupo."}
\end{frame}
```

### 8. Adaptação TCC 1 (`\modotcc{projeto}`) — Protocolo & Cronograma
*Quando usar:* Quando `src/metadados.tex` estiver em `\modotcc{projeto}`, substitua slides de Resultados/Discussão por **Resultados Esperados** e **Cronograma de Execução**.

```latex
\begin{frame}{Cronograma e Próximas Entregas (TCC 2)}
  \framesubtitle{Sequência planejada de execução e validação}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.48\textwidth}
      \stepitem{1}{Mês 1–2}{Implementação e testes \ifsbadge[verde]{Em andamento}}
      \stepitem{2}{Mês 3}{Estudo piloto e ajustes \ifsbadge[neutro]{Planejado}}
    \end{column}
    \begin{column}{0.48\textwidth}
      \stepitem{3}{Mês 4}{Coleta experimental \ifsbadge[neutro]{Planejado}}
      \stepitem{4}{Mês 5}{Redação final e depósito \ifsbadge[neutro]{Planejado}}
    \end{column}
  \end{columns}
  \vspace{0.14cm}
  \keytakeaway[Critério de prontidão]{Defina o que comprova o cumprimento dos objetivos antes da defesa final.}
  \note{[Tempo: 60s | Origem: Cronograma TCC 1]
PALAVRAS-CHAVE: marcos; riscos; critério de prontidão.
NA TELA: Percorrer os meses em ordem.
COMPLEMENTO: Riscos de agenda e mitigação prevista.
NAO ESQUECER: Entregáveis obrigatórios antes da banca final.
TRANSICAO: "Encerro com os resultados esperados e referências."}
\end{frame}
```

### 9. Subprodutos Reutilizáveis, Barreiras e Impacto Institucional
*Quando usar:* Quando o percurso de pesquisa gerou ferramentas/artefatos paralelos e lições institucionais que **não devem ser confundidos com os resultados experimentais**.

```latex
\begin{frame}{Subprodutos abertos e barreiras institucionais}
  \framesubtitle{Artefatos fora da variável experimental e recomendações}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.48\textwidth}
      \begin{exampleblock}{Subprodutos (fora do experimento)}
        \begin{itemize}\footnotesize
          \item \textbf{\texttt{ferramenta-1}:} função em 1 linha.
          \item \textbf{\texttt{ferramenta-2}:} função em 1 linha.
        \end{itemize}
      \end{exampleblock}
    \end{column}
    \begin{column}{0.48\textwidth}
      \begin{alertblock}{Barreiras técnicas enfrentadas}
        \begin{itemize}\footnotesize
          \item Barreira 1 (objetiva e verificada).
          \item Barreira 2 (objetiva e verificada).
        \end{itemize}
      \end{alertblock}
    \end{column}
  \end{columns}
  \vspace{0.10cm}
  \keytakeaway[Chamada institucional]{Proposta construtiva em até 2 linhas para apoiar inovação discente.}
  \note{[Tempo: 75s | Origem: Cap. 4 e Cap. 6]
PALAVRAS-CHAVE: separação metodológica; subprodutos; barreiras; proposta institucional.
NA TELA: Coluna esquerda (extras do percurso) e coluna direita (gargalos técnicos).
COMPLEMENTO: Explicar que as métricas do experimento pertencem exclusivamente ao artefato avaliado e detalhar nuances técnicas das barreiras.
NAO ESQUECER: Tom construtivo e propositivo à instituição.
TRANSICAO: "Estas são as referências citadas; fico à disposição da banca."}
\end{frame}
```

---

## Regras de Escalonamento Flexível (Volume de Informação vs. Limite Máximo)

| Volume no TCC | Como ajustar o layout sem poluir | Quando fatiar / mover para Backup |
| :--- | :--- | :--- |
| **Pouca informação** (1–2 ideias/métricas) | Use **2 colunas** (`0.48 / 0.48`) ou `\metriccard[\LARGE]` centralizados com respiro amplo. | Não preencha espaço vazio com enfeites — espaço em branco melhora leitura. |
| **Média informação** (3 blocos ou tabela curta) | Use **3 colunas** (`0.31 / 0.31 / 0.31`) ou `58% / 38%` (`Evidência + Callouts`); `\footnotesize` no corpo. | Mantenha **35–65 palavras** no slide (detalhes vão para `COMPLEMENTO:` na `\note`). |
| **Muita informação** (> 5 linhas de tabela, 4+ critérios, logs, código) | No slide principal, mostre **apenas o recorte decisivo** com `\metriccard[\Large]`, faixa de `\ifsbadge` ou 3 `\calloutitem` + `\ifsnavbutton{bX}{Ver tabela completa}`. | Mova a tabela completa, hiperparâmetros, equações ou casos de borda para `\backupbegin` (`B1..Bn`), com `\ifsreturnbutton`. |
| **Texto numérico longo em cards** | Reduza o parâmetro opcional de `\metriccard[\Large]{...}{...}` ou `[\large]` e use `\\` para nivelar alturas dos 3 cards. | Se exigir mais de 2 linhas de explicação, transfira para `COMPLEMENTO:` na `\note`. |
| **Múltiplas figuras/capturas** | 1 figura legível por slide (ou 2 lado a lado em `0.48\textwidth` apenas para *Antes vs. Depois*). | Nunca coloque 3+ capturas de tela em um único slide. |
