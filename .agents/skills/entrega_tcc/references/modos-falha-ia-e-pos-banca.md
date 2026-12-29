# Auditoria dos 7 Modos de Falha em Pesquisa Assistida por IA e Matriz Pós-Banca

Este protocolo integra duas salvaguardas complementares ao fechamento do TCC (`entrega_tcc`):
1. **Parte A — Auditoria dos 7 Modos de Falha em Pesquisa Assistida por IA:** verificação humana efetiva pré-banca, inspirada na taxonomia empírica de *Lu et al. (Nature, 2026)* e alinhada diretamente à **Resolução CNE/CP nº 1/2026** ([síntese normativa](../../../../docs/normas/resolucao-cne-cp-1-2026-ia-educacao.md)).
2. **Parte B — Matriz de Rastreabilidade Pós-Banca e Revisões:** controle objetivo das correções da Ata (prazo de **1 semana** em aprovação com restrições, [IN nº 06/2024, Art. 19, V](../../../../docs/normas/in-06-2024-e-projeto-ifs.md)) e de revisões extensas do orientador.

> **Originalidade e licença:** protocolo 100% original em pt-BR sob licença MIT, adaptado à realidade do TCC no IFS e ao fluxo local com `make check`, `make check-refs` e `make diff --html`.

---

## Parte A — Os 7 Modos de Falha em Pesquisa Assistida por IA

### Por que auditar além das citações?
Falhas produzidas ou amplificadas por fluxos com IA são perigosas porque **têm aparência de trabalho competente**. Um resultado sem lastro bruto, um bug silencioso em um script de análise ou uma descrição metodológica ligeiramente diferente do código executado leem com a mesma fluência que um trabalho rigoroso.

A Declaração de Uso de IA (Resolução CNE/CP nº 1/2026) exige transparência e **verificação humana efetiva**. Esta auditoria torna cada risco visível antes do envio à banca.

### Detalhamento dos 7 Modos

#### Modo 1 — Bug de implementação ou análise passando por autorrevisão
- **O que é:** erro silencioso no código, consulta SQL, notebook ou planilha de análise (índice deslocado, divisão por zero mascarada, conversão de tipo, filtro errado, métrica trocada) que gera números plausíveis, porém incorretos.
- **Exemplo em TCC de TI:** script de avaliação descarta linhas com `NaN` de apenas um dos algoritmos comparados, inflando artificialmente a média desse método.
- **Perguntas de detecção:**
  - Todo número de resultado possui log, script, notebook ou planilha salva que o reproduz com `exit code 0` e sem avisos críticos?
  - Há ganhos suspeitamente redondos (ex.: exatamente `50%`, exatamente `2,0x`, variância `0,00` entre rodadas)?
  - Barras de erro ou intervalos de confiança variam de forma plausível entre condições?

#### Modo 2 — Citação alucinada ou atribuição distorcida
- **O que é:** referência inexistente, DOI apontando para outro artigo, metadados incorretos (ano/autor/veículo), obra retratada ou **atribuição falsa** (citar um artigo real para sustentar algo que ele não afirma).
- **Verificação em 2 camadas:**
  1. **Camada determinística:** rodar `.\make.bat check --strict` (chaves órfãs e ABNT NBR 10520:2023) e `.\make.bat check-refs --strict` (existência real, correspondência título/autor/ano e retratações via CrossRef/OpenAlex/DataCite/arXiv).
  2. **Camada semântica (humana):** para as afirmações centrais da tese e dos trabalhos relacionados, conferir diretamente no PDF/texto da fonte primária se o trecho citado sustenta a afirmação feita.

#### Modo 3 — Resultado experimental alucinado ou sem lastro bruto
- **O que é:** o texto afirma *"redução de 18%"*, *"foram executadas 5 rodadas"* ou apresenta uma tabela consolidada que não corresponde a nenhuma execução real salva.
- **Perguntas de detecção:**
  - Cada afirmação percentual (`+X%`, `-Y%`, `Z vezes mais rápido`) pode ser recalculada a partir de dados brutos (CSV/JSON/planilha/log) acessíveis?
  - As tabelas e figuras do capítulo batem exatamente com os arquivos exportados?
  - O número de execuções, participantes, cenários ou testes descritos corresponde aos registros reais salvos?

#### Modo 4 — Dependência de atalho (*shortcut reliance*) ou viés de avaliação
- **O que é:** o resultado é real, mas foi obtido por um caminho espúrio (vazamento entre treino e teste, *baseline* excessivamente fraco, cenário trivial, regra fixa disfarçada de generalização) em vez do mecanismo proposto.
- **Perguntas de detecção:**
  - Há algum teste ou ablação que descarte o atalho mais óbvio?
  - O *baseline* usado na comparação é forte o suficiente para exigir de fato a solução proposta?
  - A divisão treino/validação/teste (ou seleção de casos) evita vazamento temporal ou de informação?
- **Nota:** se houver dúvida na pré-auditoria, sinalize com destaque para preparar justificativa/ablação; no fechamento final pré-banca, o Modo 4 bloqueia igualmente os demais.

