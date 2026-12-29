# Catálogo de Layouts e Arquétipos — Slides Beamer 16:9 (`DESIGN.md`)

Este catálogo reúne os **8 arquétipos prontos** do tema [`slides/tema-ifs.sty`](../../../../slides/tema-ifs.sty), alinhados ao sistema de design unificado [`DESIGN.md`](../../../../DESIGN.md) (*Editorial Científico IFS* / Stitch `projects/8327597405199496143`).

> **Regra de ouro:** adapte o layout ao volume real de informação sem ultrapassar os **tetos máximos anti-poluição**. Quando um conteúdo exceder o limite, **sintetize no slide principal** e mova o detalhe completo para um `Backup Bn` ligado por `\ifsnavbutton`.

---

## Referência Rápida das Macros (`slides/tema-ifs.sty`)

| Macro | Parâmetros | Uso indicado |
| :--- | :--- | :--- |
| `\keytakeaway[rótulo]{texto}` | `[Síntese]` (opcional) | Protagonismo: *Pergunta Norteadora*, *Hipótese*, *Resposta Central* (máx. 2 linhas). |
| `\caveatnote{texto}` | obrigatório | Ressalva metodológica, reprodutibilidade ou nota discreta (máx. 2 linhas). |
| `\metriccard[tam]{valor}{legenda}` | `[\LARGE]` (opcional) | Indicador numérico em destaque; use `[\Large]` para valores extensos (`1,42×`, `p < 0,01`). |
| `\stepitem[cor]{num}{título}{desc}` | `[IFSPrimaria]` (opcional) | Etapas numeradas de metodologia ou cronograma (nunca use `IFSVermelho` em etapa neutra). |
| `\calloutitem{título}{desc}` | obrigatório | Cartão curto de leitura guiada ao lado de gráfico, captura ou diagrama (**2–3 itens**). |
| `\ifsbadge[variante]{texto}` | `[verde]` (`verde\|neutro\|aviso\|alerta`) | Chip inline semântico para matrizes comparativas (combina texto + cor — WCAG 1.4.1). |
| `\slidefonte{texto}` | obrigatório em mídia/tabela | Origem rastreável exigida pelo `slides-check --strict` quando há `\includegraphics`. |
| `\ifsnavbutton{alvo}{rótulo}` | `hypertarget` | Botão discreto do slide principal para um backup (`B1..Bn`). |
| `\ifsreturnbutton{alvo}{rótulo}` | `hypertarget` | Botão de retorno do backup para o slide principal ou encerramento (`fim`). |

**Tokens de cor principais (`DESIGN.md`):** `IFSFundo` (`#FAFBF9`), `IFSSuperficieBaixa` (`#F3F6F2`), `IFSSuperficie` (`#EBF3EB`), `IFSVerdeSuave` (`#E9F4E0`), `IFSGrafite` (`#161D19`), `IFSCinzaTexto` (`#414943`), `IFSVerde` (`#359830` — barras/filetes), `IFSPrimaria` (`#006E0C` — texto/números AA), `IFSVerdeProfundo` (`#005306` — AAA), `IFSVerdeClaro` (`#79DD6B`), `IFSBordaForte` (`#717973`), `IFSAviso` / `IFSAvisoSuave`, `IFSVermelho` / `IFSAlertaSuave`.

---

## Os 8 Arquétipos Prontos (Snippets Copiáveis)

### 1. Tríade Argumentativa + Pergunta Norteadora
*Quando usar:* Slide de Problema, Lacuna e Proposta (ou 3 pilares conceituais).

```latex
\begin{frame}{Contextualização, Problema e Lacuna}
  \framesubtitle{Qual o problema investigado e por que ele importa?}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.31\textwidth}
      \raggedright
      \begin{block}{Problema}
        Dor prática ou científica em até 35 palavras~\cite{chave}.
      \end{block}
    \end{column}
    \begin{column}{0.31\textwidth}
      \raggedright
      \begin{block}{Lacuna}
        O que a literatura ainda não resolve de modo satisfatório.
      \end{block}
    \end{column}
    \begin{column}{0.31\textwidth}
      \raggedright
      \begin{exampleblock}{Proposta deste TCC}
        Abordagem adotada e critério objetivo de avaliação.
      \end{exampleblock}
    \end{column}
  \end{columns}
  \vspace{0.20cm}
  \keytakeaway[Pergunta norteadora]{Questão central em até duas linhas.}
  \note{[Tempo: 90s | Origem: Cap. 1] ...}
\end{frame}
```

### 2. Objetivo Geral + Etapas Operacionais
*Quando usar:* Slide de Objetivos (geral + 3 a 4 específicos).

