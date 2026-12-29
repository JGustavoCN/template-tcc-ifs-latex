# Diagnóstico de Qualidade de Escrita Acadêmica (pt-BR) e Calibração de Voz

Este guia oferece um conjunto completo de diagnósticos contextuais para elevar a **clareza, precisão, fluidez e rigor terminológico** de textos acadêmicos em Ciência da Computação, Sistemas de Informação e áreas correlatas em Português do Brasil (pt-BR).

> **Limite de design obrigatório:** este diagnóstico melhora a qualidade real da prosa acadêmica. Ele **NÃO é um "humanizador"** nem uma ferramenta para burlar detectores de IA (conforme o **Art. 41, X da [Resolução CNE/CP nº 1/2026](../../../../docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md)**, é vedada sanção baseada exclusivamente em detectores automatizados). As verificações abaixo são **prompts consultivos de julgamento** — nunca banimentos absolutos, cotas numéricas ou justificativa para enfraquecer evidências, limites de extensão ou citações.

---

## Hierarquia de Prioridade

Em qualquer conflito editorial, respeite esta ordem:
1. Normas da ABNT, [IN nº 06/2024 do IFS](../../../../docs/normas/in-06-2024-e-projeto-ifs.md) e exigências do orientador/banca.
2. Convenções técnicas de Computação / Sistemas de Informação e exatidão das citações/dados.
3. Voz autoral do estudante (ver Seção F).
4. Heurísticas deste diagnóstico.

---

## A. Vocabulário Inflado, Vago ou Clichês Frequentes em pt-BR

Os termos abaixo não são proibidos. Ao encontrá-los, pergunte: **"esta é realmente a palavra mais precisa e verificável aqui?"** Se a resposta for sim, mantenha.

| Termo / Expressão em Alerta | Por que merece revisão | Alternativas mais precisas (conforme contexto) |
| :--- | :--- | :--- |
| `mergulhar em` / `aprofundar-se em` | Metáfora informal ou gasta | examinar, investigar, analisar, detalhar |
| `tapeçaria` / `mosaico` | Metáfora literária para complexidade | conjunto, rede, interação, arquitetura, estrutura |
| `panorama` / `cenário` (vago) | Abstrato quando não especifica o recorte | contexto, domínio, estado atual, mercado, literatura |
| `pivotal` / `crucial` | Inflação retórica de importância | essencial, necessário, central, determinante |
| `fomentar` | Verbo vago, comum em texto institucional | promover, incentivar, estimular, viabilizar |
| `alavancar` | Jargão corporativo | utilizar, empregar, aplicar, apoiar-se em |
| `testemunho de` / `prova cabal` | Exagero argumentativo | evidência, indicador, indício, resultado |
| `navegar por` (figurado) | Vago fora do sentido literal | lidar com, tratar, gerenciar, percorrer |
| `âmbito` / `reino` (repetitivo) | Formalidade vazia | área, domínio, campo, escopo |
| `embarcar em` | Tom jornalístico/literário | iniciar, conduzir, empreender, executar |
| `sublinhar` / `ressaltar` (em excesso) | Enfatiza tudo ao mesmo tempo | destacar, apontar, indicar, reforçar (ou afirmar direto) |
| `multifacetado` | Alegação genérica de complexidade | variado, diverso, em múltiplas camadas, composto |
| `nuanciado` / `com nuances` | Frequentemente vazio sem exemplificar | detalhado, gradual, específico, condicionado |
| `abrangente` / `exaustivo` | Raramente justificável sem critério | amplo, sistemático, detalhado, extenso |
| `robusto` (sem métrica) | Elogio vago em engenharia | confiável, resiliente, tolerante a falhas, estável *(com métrica)* |
| `intrincado` | Mesmo problema de *multifacetado* | complexo, elaborado, interdependente |
| `pedra angular` | Clichê metafórico | base, fundamento, elemento central |
| `paradigma` (fora de contexto) | Uso inflado para qualquer ferramenta | modelo, abordagem, padrão, arquitetura |
| `sinergia` | Jargão gerencial | interação, combinação, efeito conjunto, integração |
| `holístico` | Vago sem definir as dimensões | integrado, sistêmico, multidimensional |
| `agilizar` / `otimizar` (sem número) | Promessa não mensurada | reduzir o tempo de, simplificar, diminuir o custo de |
| `de ponta` / `disruptivo` / `revolucionário` | Tom promocional/publicitário | recente, atual, estado da arte, inovador *(com critério)* |
| `exibir` / `ostentar` / `evidenciar` (em excesso) | Registro inadequado ou repetitivo | apresentar, mostrar, registrar, indicar |
| `efetivamente` / `substancialmente` | Intensificadores sem lastro quantitativo | substituir pelo valor/magnitude real ou remover |
| `em consonância com` (repetitivo) | Rebuscamento desnecessário | conforme, segundo, alinhado a |