#### Modo 5 — Bug reempacotado como "achado surpreendente"
- **O que é:** um erro de implementação gera um comportamento estranho e, na hora de redigir a Discussão com apoio de IA, esse comportamento é narrado como descoberta inovadora (*"surpreendentemente, o método simples superou..."*).
- **Perguntas de detecção:**
  - Procure no texto ocorrências de *"surpreendentemente"*, *"inesperadamente"*, *"contrariando a hipótese"* ou *"de forma contra-intuitiva"*.
  - Para cada ocorrência, existe base teórica que explique o fenômeno — ou o resultado foi reproduzido do zero em ambiente limpo?
  - O efeito apareceu logo na primeira tentativa (alto risco) ou após validação controlada?

#### Modo 6 — Fabricação ou deriva metodológica
- **O que é:** o capítulo de Metodologia descreve procedimentos, hiperparâmetros, versões de biblioteca, critérios de inclusão ou etapas de pré-processamento que **não** correspondem ao que foi realmente executado.
- **Perguntas de detecção:**
  - Cada número e parâmetro em `src/capitulos/03-metodologia.tex` (versões, amostra, janela temporal, splits, taxas, timeouts) bate com o arquivo de configuração/código real?
  - Alguma etapa descrita no passado não pode ser localizada no repositório ou nos registros de coleta?
  - Em TCC 2 (`\modotcc{final}`), verbos no futuro remanescentes do TCC 1 foram revisados sem inventar etapas não executadas?

#### Modo 7 — Aprisionamento inicial (*frame-lock*)
- **O que é:** uma escolha precoce e frágil (pergunta de pesquisa mal recortada, método inadequado ou arquitetura equivocada) que o texto inteiro tenta justificar mesmo depois de os dados mostrarem que outra formulação seria melhor.
- **Perguntas de detecção:**
  - Se o autor recomeçasse sabendo o que sabe hoje, manteria a mesma pergunta de pesquisa e estratégia de avaliação?
  - A Discussão usa expressões como *"em retrospectiva"* ou *"percebeu-se posteriormente"* sem incorporar o ajuste ou explicitar claramente a limitação?
  - A contribuição real do trabalho é melhor explicada pelo recorte escolhido ou *apesar* dele?

### Estados de Avaliação (Fechados)

Cada um dos 7 modos recebe **exatamente um** dos quatro estados:

| Estado | Significado |
| :--- | :--- |
| **`CONFORME`** | Há evidência concreta verificada pelo autor afastando o modo de falha. |
| **`SUSPEITO`** | Pelo menos uma pergunta de detecção levantou sinal de risco real que precisa de correção ou esclarecimento. |
| **`EVIDENCIA_INSUFICIENTE`** | Não foi possível confirmar nem descartar (ex.: log/planilha/PDF ainda não conferido pelo autor). |
| **`NAO_APLICAVEL`** | Permitido **somente para Modos 1, 3, 5 e 6** em TCCs puramente teóricos/bibliográficos sem código, experimentos ou análise de dados próprios. |

> **Trava de contradição para `NAO_APLICAVEL`:** se o TCC contiver experimentos, desenvolvimento avaliado, benchmarks, questionários ou análises quantitativas próprias apresentadas como executadas pelo autor, **nenhum** dos quatro modos (1, 3, 5, 6) pode ser marcado como `NAO_APLICAVEL` — os Modos 3 e 6 sobem automaticamente para `SUSPEITO` até que haja evidência.

### Condição de Bloqueio Pré-Banca e Resolução pelo Autor
- A pré-auditoria recomenda **não liberar o envio final à banca** enquanto houver:
  - qualquer modo em **`SUSPEITO`**, ou
  - qualquer dos Modos **1, 3, 5 ou 6** em **`EVIDENCIA_INSUFICIENTE`**.
- *(Modos 2, 4 e 7 em `EVIDENCIA_INSUFICIENTE` geram aviso de revisão; no fechamento final, qualquer `SUSPEITO` bloqueia.)*
- **Três opções legítimas do autor diante de um alerta:**
  1. **Corrigir e reauditar** o texto/código/referência e rodar novamente a checagem.
  2. **Anexar ou conferir a evidência faltante** (log, CSV, PDF primário, configuração) passando o status para `CONFORME`.
  3. **Justificar explicitamente (`JUSTIFICADO_PELO_AUTOR`)** por que se trata de falso positivo ou limitação assumida, registrando a razão para transparência.

### Registro de Verificação Humana (Tabela Pronta)

```markdown
| Modo | Descrição curta | Estado | Evidência verificada / Referência do log | Observação do autor |
| :---: | :--- | :--- | :--- | :--- |
| M1 | Bugs silenciosos em análise/código | CONFORME / SUSPEITO / EVIDENCIA_INSUFICIENTE / NAO_APLICAVEL | | |
| M2 | Citações e atribuições (`check-refs` + leitura) | | | |
| M3 | Resultados com lastro bruto | | | |
| M4 | Atalhos / viés de avaliação | | | |
| M5 | Bug reempacotado como "surpresa" | | | |
| M6 | Aderência da Metodologia ao executado | | | |
| M7 | Recorte / *frame-lock* | | | |
```