```latex
\begin{frame}{Objetivos da Pesquisa}
  \framesubtitle{Alinhamento entre pergunta norteadora, entregas e avaliação}
  \begin{block}{Objetivo Geral}
    Promessa verificável em uma frase objetiva.
  \end{block}
  \vspace{0.18cm}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.48\textwidth}
      \stepitem{1}{Mapear}{Estado da arte e requisitos do domínio.}
      \stepitem{2}{Projetar}{Artefato, protótipo ou protocolo.}
    \end{column}
    \begin{column}{0.48\textwidth}
      \stepitem{3}{Avaliar}{Experimento controlado e métricas.}
      \stepitem{4}{Analisar}{Comparação crítica e limitações.}
    \end{column}
  \end{columns}
  \note{[Tempo: 60s | Origem: Cap. 1 — Objetivos] ...}
\end{frame}
```

### 3. Matriz Comparativa de Trabalhos Relacionados
*Quando usar:* Comparação objetiva (máx. **4–5 linhas × 4 critérios**; versões maiores vão para Backup `Bn`).

```latex
\begin{frame}{Trabalhos Relacionados — Comparação Objetiva}
  \hypertarget{b3}{}%
  \framesubtitle{Critérios verificáveis com rótulo textual e cor (WCAG 1.4.1)}
  \scriptsize
  \begin{tabularx}{\textwidth}{@{}Lcccc@{}}
    \toprule
    \textbf{Trabalho} & \textbf{Critério A} & \textbf{Critério B} & \textbf{Critério C} & \textbf{Reprodutibilidade} \\
    \midrule
    Autor A (2024) & \ifsbadge[verde]{Atende} & \ifsbadge[aviso]{Parcial} & \ifsbadge[neutro]{Não trata} & \ifsbadge[neutro]{Não trata} \\
    Autor B (2025) & \ifsbadge[verde]{Atende} & \ifsbadge[neutro]{Não trata} & \ifsbadge[aviso]{Parcial} & \ifsbadge[aviso]{Parcial} \\
    \textbf{Este TCC} & \ifsbadge[verde]{Atende} & \ifsbadge[verde]{Atende} & \ifsbadge[verde]{Atende} & \ifsbadge[verde]{Atende} \\
    \bottomrule
  \end{tabularx}
  \slidefonte{Elaborado pelo autor com base no Cap. 2.}
  \note{[Tempo: 60s | Origem: Cap. 2 — Trabalhos Relacionados] ...}
\end{frame}
```

### 4. Delineamento Metodológico (`Controle vs. Proposta` + Etapas)
*Quando usar:* Explicar desenho experimental, amostra, métricas e fluxo de coleta.

```latex
\begin{frame}{Metodologia e Protocolo Experimental}
  \framesubtitle{Delineamento, comparação controle vs.\ intervenção e etapas}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.56\textwidth}
      \raggedright\footnotesize
      \begin{tabularx}{\linewidth}{@{}lLL@{}}
        \toprule
        \textbf{Fator} & \textbf{Controle} & \textbf{Intervenção} \\
        \midrule
        Amostra & $n$ casos & Mesmos $n$ casos \\
        Métricas & Eficácia, tempo & Eficácia, tempo \\
        \bottomrule
      \end{tabularx}
      \slidefonte{Elaborado pelo autor (Cap. 3).}
    \end{column}
    \begin{column}{0.40\textwidth}
      \stepitem{1}{Preparação}{Amostra e critérios.}
      \stepitem{2}{Piloto}{Calibração do roteiro.}
      \stepitem{3}{Coleta}{Execução padronizada.}
    \end{column}
  \end{columns}
  \vspace{0.10cm}
  \caveatnote{\textbf{Reprodutibilidade:} registre versões, parâmetros fixos e estado limpo entre execuções.}
  \note{[Tempo: 150s | Origem: Cap. 3 — Metodologia] ...}
\end{frame}
```

### 5. Arquitetura / Pipeline de Alto Nível
*Quando usar:* Mostrar entrada → processamento → saída (use `\includegraphics` vetorial do TCC sempre que já existir em `src/figuras/`).

```latex
\begin{frame}{Arquitetura da Solução}
  \framesubtitle{Visão de alto nível (poucos nós e fluxo legível)}
  \centering
  \includegraphics[width=0.92\textwidth,height=0.52\textheight,keepaspectratio]{diagramas/arquitetura.pdf}
  \slidefonte{Elaborado pelo autor (Cap. 4, Figura X).}
  \caveatnote{\textbf{Foco da avaliação:} destaque em uma linha qual componente responde à pergunta norteadora.}
  \note{[Tempo: 120s | Origem: Cap. 4 — Desenvolvimento] ...}
\end{frame}
```

### 6. Painel Quantitativo de Resultados
*Quando usar:* 2 ou 3 KPIs principais + tabela resumida (até 4–5 linhas).

