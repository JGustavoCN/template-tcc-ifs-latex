# 📜 Síntese Normativa do IFS — IN nº 06/2024 e Diretrizes de Projeto ABNT

> **Referência oficial:** Portaria IFS nº 1.279, de 06 de junho de 2024 — **Instrução Normativa nº 06, de 05 de junho de 2024** (*Regulamenta a elaboração de Trabalho de Conclusão de Curso – TCC no âmbito do Instituto Federal de Educação, Ciência e Tecnologia de Sergipe*), vigente desde **01/07/2024** (revoga a IN nº 04/2020/PROEN).
>
> **Complemento metodológico:** Diretrizes de Elaboração de Projetos Científicos conforme normas ABNT (NBR 14724, 6023, 6024, 6027, 6028 e 10520:2023). Os PDFs originais podem ser mantidos localmente em `docs/normas/` (ignorados pelo `.gitignore`).

---

## 1. TCC I (Projeto de Pesquisa) vs. TCC II (Trabalho Final)

Conforme os **Arts. 3º e 9º** da IN nº 06/2024, o Projeto Pedagógico do Curso (PPC) define o formato do TCC (monografia, artigo científico, relatório de pesquisa científica, projeto, entre outros) e pode dividi-lo em dois componentes curriculares distintos:

| Aspecto | TCC I — Projeto de Pesquisa (`\modotcc{projeto}`) | TCC II — Trabalho Final (`\modotcc{final}`) |
| :--- | :--- | :--- |
| **Finalidade** | Planejar a pesquisa, delimitar problema, fundamentar e definir cronograma | Executar, analisar resultados, concluir e defender publicamente |
| **Tempo verbal (Metodologia)** | **Futuro** (ex.: *será realizada a coleta...*) | **Passado** (ex.: *realizou-se a coleta...*) |
| **Capa e Folha de Rosto** | Obrigatórios | Obrigatórios |
| **Ficha Catalográfica** | Não se aplica | Obrigatória na versão final pós-defesa (Art. 22, § 1º) |
| **Folha de Aprovação** | Omitida automaticamente | Obrigatória (com assinatura/termo da banca) |
| **Dedicatória, Agradecimentos e Epígrafe** | Omitidos automaticamente | Opcionais |
| **Resumo e Abstract** | Opcionais/recomendados | Obrigatórios (NBR 6028) |
| **Listas (Figuras, Quadros, Tabelas)** | Condicionais (exibidas apenas se houver itens) | Condicionais (exibidas apenas se houver itens) |
| **Lista de Siglas (`src/pre-textuais/siglas.tex`)** | Recomendada se houver siglas | Opcional/recomendada |
| **Elementos Textuais** | Introdução (tema, justificativa, problema, hipóteses, objetivos), Referencial Teórico, Metodologia e **Cronograma** (e orçamento, se aplicável) | Introdução, Referencial Teórico/Trabalhos Relacionados, Metodologia, Desenvolvimento/Resultados e Discussão, Conclusão |
| **Referências** | Obrigatórias (NBR 6023) | Obrigatórias (NBR 6023) |

### Estrutura Científica do Projeto de Pesquisa (Diretrizes ABNT)
1. **Justificativa:** relevância teórica e prática, pertinência e contribuição esperada.
2. **Problemática:** pergunta científica clara, precisa, empírica, suscetível de solução e delimitada.
3. **Objetivos:** **Objetivo Geral** (visão global) e **Objetivos Específicos** (etapas instrumentais com verbos no infinitivo).
4. **Hipóteses (quando aplicável):** formulação provisória testável, relacionando variáveis independentes e dependentes.
5. **Referencial Teórico:** revisão bibliográfica alinhada ao problema.
6. **Metodologia:** classificação quanto à natureza (básica/aplicada), objetivos (exploratória/descritiva/explicativa) e procedimentos técnicos (bibliográfica, documental, experimental, levantamento, estudo de caso, pesquisa-ação).
7. **Cronograma de Execução:** quadro com etapas/atividades distribuídas por mês/período (`src/projeto/cronograma.tex`).
8. **Resultados Esperados / Orçamento:** quando exigidos pelo curso ou edital.

---

## 2. Orientação e Requisitos de Aprovação (Arts. 15–17 e 19)

- **Atribuições do orientador (Art. 16):** auxiliar na definição do tema, assinar o termo de aceite, informar normas e critérios, estabelecer plano de trabalho, acompanhar todas as fases, compor a banca e preencher a ata de avaliação final. Recomenda-se no máximo 6 orientandos por semestre (Art. 15, § 1º).
- **Atribuições do orientando (Art. 17):** realizar pré-matrícula (quando prevista), consolidar proposta, cumprir normas e plano de trabalho e protocolar a versão final corrigida no prazo.
- **Condições cumulativas de aprovação (Art. 19):**
  1. Entrega da versão final do TCC no prazo do Cronograma Geral;
  2. Frequência mínima de **75%** nas reuniões de orientação;
  3. Nota média mínima **6,0** (escala de 0 a 10 — Art. 20, § 2º).
- **Apresentação oral:** é condição obrigatória para avaliação escrita (Art. 20, § 4º) e depende de autorização prévia do orientador (Art. 20, § 1º).
- **Vedações (Arts. 27–28):** reprovação por nota não permite aproveitamento de horas/atividades anteriores; **é vedada a concessão de equivalência ou requisição de proficiência** para TCC.

---

## 3. Banca Examinadora e Defesa Pública (Arts. 18–21)

- **Composição:**
  - **Presidente:** orientador(a) (Art. 18, I);
  - **Coorientador(a):** quando houver;
  - **Examinadores internos ou externos:** pelo menos **1 docente do curso**; examinador externo pode ser de outra coordenação, instituição ou profissional com notória especialização na área (Art. 18, II–III);
  - **Homologação:** Colegiado ou Coordenadoria do Curso (Art. 18, V).
