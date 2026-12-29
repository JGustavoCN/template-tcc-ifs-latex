# Variáveis de detecção de SO
ifeq ($(OS),Windows_NT)
  WHICH = where
  DEVNUL = >nul 2>&1
  SET_LOG_WIDTH = set max_print_line=10000 &&
  RM_SAVE_ERR = del /q "$(SRC_DIR)\$(BUILD_DIR)\*-SAVE-ERROR" $(DEVNUL) || true
  RM_PREVIEWS = if exist "$(SRC_DIR)\$(BUILD_DIR)\previews" rmdir /s /q "$(SRC_DIR)\$(BUILD_DIR)\previews" $(DEVNUL) || true
  RM_CHECK_REFS = (if exist "$(SRC_DIR)\$(BUILD_DIR)\.check-refs-cache.json" del /q "$(SRC_DIR)\$(BUILD_DIR)\.check-refs-cache.json" $(DEVNUL)) & (if exist "$(SRC_DIR)\$(BUILD_DIR)\check-refs-report.md" del /q "$(SRC_DIR)\$(BUILD_DIR)\check-refs-report.md" $(DEVNUL)) & (if exist "$(SRC_DIR)\$(BUILD_DIR)\check-refs-claims.md" del /q "$(SRC_DIR)\$(BUILD_DIR)\check-refs-claims.md" $(DEVNUL)) || true
  RM_SLIDES_SAVE_ERR = del /q "$(SLIDES_DIR)\$(BUILD_DIR)\*-SAVE-ERROR" $(DEVNUL) || true
  RM_SLIDES_PREVIEWS = if exist "$(SLIDES_DIR)\$(BUILD_DIR)\previews" rmdir /s /q "$(SLIDES_DIR)\$(BUILD_DIR)\previews" $(DEVNUL) || true
  RM_SLIDES_ROTEIRO = if exist "$(SLIDES_DIR)\$(BUILD_DIR)\roteiro-fala.md" del /q "$(SLIDES_DIR)\$(BUILD_DIR)\roteiro-fala.md" $(DEVNUL) || true
