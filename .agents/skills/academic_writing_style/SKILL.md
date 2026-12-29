---
name: Estilo de Redação Acadêmica (TCC de Tecnologia)
description: Diretrizes de tom, pontuação, vocabulário e clareza metodológica para redação de TCC em Bacharelado em Sistemas de Informação e Computação.
---

# Estilo de Redação Acadêmica (TCC de Tecnologia)

## Objective

Garantir que a redação do TCC seja clara, objetiva, moderna e direta, alinhada aos padrões de publicações científicas da área de Computação e Sistemas de Informação, evitando vícios de linguagem, travessões excessivos, orações empilhadas e linguagem rebuscada/arcaica.

## Diretrizes de Escrita

### 1. Pontuação e Uso de Travessões
- 🚫 **Proibido usar travessões (`---` ou `--`)** no corpo do texto para isolar incisos, explicações ou parênteses informais.
- ✅ **Prefira:** usar parênteses `(...)`, vírgulas ou reestruturar o período em duas frases separadas.
- **Exemplo de correção:**
  - *Incorreto:* `requerimentos acadêmicos --- especificamente Trancamento e Proficiência --- em comparação`
  - *Correto:* `requerimentos acadêmicos (especificamente Trancamento e Proficiência) em comparação`

### 2. Estrutura Sintática e Fluidez (Evitar Orações Empilhadas)
- Evite frases muito longas com 4 ou mais orações subordinadas encadeadas por vírgulas.
- Mantenha os períodos curtos e na ordem direta: **Sujeito + Verbo + Complemento**.
- Quebre parágrafos densos em frases conclusivas independentes.

### 3. Vocabulário e Tom Técnico-Científico
- Evite palavras pedantes, arcaicas ou floreios literários que prejudiquem a fluidez da leitura.
- **Tabela de Substituições Recomendadas:**
  | Termo Rebuscado / Pouco Usual | Substituição Técnica Recomendada |
  | :--- | :--- |
  | `tece as considerações finais` | `apresenta as considerações finais` |
  | `Hipotetiza-se que` | `A hipótese desta pesquisa é que` / `Pressupõe-se que` |
  | `insumos empíricos` | `dados empíricos` / `evidências empíricas` |
  | `afasta qualquer viés` | `reduz a ocorrência de viés` |
  | `percurso metodológico` | `procedimentos metodológicos` |
  | `Não obstante` | `Ainda assim` / `Apesar disso` |
  | `visando à` | `para a` / `com o intuito de` |

### 4. Rigor Metodológico e Clareza sobre Dados e Experimentos
- **Distinção de Dados de Usuários:** Sempre explicitar a diferença entre:
  - *Autoexperimentação (Validação Técnica):* uso das credenciais do autor em ambiente de desenvolvimento apenas para verificar a conectividade de rotas da API institucional ou externa.
  - *Experimento Científico (Avaliação Quantitativa):* uso exclusivo de um *dataset* de arquétipos/personas fictícias (*mockados*) para garantir a LGPD, a reprodutibilidade e a isenção do teste.
- **Status das Simulações:** Deixar cristalino no texto o momento de execução dos testes (distinguindo o que foi testado preliminarmente no TCC I do que será executado sistematicamente no TCC II).

### 5. Diagnóstico de Qualidade de Escrita (pt-BR) e Calibração de Voz Autoral
Antes de revisões estilísticas extensas ou de encerrar um capítulo, consulte o protocolo completo em [`references/diagnostico-escrita-academica.md`](./references/diagnostico-escrita-academica.md), que cobre:
- **Vocabulário inflado, vago ou clichês** (com regra de exceção para terminologia técnica consolidada da Computação/SI);
- **Pontuação, aberturas de enchimento (*throat-clearing*) e metacomentários vazios** (preservando o parágrafo de organização estrutural da Introdução);
- **6 padrões estruturais críticos:** compulsão pela regra de três, parágrafos inchados ou sem função argumentativa, relações lógicas não declaradas, ciclagem artificial de sinônimos, excesso de contrastes binários e estrutura espelhada mecânica;
- **Ritmo frasal por seção** e **calibração opcional da voz autoral** a partir de 2–3 textos anteriores do estudante.

> **Fronteira obrigatória:** este diagnóstico busca precisão, clareza e rigor científico — **NÃO** atua como "humanizador" nem visa burlar detectores de IA (ver Resolução CNE/CP nº 1/2026, Art. 41, X). As heurísticas são consultivas e subordinadas às normas ABNT, às evidências do trabalho e à autoria do estudante.

### 6. Roteamento para os Guias Metodológicos (`docs/guias/` e `docs/normas/`)
Antes de orientar ou revisar qualquer seção estrutural do TCC, consulte o guia correspondente:
| Seção / Tema | Guia Oficial no Repositório |
| :--- | :--- |
| Normas IFS (TCC 1 vs. TCC 2, Banca, RIFS) | [`docs/normas/in-06-2024-e-projeto-ifs.md`](../../../docs/normas/in-06-2024-e-projeto-ifs.md) |
| Resumo e Abstract | [`docs/guias/guia-resumo-lakatos-severino.md`](../../../docs/guias/guia-resumo-lakatos-severino.md) |
| Referencial Teórico | [`docs/guias/guia-referencial-teorico.md`](../../../docs/guias/guia-referencial-teorico.md) |
| Trabalhos Relacionados | [`docs/guias/guia-secao-trabalhos-relacionados.md`](../../../docs/guias/guia-secao-trabalhos-relacionados.md) |
| Metodologia | [`docs/guias/guia-metodologia-lakatos-severino.md`](../../../docs/guias/guia-metodologia-lakatos-severino.md) |
| Capítulo de Desenvolvimento | [`docs/guias/guia-capitulo-desenvolvimento-lakatos-severino.md`](../../../docs/guias/guia-capitulo-desenvolvimento-lakatos-severino.md) |
| Resultados e Discussão | [`docs/guias/guia-resultados-discussao-lakatos-severino.md`](../../../docs/guias/guia-resultados-discussao-lakatos-severino.md) |
| Conclusão | [`docs/guias/guia-conclusao-lakatos-severino.md`](../../../docs/guias/guia-conclusao-lakatos-severino.md) |
| Controle de Extensão, Proporção e Síntese | [`docs/guias/guia-controle-extensao-sintese-lakatos-severino.md`](../../../docs/guias/guia-controle-extensao-sintese-lakatos-severino.md) |
| Preparação de Defesa, Slides e Arguição | [`docs/guias/guia-preparacao-defesa-e-slides.md`](../../../docs/guias/guia-preparacao-defesa-e-slides.md) |
| Diagramação, Flutuadores e Diagnóstico PDF | [`docs/guias/guia-melhorias-template-e-diagnostico-pdf.md`](../../../docs/guias/guia-melhorias-template-e-diagnostico-pdf.md) |