- **Modalidade:** defesa pública; coorientador e examinadores podem participar por **videoconferência** (Art. 18, VI).
- **Tempo de apresentação:** entre **15 e 20 minutos** para o estudante (ou grupo, se previsto no PPC) (Art. 18, IV).
- **Aprovação com restrições ou correções (Art. 19, V):**
  - Membros convidados assinam o Termo de Aprovação no ato da defesa;
  - Assinatura do orientador fica condicionada à conclusão adequada das correções no prazo de **1 (uma) semana**.
- **Plágio e Direitos Autorais (Arts. 20 § 5º, 23 e 24):** comprovação de plágio implica reprovação e abertura de processo acadêmico conforme o ROD; ao IFS são reservados direitos de coautoria em TCCs que resultem em inovação tecnológica com pedido de patente.
- **Integridade no Uso de Inteligência Artificial (complemento federal):** observe a **Resolução CNE/CP nº 1, de 11/11/2026** (síntese completa em [`resolucao-cne-cp-1-2026-ia-educacao.md`](./resolucao-cne-cp-1-2026-ia-educacao.md)) — ela reforça a autoria humana integral (Arts. 10 § 1º e 28 par. único), exige declaração quando houver contribuição relevante de IA na pesquisa/redação/programação (Art. 28), veda sanção fundada exclusivamente em detectores automatizados (Art. 41, X) e dá prazo de 12 meses (até nov./2027) para que o IFS e os PPCs detalhem suas regras próprias. No *template*, use o modelo modular [`src/pre-textuais/declaracao-ia.tex`](../../src/pre-textuais/declaracao-ia.tex).

---

## 4. Fluxo Pós-Defesa, Ficha Catalográfica e Depósito no RIFS (Arts. 13 e 22)

1. Aplicar as correções solicitadas pela banca e submeter ao orientador para conferência (dica no template: gerar comparativo visual com `make diff --html`).
2. Com a versão final aprovada, requisitar o **Termo de Aprovação** assinado (Apêndice 6 com coorientador ou Apêndice 7 sem coorientador).
3. Solicitar à **Coordenadoria da Biblioteca do campus** a confecção da **Ficha Catalográfica** (monografias — Art. 13, IV e Art. 22, § 1º).
4. Inserir o PDF da Ficha Catalográfica no verso da Folha de Rosto (`\inserirfichacatalografica{figuras/ficha-catalografica.pdf}`).
5. Preencher e assinar o **Termo de Consentimento para Disponibilização de Livre Acesso** (Apêndice 8), disponível no portal do Repositório Institucional do IFS (**RIFS**: `https://repositorio.ifs.edu.br/biblioteca`).
6. Encaminhamento digital final (PDF em conformidade ABNT) pela Coordenadoria/Orientador à Biblioteca para publicação no **RIFS** (Art. 13, V e Art. 22, §§ 2º–4º).

> **Lembrete ABNT (NBR 10520:2023):** citações no corpo do texto (inclusive entre parênteses) utilizam apenas inicial maiúscula para sobrenomes e nomes de órgãos por extenso — ex.: `(Silva, 2024)`, `(Brasil, 2023)` — mantendo siglas em caixa alta — ex.: `(IBGE, 2022)`, `(IFS, 2024)`. Na lista final de **Referências** (NBR 6023), a entrada de autoria aparece em caixa alta (`SILVA, ...`, `BRASIL. ...`), conversão feita automaticamente pelo `biblatex-abnt`.

---

## 5. Apêndices Oficiais da IN nº 06/2024 (PROEN/IFS)

1. **Apêndice 1 — Carta Convite para composição da banca examinadora:**
   `http://www.ifs.edu.br/images/proen/APNDICE_1__CARTA_CONVITE_PARA_COMPOSIO_DA_BANCA_EXAMINADORA.pdf`
2. **Apêndice 2 — Ficha individual de avaliação da orientação do TCC:**
   `http://www.ifs.edu.br/images/proen/APNDICE_2__FICHA_INDIVIDUAL_DE_AVALIAO_DA_ORIENTAO_DO_TCC.pdf`
3. **Apêndice 3 — Ficha individual de avaliação da apresentação do TCC:**
   `http://www.ifs.edu.br/images/proen/APNDICE_3__FICHA_INDIVIDUAL_DE_AVALIAO_DA_APRESENTAO_DO_TCC.pdf`
4. **Apêndice 4 — Ata da avaliação final do TCC (sem coorientador):**
   `http://www.ifs.edu.br/images/proen/APNDICE_4__ATA_DA_AVALIAO_FINAL_DO_TRABALHO_DE_CONCLUSO_DE_CURSO.pdf`
5. **Apêndice 5 — Ata da avaliação final do TCC (com coorientador):**
   `http://www.ifs.edu.br/images/proen/APNDICE_5_-_ATA_DA_AVALIAO_FINAL_DO_TRABALHO_DE_CONCLUSO_DE_CURSO.pdf`
6. **Apêndice 6 — Termo de aprovação (com coorientador):**
   `http://www.ifs.edu.br/images/proen/APNDICE_6__TERMO_DE_APROVAO.pdf`
7. **Apêndice 7 — Termo de aprovação (sem coorientador):**
   `http://www.ifs.edu.br/images/proen/APNDICE_7__TERMO_DE_APROVAO.pdf`
8. **Apêndice 8 — Termo de consentimento para disponibilização de livre acesso (RIFS):**
   `http://www.ifs.edu.br/images/proen/APNDICE_8__TERMO_DE_CONSENTIMENTO_PARA_DISPONIBILIZAO_DE_LIVRE_ACESSO.pdf`
