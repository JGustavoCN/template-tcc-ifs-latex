# 🎨 Identidade Visual e Assets do Template

Este diretório centraliza **todos** os assets visuais do template e do Portal Web em um único lugar, deixando `web/` apenas para `web/template.html` (e eventual `web/CNAME`) e `src/logo_ifs.png` como fonte institucional única empacotada para `pdflatex` e Overleaf.

## Catálogo Oficial de Logos e Formatos

| Arquivo | Formato / Proporção | Finalidade |
| :--- | :---: | :--- |
| [`../src/logo_ifs.png`](../src/logo_ifs.png) | PNG **~1:1 (vertical/quadrado)** | **Logo institucional principal.** Usada na capa ABNT (`src/config.tex`), slides (`slides/tema-ifs.sty`), Overleaf ZIP, Ficha Técnica, `og-cover.png`, `readme-banner.png` e JSON-LD (`Organization.logo`). |
| [`logo-instituicao-horizontal.png`](./logo-instituicao-horizontal.png) | PNG **~3,5:1 (horizontal)** | **Logo institucional horizontal** usada na Topbar/Hero do Portal Web quando `\instituicaosigla{IFS}`. *(Para outra instituição, salve `src/logo_horizontal.png` ou substitua este arquivo; se trocar apenas `src/logo_ifs.png` e mudar a sigla, o Portal faz fallback automático para `src/logo_ifs.png`.)* |
| [`logo-template.svg`](./logo-template.svg) | SVG (vetorial) | **Logo oficial do Template.** Gera `favicon.png`, `public/logo.svg` e o lado direito de `readme-banner.png`. |
| [`favicon.png`](./favicon.png) | PNG **`192×192` (1:1)** | Favicon da aba do navegador (Google Search `>= 48×48`) e miniatura de crédito do template no rodapé `.template-credit` do Portal Web. |
| [`og-cover-default.png`](./og-cover-default.png) | PNG **`1200×630` (1.91:1)** | Capa Open Graph padrão alinhada ao [`DESIGN.md`](../DESIGN.md) (fallback caso o renderizador dinâmico não esteja disponível). |
| [`readme-banner.png`](./readme-banner.png) | PNG **`1200×260` (`@2x`)** | Banner exibido no topo do [`README.md`](../README.md), compatível com Dark/Light Mode (exibe `src/logo_ifs.png` à esquerda e a logo do template à direita). |

## Como trocar as logos

1. **Trocar a logo da instituição (outro campus ou universidade):**
   - Substitua `src/logo_ifs.png` (PNG com fundo transparente, proporção próxima de `1:1`).
   - *(Opcional)* Se tiver variante horizontal para o Banner/Hero e slides Beamer, salve como **`src/logo_horizontal.png`** (proporção próxima de `3,5:1`).
2. **Trocar a logo do template:**
   - Substitua `assets/logo-template.svg`.
3. **Regenerar automaticamente `assets/favicon.png`, `assets/readme-banner.png` e `assets/og-cover-default.png`:**
   ```bash
   node scripts/build_portal.js --sync-assets
   ```
4. **Personalizar manualmente a capa de compartilhamento (`1200×630`) do seu TCC:**
   - Salve uma imagem em `web/og-cover.png` (quando ausente, o `.\make.bat portal` gera `public/og-cover.png` automaticamente com título, autor, orientação, métricas e paleta do [`DESIGN.md`](../DESIGN.md)).