```latex
\begin{frame}{Resultados — Visão Geral}
  \framesubtitle{Principais indicadores frente à linha de base}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.31\textwidth}\metriccard{94,2\%}{Precisão média}\end{column}
    \begin{column}{0.31\textwidth}\metriccard[\Large]{p < 0,01}{Significância\\(teste adotado)}\end{column}
    \begin{column}{0.31\textwidth}\metriccard{100\%}{Cenários reproduzidos}\end{column}
  \end{columns}
  \vspace{0.28cm}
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
  \note{[Tempo: 120s | Origem: Cap. 5 — Resultados] ...}
\end{frame}
```

### 7. Evidência Visual (58%) + Leitura Guiada (38%)
*Quando usar:* Gráfico principal, curva, matriz de confusão ou captura de protótipo onde a banca precisa ser guiada para o padrão relevante.

```latex
\begin{frame}{Resultados — Análise Visual}
  \framesubtitle{Título descritivo ou mensagem sustentada pelos dados}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.58\textwidth}
      \centering
      \includegraphics[width=\linewidth,height=0.54\textheight,keepaspectratio]{graficos/resultado.pdf}
      \slidefonte{Cap. 5, Figura Y.}
    \end{column}
    \begin{column}{0.38\textwidth}
      \calloutitem{Padrão principal}{Tendência mais relevante observada.}
      \vspace{0.08cm}
      \calloutitem{Trade-off}{Equilíbrio entre qualidade e custo/tempo.}
      \vspace{0.08cm}
      \calloutitem{Caso de borda}{Limite ou exceção registrada.}
    \end{column}
  \end{columns}
  \note{[Tempo: 120s | Origem: Cap. 5 — Resultados] ...}
\end{frame}
```

### 8. Adaptação TCC 1 (`\modotcc{projeto}`) — Protocolo & Cronograma
*Quando usar:* Quando `src/metadados.tex` estiver em `\modotcc{projeto}`, substitua slides de Resultados/Discussão por **Resultados Esperados** e **Cronograma de Execução**.

```latex
\begin{frame}{Cronograma e Próximas Entregas (TCC 2)}
  \framesubtitle{Sequência planejada de execução e validação}
  \begin{columns}[T, onlytextwidth]
    \begin{column}{0.48\textwidth}
      \stepitem{1}{Mês 1–2}{Implementação e testes unitários \ifsbadge[verde]{Em andamento}}
      \stepitem{2}{Mês 3}{Estudo piloto e ajuste de instrumentos \ifsbadge[neutro]{Planejado}}
    \end{column}
    \begin{column}{0.48\textwidth}
      \stepitem{3}{Mês 4}{Coleta experimental e análise \ifsbadge[neutro]{Planejado}}
      \stepitem{4}{Mês 5}{Redação final e depósito \ifsbadge[neutro]{Planejado}}
    \end{column}
  \end{columns}
  \vspace{0.18cm}
  \keytakeaway[Critério de prontidão]{Defina o que comprova o cumprimento dos objetivos antes da defesa final.}
  \note{[Tempo: 60s | Origem: Cronograma TCC 1] ...}
\end{frame}
```

---

## Regras de Escalonamento Flexível (Volume de Informação vs. Limite Máximo)

| Volume no TCC | Como ajustar o layout sem poluir | Quando fatiar / mover para Backup |
| :--- | :--- | :--- |
| **Pouca informação** (1–2 ideias/métricas) | Use **2 colunas** (`0.48 / 0.48`) ou `\metriccard[\LARGE]` centralizados com respiro amplo. | Não preencha espaço vazio com enfeites — espaço em branco melhora leitura. |
| **Média informação** (3 blocos ou tabela curta) | Use **3 colunas** (`0.31 / 0.31 / 0.31`) ou `58% / 38%` (`Evidência + Callouts`); `\footnotesize` no corpo. | Mantenha no máximo **35–40 palavras** por bloco e **~100 palavras** no slide. |
| **Muita informação** (> 5 linhas de tabela, 4+ critérios, logs, código) | No slide principal, mostre **apenas o recorte decisivo** com `\metriccard[\Large]` ou síntese em 3 `\calloutitem` + `\ifsnavbutton{bX}{Ver tabela completa}`. | Mova a tabela completa, hiperparâmetros, equações ou casos de borda para `\backupbegin` (`B1..Bn`), com `\ifsreturnbutton`. |
| **Texto numérico longo em cards** | Reduza o parâmetro opcional de `\metriccard[\Large]{...}{...}` ou `[\large]` (evita quebra feia em 2 linhas no valor). | Se exigir mais de 2 linhas de explicação, transfira para `\calloutitem`. |
| **Múltiplas figuras/capturas** | 1 figura legível por slide (ou 2 lado a lado em `0.48\textwidth` apenas para *Antes vs. Depois*). | Nunca coloque 3+ capturas de tela em um único slide. |