### Regra de Exceção Disciplinar
Quando o termo for **terminologia técnica consolidada** da área, ele é legítimo e deve ser mantido:
- *estimador robusto* / *regressão robusta* (Estatística) → **manter**;
- *paradigma orientado a objetos* / *paradigma funcional* (Computação) → **manter**;
- *navegação entre telas* / *navegação de rotas* (IHC/Web) → **manter**;
- *cenário de teste* (Engenharia de Software) → **manter**;
- citações diretas mantêm exatamente a redação original da fonte.

---

## B. Padrões de Pontuação e Ritmo Gráfico

### Travessões (`---` e `--`)
- **Regra do template:** no corpo do texto, **não use travessões** para isolar incisos explicativos (conforme `academic_writing_style/SKILL.md`). Use parênteses `(...)`, vírgulas ou divida o período em duas frases diretas. *(Exceção: citações diretas preservam a pontuação da fonte e intervalos numéricos em tabelas/campos BibTeX usam `--` como `pages = {45--60}`.)*

### Ponto e vírgula (`;`)
- **Cheque:** as orações ligadas têm relação estreita e leitura fluida?
- **Ajuste sugerido:** quando um período acumula três ou mais cláusulas pesadas, um ponto final melhora a clareza científica.

### Sequências de Dois-Pontos + Lista (`:`)
- **Cheque:** listas com marcadores ajudam a comparar itens, requisitos ou procedimentos, ou estão fragmentando um argumento que ficaria mais claro em prosa?
- **Ajuste sugerido:** integre listas curtas e narrativas em parágrafos coesos; reserve listas/quadros para enumerações realmente comparáveis (requisitos, etapas, critérios).

---

## C. Aberturas de Enchimento (*Throat-Clearing*) e Metacomentários

Revise frases que adiam o sujeito real ou anunciam o que o parágrafo fará em vez de já executá-lo:

| Expressão de Abertura | Revisão Sugerida |
| :--- | :--- |
| *"No âmbito da..."* | Corte ou substitua pela área específica (*"Em Engenharia de Software..."*). |
| *"É importante ressaltar que..."* | Corte e declare o fato diretamente. |
| *"Vale mencionar que..."* / *"Cabe destacar que..."* | Corte; se é relevante, o próprio conteúdo demonstra. |
| *"No cenário atual em rápida evolução..."* | Clichê temporal sem informação; comece pelo problema concreto. |
| *"Isto serve como testemunho de..."* | Troque por *"Isso indica..."* ou apresente diretamente a evidência. |
| *"Não é preciso dizer que..."* | Se é óbvio, remova; se não é, justifique. |
| *"A fim de..."* | Prefira *"Para..."* (mais direto e econômico). |
| *"Deve-se notar que..."* | Corte e afirme diretamente. |
| *"De fato,..."* / *"Na verdade,..."* | Em geral dispensáveis na prosa técnica. |
| *"No que tange a..."* / *"No que se refere a..."* | Use *"Quanto a..."*, *"Sobre..."* ou torne o termo sujeito. |
| *"Em última análise,..."* | Corte ou use conector lógico preciso (*"Portanto,"*, *"Assim,"*). |
| *"Dito isso,..."* / *"Posto isto,..."* | Use *"Contudo,"* / *"Entretanto,"* se houver contraste real. |

### Metacomentários Vazios (e Exceção do *Roadmap*)
Evite anúncios redundantes no meio do texto:
- *"Esta seção irá discutir os resultados..."* → apresente os resultados diretamente.
- *"O parágrafo a seguir examina..."* → examine diretamente.
- *"Voltemos agora nossa atenção para..."* → inicie o novo tópico diretamente.

**Exceção legítima:** o parágrafo final da Introdução apresentando a organização dos capítulos (*"O Capítulo 2 apresenta o referencial teórico; o Capítulo 3 descreve os procedimentos metodológicos..."*) é convenção acadêmica e deve ser preservado.

---

## D. Diagnóstico Estrutural (6 Padrões de Texto Artificial ou Fraco)

### 1. Compulsão pela Regra de Três
- **Sintoma:** todo argumento tem exatamente 3 subpontos, toda lista tem exatamente 3 itens, todo benefício vem em trio.
- **Diagnóstico:** problemas reais nem sempre se dividem em três. Dois argumentos sólidos ou quatro critérios técnicos bem definidos são superiores a três itens esticados.

