# Variáveis de detecção de SO
ifeq ($(OS),Windows_NT)
  WHICH = where
  DEVNUL = >nul 2>&1
  NOOP = ver >nul
  SET_LOG_WIDTH = set max_print_line=10000 &&
  RM_SAVE_ERR = del /q "$(SRC_DIR)\$(BUILD_DIR)\*-SAVE-ERROR" $(DEVNUL) || $(NOOP)
  RM_PREVIEWS = if exist "$(SRC_DIR)\$(BUILD_DIR)\previews" rmdir /s /q "$(SRC_DIR)\$(BUILD_DIR)\previews" $(DEVNUL) || $(NOOP)
  RM_CHECK_REFS = (if exist "$(SRC_DIR)\$(BUILD_DIR)\.check-refs-cache.json" del /q "$(SRC_DIR)\$(BUILD_DIR)\.check-refs-cache.json" $(DEVNUL)) & (if exist "$(SRC_DIR)\$(BUILD_DIR)\check-refs-report.md" del /q "$(SRC_DIR)\$(BUILD_DIR)\check-refs-report.md" $(DEVNUL)) & (if exist "$(SRC_DIR)\$(BUILD_DIR)\check-refs-claims.md" del /q "$(SRC_DIR)\$(BUILD_DIR)\check-refs-claims.md" $(DEVNUL)) || $(NOOP)
  RM_SLIDES_SAVE_ERR = del /q "$(SLIDES_DIR)\$(BUILD_DIR)\*-SAVE-ERROR" "$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao\*-SAVE-ERROR" "$(SLIDES_DIR)\$(BUILD_DIR)\notas\*-SAVE-ERROR" $(DEVNUL) || $(NOOP)
  RM_SLIDES_EXTRA_AUX = del /q $(foreach e,aux bbl bcf blg fdb_latexmk fls log nav out run.xml snm toc vrb,"$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao\*.$(e)" "$(SLIDES_DIR)\$(BUILD_DIR)\notas\*.$(e)") $(DEVNUL) || $(NOOP)
  RM_SLIDES_PREVIEWS = (if exist "$(SLIDES_DIR)\$(BUILD_DIR)\previews" rmdir /s /q "$(SLIDES_DIR)\$(BUILD_DIR)\previews" $(DEVNUL)) & (if exist "$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao\previews" rmdir /s /q "$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao\previews" $(DEVNUL)) & (if exist "$(SLIDES_DIR)\$(BUILD_DIR)\notas\previews" rmdir /s /q "$(SLIDES_DIR)\$(BUILD_DIR)\notas\previews" $(DEVNUL)) || $(NOOP)
  RM_SLIDES_ROTEIRO = (if exist "$(SLIDES_DIR)\$(BUILD_DIR)\roteiro-fala.md" del /q "$(SLIDES_DIR)\$(BUILD_DIR)\roteiro-fala.md" $(DEVNUL)) & (if exist "$(SLIDES_DIR)\$(BUILD_DIR)\notas\roteiro-fala.md" del /q "$(SLIDES_DIR)\$(BUILD_DIR)\notas\roteiro-fala.md" $(DEVNUL)) || $(NOOP)
  RM_SLIDES_NOTAS_ENTRY = if exist "$(SLIDES_DIR)\_notas_entry.tex" del /q "$(SLIDES_DIR)\_notas_entry.tex" $(DEVNUL) || $(NOOP)
  RM_SLIDES_BUILD_ALL = if exist "$(SLIDES_DIR)\$(BUILD_DIR)" rmdir /s /q "$(SLIDES_DIR)\$(BUILD_DIR)" $(DEVNUL) || $(NOOP)
  MKDIR_SLIDES_APRES = if not exist "$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao" mkdir "$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao"
  MKDIR_SLIDES_NOTAS = if not exist "$(SLIDES_DIR)\$(BUILD_DIR)\notas" mkdir "$(SLIDES_DIR)\$(BUILD_DIR)\notas"
  SYNC_SLIDES_RES_APRES = $(foreach e,mp4 webm mkv mov,(if exist "$(SLIDES_DIR)\resources\*.$(e)" copy /y "$(SLIDES_DIR)\resources\*.$(e)" "$(SLIDES_DIR)\$(BUILD_DIR)\apresentacao\" $(DEVNUL)) &) $(NOOP)
  SYNC_SLIDES_RES_NOTAS = $(foreach e,mp4 webm mkv mov,(if exist "$(SLIDES_DIR)\resources\*.$(e)" copy /y "$(SLIDES_DIR)\resources\*.$(e)" "$(SLIDES_DIR)\$(BUILD_DIR)\notas\" $(DEVNUL)) &) $(NOOP)
  FORCE_NOTAS_FLAG = $(shell if exist "$(SLIDES_DIR)\$(BUILD_DIR)\notas\.notes-mode" (findstr /x /i "$(NOTES_MODE)" "$(SLIDES_DIR)\$(BUILD_DIR)\notas\.notes-mode" >nul 2>nul || echo -g) else (echo -g))
  SAVE_NOTAS_MODE = > "$(SLIDES_DIR)\$(BUILD_DIR)\notas\.notes-mode" echo $(NOTES_MODE)
else
  WHICH = which
  DEVNUL = >/dev/null 2>&1
  NOOP = true
  SET_LOG_WIDTH = max_print_line=10000
  RM_SAVE_ERR = rm -f "$(SRC_DIR)/$(BUILD_DIR)"/*-SAVE-ERROR $(DEVNUL) || $(NOOP)
  RM_PREVIEWS = rm -rf "$(SRC_DIR)/$(BUILD_DIR)/previews" $(DEVNUL) || $(NOOP)
  RM_CHECK_REFS = rm -f "$(SRC_DIR)/$(BUILD_DIR)/.check-refs-cache.json" "$(SRC_DIR)/$(BUILD_DIR)/check-refs-report.md" "$(SRC_DIR)/$(BUILD_DIR)/check-refs-claims.md" $(DEVNUL) || $(NOOP)
  RM_SLIDES_SAVE_ERR = rm -f "$(SLIDES_DIR)/$(BUILD_DIR)"/*-SAVE-ERROR "$(SLIDES_DIR)/$(BUILD_DIR)/apresentacao"/*-SAVE-ERROR "$(SLIDES_DIR)/$(BUILD_DIR)/notas"/*-SAVE-ERROR $(DEVNUL) || $(NOOP)
  RM_SLIDES_EXTRA_AUX = rm -f $(foreach e,aux bbl bcf blg fdb_latexmk fls log nav out run.xml snm toc vrb,"$(SLIDES_DIR)/$(BUILD_DIR)/apresentacao"/*.$(e) "$(SLIDES_DIR)/$(BUILD_DIR)/notas"/*.$(e)) $(DEVNUL) || $(NOOP)
  RM_SLIDES_PREVIEWS = rm -rf "$(SLIDES_DIR)/$(BUILD_DIR)/previews" "$(SLIDES_DIR)/$(BUILD_DIR)/apresentacao/previews" "$(SLIDES_DIR)/$(BUILD_DIR)/notas/previews" $(DEVNUL) || $(NOOP)
  RM_SLIDES_ROTEIRO = rm -f "$(SLIDES_DIR)/$(BUILD_DIR)/roteiro-fala.md" "$(SLIDES_DIR)/$(BUILD_DIR)/notas/roteiro-fala.md" $(DEVNUL) || $(NOOP)
  RM_SLIDES_NOTAS_ENTRY = rm -f "$(SLIDES_DIR)/_notas_entry.tex" $(DEVNUL) || $(NOOP)
  RM_SLIDES_BUILD_ALL = rm -rf "$(SLIDES_DIR)/$(BUILD_DIR)" $(DEVNUL) || $(NOOP)
  MKDIR_SLIDES_APRES = mkdir -p "$(SLIDES_DIR)/$(BUILD_DIR)/apresentacao"
  MKDIR_SLIDES_NOTAS = mkdir -p "$(SLIDES_DIR)/$(BUILD_DIR)/notas"
  SYNC_SLIDES_RES_APRES = for ext in mp4 webm mkv mov; do for f in "$(SLIDES_DIR)/resources"/*.$$ext; do [ -f "$$f" ] && cp -f "$$f" "$(SLIDES_DIR)/$(BUILD_DIR)/apresentacao/" || $(NOOP); done; done
  SYNC_SLIDES_RES_NOTAS = for ext in mp4 webm mkv mov; do for f in "$(SLIDES_DIR)/resources"/*.$$ext; do [ -f "$$f" ] && cp -f "$$f" "$(SLIDES_DIR)/$(BUILD_DIR)/notas/" || $(NOOP); done; done
  FORCE_NOTAS_FLAG = $(shell [ -f "$(SLIDES_DIR)/$(BUILD_DIR)/notas/.notes-mode" ] && grep -Fixq "$(NOTES_MODE)" "$(SLIDES_DIR)/$(BUILD_DIR)/notas/.notes-mode" || echo -g)
  SAVE_NOTAS_MODE = echo "$(NOTES_MODE)" > "$(SLIDES_DIR)/$(BUILD_DIR)/notas/.notes-mode"
endif

# Variáveis do projeto
SRC_DIR = src
MAIN_FILE = main.tex
BUILD_DIR = build
FIGURES_DIR = $(SRC_DIR)/figuras
SLIDES_DIR = slides
SLIDES_FILE = apresentacao.tex
SLIDES_APRES_DIR = $(BUILD_DIR)/apresentacao
SLIDES_NOTAS_DIR = $(BUILD_DIR)/notas
NOTES_MODE ?= secondscreen

MMD_FILES = $(wildcard $(FIGURES_DIR)/*.mmd $(FIGURES_DIR)/diagramas/*.mmd)
PDF_FIGURES = $(MMD_FILES:.mmd=.pdf)

# Comandos de build usando latexmk
# O latexmk resolve todas as dependências e múltiplas compilações
# max_print_line=10000 evita quebra de caminhos de arquivo na coluna 79 do main.log
BUILD_CMD = $(SET_LOG_WIDTH) latexmk -pdf -silent -interaction=nonstopmode -outdir=$(BUILD_DIR) -cd $(SRC_DIR)/$(MAIN_FILE)
SLIDES_CMD = $(SET_LOG_WIDTH) latexmk -pdf -silent -interaction=nonstopmode -outdir=$(SLIDES_APRES_DIR) -cd $(SLIDES_DIR)/$(SLIDES_FILE)
SLIDES_NOTAS_CMD = $(SET_LOG_WIDTH) latexmk -pdf -silent -interaction=nonstopmode $(FORCE_NOTAS_FLAG) -usepretex="\def\ifscomnotas{1}\def\ifsnotamodo{$(NOTES_MODE)}" -outdir=$(SLIDES_NOTAS_DIR) -jobname=apresentacao-notas -cd $(SLIDES_DIR)/$(SLIDES_FILE)
CLEAN_CMD = latexmk -c -outdir=$(BUILD_DIR) -cd $(SRC_DIR)/$(MAIN_FILE)
CLEAN_ALL_CMD = latexmk -C -outdir=$(BUILD_DIR) -cd $(SRC_DIR)/$(MAIN_FILE)
SLIDES_CLEAN_CMD = latexmk -c -outdir=$(SLIDES_APRES_DIR) -cd $(SLIDES_DIR)/$(SLIDES_FILE)
SLIDES_NOTAS_CLEAN_CMD = latexmk -c -outdir=$(SLIDES_NOTAS_DIR) -jobname=apresentacao-notas -cd $(SLIDES_DIR)/$(SLIDES_FILE)
SLIDES_CLEAN_ALL_CMD = latexmk -C -outdir=$(SLIDES_APRES_DIR) -cd $(SLIDES_DIR)/$(SLIDES_FILE)

# Targets principais
.PHONY: all build figures check check-refs verify doctor preview slides slides-notas slides-check slides-roteiro slides-clean slides-cleanall slides-all portal diff add-ref init banca update clean cleanall help check-node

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
	@-$(WHICH) pdfcrop $(DEVNUL) && pdfcrop "$@" "$@" $(DEVNUL) || $(NOOP)

$(FIGURES_DIR)/diagramas/%.pdf: $(FIGURES_DIR)/diagramas/%.mmd
	@echo "Compilando $< -> $@..."
	@npx -y @mermaid-js/mermaid-cli -i "$<" -o "$@" -b transparent
	@-$(WHICH) pdfcrop $(DEVNUL) && pdfcrop "$@" "$@" $(DEVNUL) || $(NOOP)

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
	@echo "Compilando slides da banca SEM notas ($(SLIDES_DIR)/$(SLIDES_FILE))..."
	@$(MKDIR_SLIDES_APRES)
	@$(SLIDES_CMD)
	@$(SYNC_SLIDES_RES_APRES)
	@echo "Slides sem notas compilados em $(SLIDES_DIR)/$(SLIDES_APRES_DIR)/apresentacao.pdf"

slides-notas:
	@echo "Compilando slides da banca COM notas (modo: $(NOTES_MODE))..."
	@$(MKDIR_SLIDES_NOTAS)
	@$(SLIDES_NOTAS_CMD)
	@$(SAVE_NOTAS_MODE)
	@$(SYNC_SLIDES_RES_NOTAS)
	@echo "Slides com notas compilados em $(SLIDES_DIR)/$(SLIDES_NOTAS_DIR)/apresentacao-notas.pdf"

slides-check:
	@node scripts/check_slides.js $(ARGS)

slides-roteiro:
	@node scripts/check_slides.js --no-build --roteiro $(ARGS)

slides-clean:
	@echo "Limpando arquivos auxiliares dos slides (sem notas e com notas)..."
	@-$(SLIDES_CLEAN_CMD)
	@-$(SLIDES_NOTAS_CLEAN_CMD)
	@-$(RM_SLIDES_EXTRA_AUX)
	@-$(RM_SLIDES_NOTAS_ENTRY)
	@-$(RM_SLIDES_SAVE_ERR)
	@-$(RM_SLIDES_PREVIEWS)
	@echo "Limpeza concluída (PDFs finais, mídias de resources/ e roteiro-fala.md preservados)."

slides-cleanall:
	@echo "Limpando toda a pasta slides/build/ (slides/resources/ preservada)..."
	@-$(RM_SLIDES_NOTAS_ENTRY)
	@-$(RM_SLIDES_BUILD_ALL)
	@echo "Limpeza total dos slides concluída."

slides-all:
	@echo "=== [1/5] Compilando Slides SEM Notas ==="
	@$(MAKE) slides
	@echo "=== [2/5] Compilando Slides COM Notas (modo: $(NOTES_MODE)) ==="
	@$(MAKE) slides-notas NOTES_MODE=$(NOTES_MODE)
	@echo "=== [3/5] Auditando Slides (normal + notas) ==="
	@node scripts/check_slides.js --no-build --all $(ARGS)
	@echo "=== [4/5] Gerando Roteiro de Fala ==="
	@node scripts/check_slides.js --no-build --roteiro $(ARGS)
	@echo "=== [5/5] Limpando Arquivos Auxiliares dos Slides ==="
	@$(MAKE) slides-clean
	@echo "Pipeline concluído:"
	@echo "  Sem notas: $(SLIDES_DIR)/$(SLIDES_APRES_DIR)/apresentacao.pdf"
	@echo "  Com notas: $(SLIDES_DIR)/$(SLIDES_NOTAS_DIR)/apresentacao-notas.pdf"
	@echo "  Roteiro:   $(SLIDES_DIR)/$(BUILD_DIR)/roteiro-fala.md"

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
	@echo "  make slides          - Compila os slides SEM notas em slides/build/apresentacao/apresentacao.pdf."
	@echo "  make slides-notas    - Compila os slides COM notas em slides/build/notas/apresentacao-notas.pdf (NOTES_MODE=secondscreen|intercalado)."
	@echo "  make slides-check    - Audita slides Beamer (--normal|--notas|--secondscreen|--intercalado|--all|--strict)."
	@echo "  make slides-roteiro  - Gera roteiro de fala em slides/build/roteiro-fala.md."
	@echo "  make slides-all      - Executa slides -> slides-notas -> slides-check -> slides-roteiro -> slides-clean."
	@echo "  make slides-clean    - Remove auxiliares e previews de ambos os builds (preserva PDFs, mídias e roteiro)."
	@echo "  make slides-cleanall - Remove toda a pasta slides/build/ (preserva slides/resources/)."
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


