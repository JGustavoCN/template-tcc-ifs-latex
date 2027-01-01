# {{TITULO}}

> **{{TIPO_TRABALHO}}** — {{CURSO}}  
> {{INSTITUICAO}} — {{CAMPUS}} ({{LOCAL}}, {{ANO}})

| Campo | Informação |
| :--- | :--- |
| **Autor(a)** | {{AUTOR}} |
| **Orientação** | {{ORIENTADOR}} |
| **Fase atual** | {{MODO_LABEL}} |
| **Leitura online (GitHub Pages)** | [Abrir Portal do TCC]({{PAGES_URL}}) |

---

## Resumo

*(Substitua este parágrafo pelo resumo do trabalho ou mantenha sincronizado com `src/pre-textuais/resumo.tex`.)*

---

## Como Compilar Localmente

```bash
# Windows
.\make.bat all            # Gera diagramas Mermaid e compila o PDF
.\make.bat check --strict # Auditoria completa (LaTeX, layout, siglas, NBR 10520:2023 e sincronia)
.\make.bat check-refs     # Auditoria online de DOIs, retratações e bases Oasisbr/BDTD (IBICT)
.\make.bat slides-all --strict # Compila (sem e com notas), audita (--all), gera roteiro e limpa auxiliares
.\make.bat slides-notas         # Gera versão com notas (secondscreen 32:9 ou passe "intercalado")
.\make.bat slides-check --all --strict # Auditoria estrita das versões normal e com notas
.\make.bat slides-roteiro       # Gera roteiro de fala em slides/build/roteiro-fala.md
.\make.bat portal               # Gera o Portal Web em public/

# Linux / macOS
make all
make check ARGS="--strict"
make check-refs
make slides-all ARGS="--strict"
make slides-notas
make slides-check ARGS="--all --strict"
make slides-roteiro
make portal
```

## Como Citar este Trabalho

```bibtex
@monography{{{BIB_KEY}},
    author = {{{AUTOR}}},
    title = {{{TITULO}}},
    type = {{{TIPO_TRABALHO}} ({{CURSO}})},
    school = {{{INSTITUICAO}}, {{CAMPUS}}},
    year = {{{ANO}}}
}
```

---

*Estruturado com [Template TCC IFS (LaTeX) v3.2](https://github.com/JGustavoCN/template-tcc-ifs-latex).*
