# 📜 Síntese Normativa — Resolução CNE/CP nº 1, de 11 de novembro de 2026 (IA na Educação)

> **Referência oficial:** BRASIL. Ministério da Educação. Conselho Nacional de Educação. Conselho Pleno. **Resolução CNE/CP nº 1, de 11 de novembro de 2026** *(com fundamento no Parecer CNE/CP nº 15/2026)*. Institui as Diretrizes para a Utilização da Inteligência Artificial – IA na Educação Brasileira, em todos os níveis, etapas e modalidades de ensino, e dá outras providências.
>
> **Publicação oficial:** *Diário Oficial da União* (DOU), 12/11/2026, Edição 213-B, Seção 1 – Extra B, p. 7.
> **Link oficial no DOU:** <https://www.in.gov.br/web/dou/-/resolucao-cne/cp-n-1-de-11-de-novembro-de-2026-744136563>
> **Cópia local (PDF oficial):** [`brasil2026cne1-diretrizes-ia-educacao.pdf`](./brasil2026cne1-diretrizes-ia-educacao.pdf)
> **Chave no `.bib`:** `brasil2026cne1` em [`src/referencias.bib`](../../src/referencias.bib)

---

## 1. Artigos-Chave Aplicáveis ao TCC e à Pesquisa Científica

| Dispositivo / Verbete | Tema | Implicação Prática para TCC 1 e TCC 2 |
| :--- | :--- | :--- |
| **Art. 1º, § 4º** e **Verbetes 87–88** | Uso individual vs. uso institucional | O uso de IA por iniciativa própria do estudante/pesquisador (*uso individual*) continua sujeito às normas institucionais, à integridade acadêmica, ao dever de declaração quando exigido e à LGPD. |
| **Art. 2º, III–V** e **Verbetes 3, 17, 40, 80, 82** | Supervisão humana, automação convencional e agentes de IA | Distingue **automação convencional** (regras fixas, sem geração autônoma — ex.: compilação LaTeX e *scripts* determinísticos) de **Agentes de IA / IA agêntica** (exigem transparência, registro e supervisão humana significativa). |
| **Art. 10, §§ 1º–2º** | Autoria intelectual e responsabilidade | A interação com IA **não transfere responsabilidade**. Cabe ao autor a verificação, veracidade, consistência, transparência de uso e proteção de imagem, voz e dados pessoais. |
| **Art. 13 (par. único)** e **Art. 15** | Análise crítica e vedação ao treinamento | Resultados de IA exigem revisão humana contra erros, vieses e alucinações (**Verbete 5** e **Verbete 91 — viés de automação**). É vedado usar conteúdos acadêmicos de docentes/estudantes para treinar modelos de terceiros sem autorização específica. |
| **Art. 27, §§ 1º–2º** | Políticas próprias das IES (PDI/PPC) | As instituições de educação superior definirão critérios próprios de transparência e modelos de declaração em seu PDI, PPC e regulamentos acadêmicos. |
| **Art. 28 (caput e par. único)** | Pesquisa científica | Na pesquisa científica, o uso de IA **deve ser declarado** sempre que sua contribuição for relevante para elaboração de textos, análise de dados, revisão bibliográfica, programação ou outras etapas. A autoria e a responsabilidade permanecem integralmente com o pesquisador. |
| **Art. 38, § 1º, III–IV** e **Anexo II** | **Baixo risco** | Inclui revisão textual não avaliativa, tradução, resumo, formatação e adequação de conteúdos (sem impacto decisório nem dados sensíveis). Exige transparência, proteção de dados e registro simplificado da finalidade. |
| **Art. 39, § 1º, IV** e **Anexo II** | **Risco moderado** | Inclui ferramentas de apoio à produção textual, à pesquisa ou à organização de estudos em contexto acadêmico. Exige comunicação clara, revisão humana obrigatória e vedação ao treinamento de modelos de terceiros sem base legal adequada. |
| **Art. 41, IV, IX e X** e **Verbete 34** | Vedações de aplicação imediata | Veda perfilização psicológica/comportamental classificatória, avaliação dissertativa exclusivamente por IA e **sanção acadêmica ou disciplinar fundada exclusivamente em detector automatizado de conteúdo gerado por IA** (efeito imediato — Art. 46). |
| **Arts. 45–47** | Revisões, prazo e vigência | **Vigência imediata** (12/11/2026). Instituições têm prazo de **12 meses** (até 12/11/2027) para adequar suas políticas, sem prejuízo da aplicação imediata do Art. 41. O CNE revisará as diretrizes e o Glossário periodicamente. |