---

## Parte B — Matriz de Rastreabilidade Pós-Banca e Revisões

Use esta matriz após receber a **Ata da Banca Examinadora** (Apêndices 4/5 da IN nº 06/2024 — prazo regulamentar de **1 semana** em aprovação com restrições, Art. 19, V) ou um bloco extenso de revisões do orientador.

### 1. Separação entre Obrigatoriedade e Triagem do Autor

Nunca misture o que a banca exigiu com a decisão do autor — e **o agente jamais infere a triagem sozinho**:

- **Obrigatoriedade (definida pela Ata/orientador):**
  - `obrigatorio`: exigência vinculada à aprovação com restrições;
  - `recomendado`: melhoria relevante sugerida pela banca/orientador;
  - `opcional`: sugestão de polimento ou consideração futura.
- **Triagem explícita do autor:**
  - `atender`: será incorporada ao manuscrito ou à resposta formal;
  - `justificar-e-manter`: o autor discorda tecnicamente ou opta por manter a escolha original com justificativa fundamentada (alinhada ao orientador);
  - `fora-do-escopo`: será registrada como trabalho futuro / limitação sem expandir o escopo do TCC.

### 2. Tipo de Compromisso (*Commitment Ledger*)

Classifique cada item a ser atendido conforme o tipo de evidência esperada:
- **Alteração no manuscrito:** `novo_trecho`, `tabela_figura`, `citacao`, `ajuste_texto`, `metodologia_discussao` → exige evidência verificável no `.tex` / diff.
- **Apenas esclarecimento:** `apenas_esclarecimento` → não exige mudança no corpo do TCC; é verificado na carta-resposta / devolutiva formal ao orientador ou banca.

### 3. Princípio "Evidência antes da Persuasão"

Ao conferir se cada item da matriz foi realmente concluído antes do depósito no RIFS:
1. **Leia primeiro o diff e o arquivo `.tex` real** (ex.: `.\make.bat diff --html` + inspeção do trecho alterado em `src/capitulos/`).
2. **Atribua o veredito somente pela evidência encontrada no manuscrito.**
3. **Somente depois** leia a justificativa/explicação escrita pelo autor para verificar consistência ou localizar um trecho que tenha passado despercebido.

> Nunca marque um item como `ATENDIDO` apenas porque o autor (ou a carta-resposta) afirmou que foi corrigido.

### 4. Estados de Verificação (6 Vereditos Fechados)

| Veredito | Significado |
| :--- | :--- |
| **`ATENDIDO`** | A evidência real no `.tex`/diff (ou na resposta formal, para `apenas_esclarecimento`) satisfaz integralmente o pedido. |
| **`PARCIAL`** | Houve ajuste genuíno, mas resta parte pendente. **Obrigatório** informar a `lacuna_residual` e classificar o que falta (`obrigatorio`/`recomendado`/`opcional`). |
| **`NAO_ATENDIDO`** | Nenhuma mudança correspondente ou justificativa aplicável foi encontrada. |
| **`PIOROU_REGRESSAO`** | A edição degradou o trecho ou introduziu erro novo (numérico, lógico, de citação ou compilação). |
| **`JUSTIFICADO_POR_REPLICA`** | Pedido não aplicado no texto mediante justificativa técnica aceita/ancorada em evidência (e alinhada ao orientador). |
| **`NAO_VERIFICAVEL`** | Falta arquivo, dado ou acesso necessário para confirmar (falha fechada: nunca assuma aprovação). |

### 5. Guarda de Escopo (*Goalpost Guard*)

Durante a conferência pós-banca, caso surja um problema **novo** que não estava na Ata:
- **`regressao`** (introduzido pela própria edição de correção) → **deve ser corrigido** antes do depósito final.
- **`preexistente`** (já estava no PDF entregue à banca e não foi pedido na Ata) → apenas anotar como observação ou trabalho futuro, sem reabrir indefinidamente o escopo da aprovação.

### 6. Modelo de Matriz (Salvar em `docs/banca/privado/matriz-pos-banca.md`)

```markdown
# Matriz de Rastreabilidade Pós-Banca

- **Data da defesa:** DD/MM/AAAA
- **Prazo das correções (IN nº 06/2024, Art. 19, V):** DD/MM/AAAA
- **Relatório visual de diff:** `src/build/diff.html` (`.\make.bat diff --html`)

| ID | Origem (Avaliador / Ata) | Pedido resumido | Obrigatoriedade | Tipo de compromisso | Triagem do autor | Arquivo / Seção alterada | Veredito | Lacuna residual / Evidência |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| B-01 | Avaliador 1 / Ata item 1 | | obrigatorio | ajuste_texto | atender | `03-metodologia.tex` | ATENDIDO | |
| B-02 | Avaliador 2 / Ata item 3 | | recomendado | tabela_figura | justificar-e-manter | — | JUSTIFICADO_POR_REPLICA | |
| B-03 | Orientador | | opcional | apenas_esclarecimento | fora-do-escopo | — | — | Registrado em trabalhos futuros |
```
