---
name: Inteligência de Banca Examinadora e Simulador de Arguição
description: Orquestra pesquisa pública da banca (OpenAlex/ORCID/CrossRef), ingestão local do Lattes (sem CAPTCHA), sincronia com src/metadados.tex/Slides/Portal, cruzamento bibliográfico e simulação de defesa (auditar-slides, simular-banca, testar-narrativa).
---

# Inteligência de Banca Examinadora (`banca_intelligence`)

## Objetivo

Criar um fluxo único e ético que transforma os perfis públicos da banca examinadora em inteligência útil para todo o TCC:
`Pesquisa Web + Lattes Local` → `docs/banca/banca.json` → `src/metadados.tex` → **Folha de Aprovação + Slides Beamer + Portal Web (GitHub Pages)** + **Cruzamento `.bib`** + **Simulador de Arguição**.

---

## 🔒 Regra Ética e de Privacidade (Obrigatória)

- **Dados públicos** (nome, titulação, instituição, áreas, Lattes, ORCID, Scholar, publicações): ficam em `docs/banca/banca.json` e `docs/banca/<id>.md` e são sincronizados em `src/metadados.tex` para uso no Portal Web.
- **Notas táticas de arguição** (*"pontos vulneráveis / perguntas prováveis / roteiro de resposta"*): ficam **exclusivamente** em `docs/banca/privado/` (ignorado no `.gitignore`). **Nunca** exponha essas notas no Portal Web nem em `src/metadados.tex`.
- **CAPTCHA do CNPq Lattes:** **NUNCA** tente automatizar ou burlar CAPTCHAs de `lattes.cnpq.br`. Peça ao usuário que baixe manualmente o XML/HTML/PDF no navegador e salve em `docs/banca/lattes/`.
- **Vedação à perfilização comportamental/psicológica (Resolução CNE/CP nº 1/2026, Art. 2º V e Art. 41 IV):** a análise dos avaliadores limita-se estritamente à aderência acadêmico-temática de publicações e linhas de pesquisa públicas; nunca realize inferências psicológicas ou comportamentais sobre os docentes.
- **Proteção de dados de terceiros (Verbete 87 / LGPD):** utilize apenas informações públicas e acadêmicas; nunca envie dados pessoais privados, contatos não públicos ou pareceres confidenciais para plataformas externas de IA.

---

## Fluxo Operacional de Dados (`make banca`)

1. **Inicializar:**
   ```bash
   .\make.bat banca init        # Windows
   make banca ARGS="init"       # Linux / macOS
   ```
2. **Coletar produção pública (OpenAlex / ORCID / CrossRef):**
   ```bash
   .\make.bat banca fetch
   ```
   *(O agente pode complementar com pesquisa web em páginas institucionais oficiais e Google Scholar público, sempre citando fonte e data da coleta.)*
3. **Ingerir Currículo Lattes local (após download manual pelo usuário):**
   ```bash
   .\make.bat banca import-lattes
   ```
4. **Propagar para a Fonte Única (`src/metadados.tex`):**
   ```bash
   .\make.bat banca sync
   ```
   Confirme sempre com o usuário antes de alterar titulações ou nomes em `src/metadados.tex`.
5. **Cruzar aderência temática com `src/referencias.bib` e capítulos:**
   ```bash
   .\make.bat banca crossref
   ```
   - **Nunca** insira referências ou citações no TCC sem autorização do autor (`autonomy_rules`). Apenas recomende leitura dos DOIs mais aderentes com o comando `make add-ref DOI=...`.

---

## 3 Modos de Preparação para Defesa (IN nº 06/2024: 15–20 min)

Ative o modo pedido pelo usuário lendo `docs/banca/*.md`, `docs/banca/lattes/*` (se houver), `slides/apresentacao.tex`, `slides/build/roteiro-fala.md` (gere antes com `.\make.bat slides-roteiro` / `make slides-roteiro`) e os capítulos em `src/capitulos/`. Consulte também [`docs/guias/guia-preparacao-defesa-e-slides.md`](../../../docs/guias/guia-preparacao-defesa-e-slides.md) e a skill [`slide_deck_workflow`](../slide_deck_workflow/SKILL.md):

### 1. `auditar-slides`
- Execute `.\make.bat slides-check --strict` (ou `make slides-check ARGS="--strict"`) para validar layout, hyperlinks, `\slidefonte{...}` e cobertura/duração das `\note{...}` antes da revisão qualitativa.
- Revisa `slides/apresentacao.tex` e as `\note{...}` (ou `slides/build/roteiro-fala.md`) slide por slide sob a lente real de cada avaliador (ex.: rigor estatístico, engenharia de requisitos, IR/ML/qualidade de software, IHC, metodologia).
- Aponta afirmações vulneráveis, métricas sem intervalo/teste, termos ambíguos e sugere qual slide de backup (`B1..Bn`) deve responder a cada ponto.

### 2. `simular-banca`
- Simula uma arguição realista fazendo **1 pergunta por vez**, incorporando a persona técnica baseada **exclusivamente em evidências reais** do Lattes/OpenAlex do avaliador e cruzando com os pontos sensíveis registrados em `slides/build/roteiro-fala.md`.
- Após cada resposta do autor, avalia:
  - **Precisão conceitual e estatística/arquitetural**;
  - **Clareza e objetividade** (meta: resposta entre 45s e 60s);
  - **Uso de evidências** (qual tabela/quadro do TCC ou slide de backup `B1..Bn` citar).
- Salva o resumo das lições aprendidas apenas em `docs/banca/privado/` se o usuário desejar.

### 3. `testar-narrativa`
- Usa o orçamento de tempo extraído de `\note{...}` em `slides/build/roteiro-fala.md` (`slides-roteiro`) para avaliar se abertura, resultados, limitações, eventuais subprodutos auxiliares e recomendações institucionais soam coerentes, diplomáticos e cabem confortavelmente dentro de **15 a 20 minutos** (teto regulamentar da IN nº 06/2024, Art. 18, IV).