---

## 2. Como o `template-tcc-ifs-latex` se Enquadra na Resolução

O uso deste *template* se divide em **duas camadas distintas** perante o Anexo I da Resolução CNE/CP nº 1/2026:

| Camada do Template | Exemplos no Repositório | Enquadramento Normativo | Exige Declaração de Uso de IA? |
| :--- | :--- | :--- | :--- |
| **Automação convencional (determinística)** | Compilação `pdflatex`/`latexmk`/`biber`, `Makefile`/`make.bat`, `scripts/check.js`, `scripts/build_portal.js`, `scripts/add_doi.js`, `scripts/banca.js`, `scripts/update_template.js`, `scripts/init_project.js` | **Verbete 17 (Automação convencional):** execução por regras fixas, sem inferência adaptativa ou geração autônoma de conteúdo. | **Não** (não configura uso de IA). Se usou *apenas* esta camada, utilize a opção de **Declaração Negativa** comentada em [`src/pre-textuais/declaracao-ia.tex`](../../src/pre-textuais/declaracao-ia.tex) ou omita a seção conforme o PPC. |
| **Camada agêntica / assistida por IA** | Uso de `AGENTS.md`, `GEMINI.md`, `.agents/skills/*`, `mcp-gdocs-latex` em IDE com LLM, ou revisão/apoio com LLMs externos | **Verbetes 3, 40 e 87 (Agente de IA / Uso individual de IA):** **Baixo risco** (Art. 38, § 1º, III–IV) para formatação, triagem de erros e revisão não avaliativa; **Risco moderado** (Art. 39, § 1º, IV) para apoio à pesquisa, programação ou produção textual. | **Sim**, sempre que a contribuição for relevante (**Art. 28**). Preencha a tabela de [`src/pre-textuais/declaracao-ia.tex`](../../src/pre-textuais/declaracao-ia.tex) com ferramenta/modelo, versão, finalidade e verificação humana. |

---

## 3. Boas Práticas de Conformidade e Proteção de Dados (LGPD)

1. **Regência e revisão humana (Art. 10 § 1º, Art. 28 par. único e Verbete 91):** nunca aceite saídas de IA sem conferência direta contra fontes primárias, logs de compilação ou testes executáveis (*combate ao viés de automação*).
2. **Privacidade e dados de terceiros (Verbete 87 e Art. 15):** é vedado inserir em plataformas externas de IA dados pessoais de colegas, docentes ou participantes de pesquisa sem anonimização/autorização ética, produções alheias ou documentos institucionais sigilosos.
3. **Respeito às vedações de perfilização (Art. 2º V e Art. 41 IV):** o ecossistema `banca_intelligence` limita-se exclusivamente à aderência acadêmico-temática de publicações públicas da banca, sem inferências comportamentais ou psicológicas.
4. **Atualização contínua (Arts. 27 § 2º e 45–46):** como o IFS e os PPCs têm até 12 meses a partir da publicação (12/11/2026) para consolidar seus próprios modelos e posicionamento (pré-textual, Metodologia ou Apêndice), **verifique sempre eventuais atualizações da Resolução pelo CNE e as orientações vigentes do seu curso antes da entrega final**.

---

## 4. Integração com o Fluxo do Template

- **Padrão enxuto ativo (2 parágrafos na Metodologia):** [`src/capitulos/03-metodologia.tex`](../../src/capitulos/03-metodologia.tex) (alinhado à transparência metodológica do Art. 28, com opção negativa comentada).
- **Alternativa detalhada com tabela (página dedicada, Zona 3 Sagrada):** [`src/pre-textuais/declaracao-ia.tex`](../../src/pre-textuais/declaracao-ia.tex) (opcional e comentada em `src/main.tex`, fora de `createIfMissing`, preservada por `make update`).
- **Norma complementar do IFS:** [`in-06-2024-e-projeto-ifs.md`](./in-06-2024-e-projeto-ifs.md).
- **Checklist operacional:** [`CHECKLIST_DEFESA.md`](../../CHECKLIST_DEFESA.md).
- **Skills integradas:** `projeto_tcc` (TCC 1), `entrega_tcc` (TCC 2) e `banca_intelligence`.
