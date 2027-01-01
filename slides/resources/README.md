# Ativos da Apresentação (`slides/resources/`)

Esta pasta reúne **ativos exclusivos dos slides** que precisam ser versionados fora de `slides/build/` (ignorada pelo Git).

- Vídeos locais (`*.mp4`, `*.webm`, `*.mkv`, `*.mov`) colocados aqui são copiados automaticamente para `slides/build/apresentacao/` e `slides/build/notas/` durante `make slides`, `make slides-notas` e `make slides-all`, permitindo uso de `run:<arquivo>` e `\movie[externalviewer]{...}{<arquivo>}` na mesma pasta do PDF.
- Imagens usadas apenas na apresentação também podem ficar aqui (inclua `{resources/}` em `\graphicspath` no `slides/apresentacao.tex`).

> **Dica de versionamento:** mantenha vídeos e mídias bem abaixo de 50 MB (o GitHub bloqueia *pushes* acima de 100 MB). Gravações brutas grandes devem ficar em `cache/` (ignorado no Git).