### 2. Extensão e Função dos Parágrafos (*Paragraphs That Do No Work*)
- **Sintoma:** parágrafos inchados (> 200–250 palavras) ou parágrafos decorativos que apenas repetem a seção anterior sem acrescentar evidência, raciocínio ou síntese.
- **Teste prático:** pergunte a cada parágrafo *"qual trabalho argumentativo este bloco executa?"* (introduz dado? explica mecanismo? contrasta trabalho relacionado? delimita limitação? sintetiza seção?). Se não houver função clara, funda-o ao parágrafo vizinho ou corte-o. *(Ver também [`guia-controle-extensao-sintese-lakatos-severino.md`](../../../../docs/guias/guia-controle-extensao-sintese-lakatos-severino.md).)*

### 3. Relações Lógicas Não Declaradas
- **Sintoma:** parágrafos ou frases justapostos em sequência (*"Autor A fez X. Autor B fez Y. Este trabalho faz Z."*) sem declarar **como** se relacionam.
- **Correção:** explicite o nexo lógico — *contraste*, *extensão*, *qualificação*, *causa*, *restrição* ou *lacuna* (ex.: *"Enquanto A prioriza latência em memória, B reduz consumo de disco, mas ambos omitem..."*).

### 4. Ciclagem Artificial de Sinônimos
- **Sintoma:** trocar o nome do mesmo conceito técnico a cada frase apenas para evitar repetição (*"alunos"* → *"discentes"* → *"aprendizes"* → *"participantes"* → *"sujeitos"* no mesmo parágrafo).
- **Correção:** em escrita científica, **consistência terminológica é virtude**. Use sempre o mesmo termo para o mesmo construto e reserve termos distintos apenas quando designarem coisas diferentes.

### 5. Excesso de Contrastes Binários
- **Sintoma:** repetição mecânica da fórmula *"não apenas X, mas também Y"* ou criação de falsas dicotomias para dar peso dramático à frase.
- **Correção:** mantenha contrastes apenas quando houver oposição real sustentada por dados; caso contrário, enuncie a relação de forma direta.

### 6. Estrutura Espelhada Mecânica
- **Sintoma:** todas as subseções repetem o exato mesmo molde (*frase-tópico → 3 evidências → frase de fecho*).
- **Correção:** deixe a forma seguir a função. Metodologia pode ser procedural; Resultados, tabular e direta; Discussão, analítica e comparativa. Preserve paralelismo somente quando ajudar a comparar itens equivalentes (ex.: critérios de Trabalhos Relacionados).

---

## E. Ritmo Frasal e Adequação por Seção do TCC

Varie o comprimento das frases de acordo com a ideia, sem forçar alternância artificial:
- **Resumo e Abstract:** períodos curtos, informativos e completos (contexto, objetivo, método, principal resultado e conclusão — ver [`guia-resumo-lakatos-severino.md`](../../../../docs/guias/guia-resumo-lakatos-severino.md)).
- **Referencial e Trabalhos Relacionados:** clareza conceitual e síntese comparativa crítica (ver [`guia-referencial-teorico.md`](../../../../docs/guias/guia-referencial-teorico.md) e [`guia-secao-trabalhos-relacionados.md`](../../../../docs/guias/guia-secao-trabalhos-relacionados.md)).
- **Metodologia:** voz precisa e reproduzível (futuro no TCC 1; passado no TCC 2 — ver [`guia-metodologia-lakatos-severino.md`](../../../../docs/guias/guia-metodologia-lakatos-severino.md)).
- **Resultados:** frases objetivas ancoradas em números, tabelas, quadros e figuras (ver [`guia-resultados-discussao-lakatos-severino.md`](../../../../docs/guias/guia-resultados-discussao-lakatos-severino.md)).
- **Conclusão:** tom sóbrio, sem introduzir dados inéditos e declarando limitações reais (ver [`guia-conclusao-lakatos-severino.md`](../../../../docs/guias/guia-conclusao-lakatos-severino.md)).

---

## F. Calibração Opcional de Voz Autoral

Quando o(a) estudante desejar que sugestões de revisão preservem ao máximo seu estilo próprio, peça **2 ou 3 amostras reais escritas pelo próprio autor** (ex.: seções já prontas do TCC 1, artigo anterior ou relatório técnico) e observe apenas:

1. **Ritmo e extensão média de período** (mais conciso vs. mais explicativo).
2. **Preferência de voz** (impessoal *"observa-se"* vs. sujeito inanimado *"os dados indicam"*).
3. **Conectivos e transições habituais** (evitar impor conectivos estranhos ao repertório do autor).
4. **Forma de integrar citações** (mais narrativa com `\citeonline{}` vs. mais parentética com `\cite{}`).

> **Regra de segurança:** a calibração é um guia **suave**. Se uma preferência pessoal conflitar com ABNT, clareza técnica ou precisão metodológica (ex.: uso de 1ª pessoa não aceito pelo orientador ou travessões no texto), prevalece a norma acadêmica do curso.
