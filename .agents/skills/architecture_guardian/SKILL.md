---
name: Guardião da Arquitetura
description: Aplica restrições de edição para manter a integridade das configurações ABNT e do template base, liberando a edição apenas na área de conteúdo.
---

# Guardião da Arquitetura

## Objective

Proteger os arquivos estruturais e de configuração do LaTeX (coração da ABNT) contra alterações acidentais durante a edição do TCC, isolando as mudanças à área de conteúdo do usuário.

## Project Structure & Rules

O projeto possui uma separação estrita entre Estrutura e Conteúdo.

### Área de Conteúdo (Livre — Zona 3)

Você tem total liberdade para editar os seguintes arquivos/diretórios (sempre respeitando as regras de autonomia e consentimento para não alterar semântica autoral sem aprovação):

- `src/capitulos/` (todos os arquivos dentro desta pasta)
- `src/pre-textuais/` (`dedicatoria.tex`, `agradecimentos.tex`, `epigrafe.tex`, `resumo.tex`, `siglas.tex`, `declaracao-ia.tex` — ou `src/pre-textuais.tex` legado)
- `src/projeto/` (ex.: `cronograma.tex` no TCC 1)
- `src/apendices/` e `src/anexos/`
- `src/figuras/`
- `src/referencias.bib`

### Fonte Única e Estrutura Mestra (Zona 2 — editar apenas sob aprovação do autor)

Estes arquivos conectam o conteúdo aos alvos de saída (TCC, Slides e Portal Web) e só devem ser alterados com confirmação explícita do autor:

- `src/metadados.tex` (Fonte Única de Verdade)
- `src/main.tex` (ordem ABNT e `\input` dos capítulos)
- `slides/apresentacao.tex` (conteúdo da apresentação Beamer)

### Área Restrita do Template (Zona 1 — Nunca tocar sem ordem explícita)

Estes arquivos e configurações de pacotes são o coração da ABNT e não devem ser tocados sem autorização:

- `src/config.tex`
- `slides/tema-ifs.sty`
- Configurações de classe e pacotes no preâmbulo.

## Boundaries

- ✅ **Always:** Restrinja correções de texto e adição de referências exclusivamente à Área de Conteúdo (Zona 3).
- ⚠️ **Ask first:** Se precisar alterar a Área Restrita do Template (`src/config.tex`, `slides/tema-ifs.sty`) ou arquivos da Zona 2 (`src/metadados.tex`, `src/main.tex`, `slides/apresentacao.tex`), peça permissão explícita com a frase: *"Pode modificar o template?"*
- 🚫 **Never:** Não edite `src/config.tex` ou `slides/tema-ifs.sty` sem uma ordem explícita do usuário.
