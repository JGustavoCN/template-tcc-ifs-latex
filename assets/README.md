# 🎨 Identidade Visual e Assets do Template

Este diretório centraliza as imagens de marca do repositório para facilitar futuras substituições:

| Arquivo | Finalidade |
| :--- | :--- |
| [`logo-template.svg`](./logo-template.svg) | Logo oficial do template (usada como origem de `web/favicon.png`, `public/logo.svg` e `readme-banner.png`). |
| [`readme-banner.png`](./readme-banner.png) | Banner PNG `1200×260` (`@2x`) com fundo branco arredondado exibido no topo do [`README.md`](../README.md), compatível com GitHub (**Dark/Light Mode**) e VS Code Markdown Preview (exibe [`src/logo_ifs.png`](../src/logo_ifs.png) à esquerda e a logo do template à direita). |
| [`../web/favicon.png`](../web/favicon.png) | Favicon PNG `192×192` (1:1) compatível com Google Search (`>= 48×48`), gerado a partir de `logo-template.svg`. |
| [`../src/logo_ifs.png`](../src/logo_ifs.png) | Logo institucional usada na capa LaTeX (`src/config.tex`), slides (`slides/tema-ifs.sty`), Overleaf ZIP e capa Open Graph (`public/og-cover.png`). |

## Como trocar as logos depois

1. Substitua `assets/logo-template.svg` (e/ou `src/logo_ifs.png`) mantendo o mesmo nome de arquivo.
2. Execute o comando abaixo para regenerar automaticamente `web/favicon.png` e `assets/readme-banner.png`:
   ```bash
   node scripts/build_portal.js --sync-assets
   ```
3. Para personalizar manualmente a capa de compartilhamento (`1200×630`) do seu TCC, salve uma imagem em `web/og-cover.png` (caso não exista, o Portal gera uma capa dinâmica automaticamente com título, autor, orientador e campus).