else
  WHICH = which
  DEVNUL = >/dev/null 2>&1
  SET_LOG_WIDTH = max_print_line=10000
  RM_SAVE_ERR = rm -f "$(SRC_DIR)/$(BUILD_DIR)"/*-SAVE-ERROR $(DEVNUL) || true
  RM_PREVIEWS = rm -rf "$(SRC_DIR)/$(BUILD_DIR)/previews" $(DEVNUL) || true
  RM_CHECK_REFS = rm -f "$(SRC_DIR)/$(BUILD_DIR)/.check-refs-cache.json" "$(SRC_DIR)/$(BUILD_DIR)/check-refs-report.md" "$(SRC_DIR)/$(BUILD_DIR)/check-refs-claims.md" $(DEVNUL) || true
  RM_SLIDES_SAVE_ERR = rm -f "$(SLIDES_DIR)/$(BUILD_DIR)"/*-SAVE-ERROR $(DEVNUL) || true
  RM_SLIDES_PREVIEWS = rm -rf "$(SLIDES_DIR)/$(BUILD_DIR)/previews" $(DEVNUL) || true
  RM_SLIDES_ROTEIRO = rm -f "$(SLIDES_DIR)/$(BUILD_DIR)/roteiro-fala.md" $(DEVNUL) || true
endif

# Variáveis do projeto
SRC_DIR = src
MAIN_FILE = main.tex
BUILD_DIR = build
FIGURES_DIR = $(SRC_DIR)/figuras
SLIDES_DIR = slides
SLIDES_FILE = apresentacao.tex

MMD_FILES = $(wildcard $(FIGURES_DIR)/*.mmd $(FIGURES_DIR)/diagramas/*.mmd)
PDF_FIGURES = $(MMD_FILES:.mmd=.pdf)

# Comandos de build usando latexmk
# O latexmk resolve todas as dependências e múltiplas compilações
# max_print_line=10000 evita quebra de caminhos de arquivo na coluna 79 do main.log
BUILD_CMD = $(SET_LOG_WIDTH) latexmk -pdf -silent -interaction=nonstopmode -outdir=$(BUILD_DIR) -cd $(SRC_DIR)/$(MAIN_FILE)
SLIDES_CMD = $(SET_LOG_WIDTH) latexmk -pdf -silent -interaction=nonstopmode -outdir=$(BUILD_DIR) -cd $(SLIDES_DIR)/$(SLIDES_FILE)
CLEAN_CMD = latexmk -c -outdir=$(BUILD_DIR) -cd $(SRC_DIR)/$(MAIN_FILE)
CLEAN_ALL_CMD = latexmk -C -outdir=$(BUILD_DIR) -cd $(SRC_DIR)/$(MAIN_FILE)
SLIDES_CLEAN_CMD = latexmk -c -outdir=$(BUILD_DIR) -cd $(SLIDES_DIR)/$(SLIDES_FILE)
SLIDES_CLEAN_ALL_CMD = latexmk -C -outdir=$(BUILD_DIR) -cd $(SLIDES_DIR)/$(SLIDES_FILE)

# Targets principais
.PHONY: all build figures check check-refs verify doctor preview slides slides-check slides-roteiro slides-clean slides-cleanall slides-all portal diff add-ref init banca update clean cleanall help check-node

all: figures build clean

build:
	@echo "Compilando $(MAIN_FILE)..."
	@$(BUILD_CMD)
	@echo "Compilação concluída. PDF gerado em $(SRC_DIR)/$(BUILD_DIR)/"

check-node:
	@$(WHICH) npx $(DEVNUL) || (echo "[AVISO] Node.js/npx não encontrado. Instale o Node.js para compilar diagramas via 'make figures', ou exporte em https://mermaid.live" && exit 1)

figures: check-node $(PDF_FIGURES)
	@echo "Processamento de figuras concluído."

$(FIGURES_DIR)/%.pdf: $(FIGURES_DIR)/%.mmd
	@echo "Compilando $< -> $@..."
	@npx -y @mermaid-js/mermaid-cli -i "$<" -o "$@" -b transparent
	@-$(WHICH) pdfcrop $(DEVNUL) && pdfcrop "$@" "$@" $(DEVNUL) || true

$(FIGURES_DIR)/diagramas/%.pdf: $(FIGURES_DIR)/diagramas/%.mmd
	@echo "Compilando $< -> $@..."
	@npx -y @mermaid-js/mermaid-cli -i "$<" -o "$@" -b transparent
	@-$(WHICH) pdfcrop $(DEVNUL) && pdfcrop "$@" "$@" $(DEVNUL) || true

check:
	@node scripts/check.js $(ARGS)

check-refs:
	@node scripts/check_refs.js $(ARGS)

verify: check

doctor:
	@node scripts/doctor.js $(ARGS)

preview:
	@node scripts/preview_page.js $(PAGES) $(ARGS)

slides:
	@echo "Compilando slides da banca ($(SLIDES_DIR)/$(SLIDES_FILE))..."
	@$(SLIDES_CMD)
	@echo "Slides compilados em $(SLIDES_DIR)/$(BUILD_DIR)/apresentacao.pdf"

slides-check:
	@node scripts/check_slides.js $(ARGS)

slides-roteiro:
	@node scripts/check_slides.js --no-build --roteiro $(ARGS)

slides-clean:
	@echo "Limpando arquivos auxiliares dos slides..."
	@-$(SLIDES_CLEAN_CMD)
	@-$(RM_SLIDES_SAVE_ERR)
	@-$(RM_SLIDES_PREVIEWS)
	@echo "Limpeza de auxiliares dos slides concluída (apresentacao.pdf e roteiro-fala.md preservados)."

slides-cleanall:
	@echo "Limpando todos os arquivos gerados dos slides (incluindo PDF e roteiro)..."
	@-$(SLIDES_CLEAN_ALL_CMD)
	@-$(RM_SLIDES_SAVE_ERR)
	@-$(RM_SLIDES_PREVIEWS)
	@-$(RM_SLIDES_ROTEIRO)
	@echo "Limpeza total dos slides concluída."

slides-all:
	@echo "=== [1/4] Compilando Slides da Banca ==="
	@$(MAKE) slides
	@echo "=== [2/4] Auditando Slides ==="
	@node scripts/check_slides.js --no-build $(ARGS)
	@echo "=== [3/4] Gerando Roteiro de Fala ==="
	@node scripts/check_slides.js --no-build --roteiro $(ARGS)
	@echo "=== [4/4] Limpando Arquivos Auxiliares dos Slides ==="
	@$(MAKE) slides-clean
	@echo "Pipeline dos slides concluído: $(SLIDES_DIR)/$(BUILD_DIR)/apresentacao.pdf e roteiro-fala.md"

portal:
	@node scripts/build_portal.js $(ARGS)

diff:
	@node scripts/diff_report.js $(ARGS)

add-ref:
	@node scripts/add_doi.js $(DOI) $(ARGS)

init:
	@node scripts/init_project.js $(ARGS)

banca:
	@node scripts/banca.js $(ARGS)

update:
	@node scripts/update_template.js $(ARGS)

clean:
	@echo "Limpando arquivos auxiliares..."
	@-$(CLEAN_CMD)
	@-$(RM_SAVE_ERR)
	@-$(RM_PREVIEWS)
	@echo "Limpeza de arquivos auxiliares concluída."

cleanall:
	@echo "Limpando todos os arquivos gerados (incluindo PDF)..."
	@-$(CLEAN_ALL_CMD)
	@-$(RM_SAVE_ERR)
	@-$(RM_PREVIEWS)
	@-$(RM_CHECK_REFS)
	@echo "Limpeza total concluída."

help:
	@echo "Opções do Makefile:"
	@echo "  make build           - Compila o projeto LaTeX gerando o PDF final de forma enxuta."
	@echo "  make figures         - Compila os diagramas Mermaid (.mmd) em PDF na pasta src/figuras/."
	@echo "  make check           - Executa o diagnóstico de build, layout, geometria do PDF e ABNT."
	@echo "  make check-refs      - Audita DOIs, retratações e afirmações (--claims / --strict / --md)."
	@echo "  make doctor          - Verifica todas as dependências (LaTeX, Biber, Perl, Node, Poppler, Beamer)."
	@echo "  make preview         - Renderiza páginas do PDF em PNG (ex: make preview PAGES=14-16 ou ARGS=--issues)."
	@echo "  make slides          - Compila os slides Beamer da banca em slides/build/apresentacao.pdf."
	@echo "  make slides-check    - Audita slides Beamer (log, ativos, links, \note e --strict)."
	@echo "  make slides-roteiro  - Gera roteiro de fala em slides/build/roteiro-fala.md via \note."
	@echo "  make slides-all      - Executa slides -> slides-check -> slides-roteiro -> slides-clean."
	@echo "  make slides-clean    - Remove auxiliares e previews dos slides (preserva PDF e roteiro)."
	@echo "  make slides-cleanall - Remove todos os artefatos dos slides (PDF, previews e roteiro)."
	@echo "  make portal          - Gera o portal web interativo dinâmico em public/ (para GitHub Pages)."
	@echo "  make diff            - Exibe word-diff por seção e gera relatório visual (--html / --md)."
	@echo "  make add-ref         - Importa referência ABNT via DOI para src/referencias.bib (DOI=...)."
	@echo "  make init            - Assistente de início (TCC 1 projeto ou TCC 2 final + README)."
	@echo "  make banca           - Ecossistema da banca (init, fetch, import-lattes, sync, crossref)."
	@echo "  make update          - Atualiza o template com segurança (--auto / --dry-run / --prune-backups)."
	@echo "  make all             - Executa figures -> build -> clean (pipeline completo)."
	@echo "  make clean           - Remove arquivos temporários (.aux, .log, etc) e previews."
	@echo "  make cleanall        - Remove todos os arquivos gerados (incluindo .pdf e previews)."
	@echo "  make help            - Exibe esta mensagem de ajuda."


