@echo off
setlocal

set SRC_DIR=src
set MAIN_FILE=main.tex
set BUILD_DIR=build
set FIGURES_DIR=%SRC_DIR%\figuras
set SLIDES_DIR=slides
set SLIDES_FILE=apresentacao.tex

if "%1"=="" goto build
if "%1"=="build" goto build
if "%1"=="figures" goto figures
if "%1"=="check" goto check
if "%1"=="check-refs" goto checkrefs
if "%1"=="verify" goto check
if "%1"=="doctor" goto doctor
if "%1"=="preview" goto preview
if "%1"=="slides" goto slides
if "%1"=="slides-notas" goto slidesnotas
if "%1"=="slides-check" goto slidescheck
if "%1"=="slides-roteiro" goto slidesroteiro
if "%1"=="slides-clean" goto slidesclean
if "%1"=="slides-cleanall" goto slidescleanall
if "%1"=="slides-all" goto slidesall
if "%1"=="portal" goto portal
if "%1"=="diff" goto diff
if "%1"=="add-ref" goto addref
if "%1"=="init" goto init
if "%1"=="banca" goto banca
if "%1"=="update" goto update
if "%1"=="all" goto all
if "%1"=="clean" goto clean
if "%1"=="cleanall" goto cleanall
if "%1"=="help" goto help

echo Comando invalido: "%1". Use "make.bat help" para opcoes.
exit /b 1

:all
echo === [1/3] Processando Figuras ===
call :figures
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Interrompendo pipeline em figures devido a erro.
    exit /b %ERRORLEVEL%
)
echo.
echo === [2/3] Compilando LaTeX ===
call :build
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Interrompendo pipeline em build devido a erro.
    exit /b %ERRORLEVEL%
)
echo.
echo === [3/3] Limpando Arquivos Auxiliares ===
call :clean
echo.
echo ========================================================
echo Pipeline concluido com sucesso!
echo PDF final disponivel em: %SRC_DIR%\%BUILD_DIR%\%MAIN_FILE:~0,-4%.pdf
echo ========================================================
goto :eof

:figures
echo Verificando dependencias para diagramas...
where npx >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js/npx nao foi encontrado no sistema.
    echo Para compilar diagramas Mermaid automaticamente, instale o Node.js: https://nodejs.org/
    echo Alternativa sem Node: exporte o diagrama em PDF via https://mermaid.live e salve em %FIGURES_DIR%\
    exit /b 1
)

set HAS_MMD=0
for %%f in ("%FIGURES_DIR%\*.mmd" "%FIGURES_DIR%\diagramas\*.mmd") do (
    if exist "%%f" (
        set HAS_MMD=1
        echo Compilando %%~nxf -^> %%~nf.pdf...
        call npx -y @mermaid-js/mermaid-cli -i "%%f" -o "%%~dpnf.pdf" -b transparent
        where pdfcrop >nul 2>nul
        if %ERRORLEVEL% EQU 0 (
            call pdfcrop "%%~dpnf.pdf" "%%~dpnf.pdf" >nul 2>nul
        )
    )
)

if "%HAS_MMD%"=="0" (
    echo Nenhum diagrama .mmd encontrado em %FIGURES_DIR%\.
) else (
    echo Diagramas processados com sucesso em %FIGURES_DIR%\.
)
goto :eof

:build
echo Compilando %MAIN_FILE%...
set max_print_line=10000
latexmk -pdf -silent -interaction=nonstopmode -outdir=%BUILD_DIR% -cd %SRC_DIR%\%MAIN_FILE%
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Falha na compilacao do LaTeX. Execute '.\make.bat check --no-build' para ver detalhes.
    exit /b %ERRORLEVEL%
)
echo Compilacao concluida. PDF gerado na pasta %SRC_DIR%\%BUILD_DIR%\
goto :eof

:check
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para executar o diagnostico e auditoria ABNT, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\check.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:checkrefs
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para auditar referencias, DOIs e retratacoes, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\check_refs.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:doctor
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para executar o diagnostico completo de dependencias, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\doctor.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:preview
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para gerar previas em PNG, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\preview_page.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:slides
echo Compilando slides da banca SEM notas (%SLIDES_DIR%\%SLIDES_FILE%)...
if not exist "%SLIDES_DIR%\%BUILD_DIR%\apresentacao" mkdir "%SLIDES_DIR%\%BUILD_DIR%\apresentacao"
set max_print_line=10000
latexmk -pdf -silent -interaction=nonstopmode -outdir=%BUILD_DIR%/apresentacao -cd %SLIDES_DIR%\%SLIDES_FILE%
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Falha na compilacao dos slides sem notas. Verifique %SLIDES_DIR%\%BUILD_DIR%\apresentacao\apresentacao.log.
    exit /b %ERRORLEVEL%
)
for %%E in (mp4 webm mkv mov) do (
    if exist "%SLIDES_DIR%\resources\*.%%E" copy /y "%SLIDES_DIR%\resources\*.%%E" "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\" >nul 2>nul
)
echo Slides sem notas gerados com sucesso em: %SLIDES_DIR%\%BUILD_DIR%\apresentacao\apresentacao.pdf
goto :eof

:slidesnotas
set NOTES_MODE=secondscreen
if /i "%2"=="intercalado" set NOTES_MODE=intercalado
if /i "%2"=="secondscreen" set NOTES_MODE=secondscreen
if /i "%2"=="--intercalado" set NOTES_MODE=intercalado
echo Compilando slides da banca COM notas (modo: %NOTES_MODE%)...
if not exist "%SLIDES_DIR%\%BUILD_DIR%\notas" mkdir "%SLIDES_DIR%\%BUILD_DIR%\notas"
set FORCE_NOTAS=-g
if exist "%SLIDES_DIR%\%BUILD_DIR%\notas\.notes-mode" (
    findstr /x /i "%NOTES_MODE%" "%SLIDES_DIR%\%BUILD_DIR%\notas\.notes-mode" >nul 2>nul && set FORCE_NOTAS=
)
set max_print_line=10000
latexmk -pdf -silent -interaction=nonstopmode %FORCE_NOTAS% -usepretex="\def\ifscomnotas{1}\def\ifsnotamodo{%NOTES_MODE%}" -outdir=%BUILD_DIR%/notas -jobname=apresentacao-notas -cd %SLIDES_DIR%\%SLIDES_FILE%
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Falha na compilacao dos slides com notas. Verifique %SLIDES_DIR%\%BUILD_DIR%\notas\apresentacao-notas.log.
    exit /b %ERRORLEVEL%
)
> "%SLIDES_DIR%\%BUILD_DIR%\notas\.notes-mode" echo %NOTES_MODE%
for %%E in (mp4 webm mkv mov) do (
    if exist "%SLIDES_DIR%\resources\*.%%E" copy /y "%SLIDES_DIR%\resources\*.%%E" "%SLIDES_DIR%\%BUILD_DIR%\notas\" >nul 2>nul
)
echo Slides com notas gerados com sucesso em: %SLIDES_DIR%\%BUILD_DIR%\notas\apresentacao-notas.pdf
goto :eof

:slidescheck
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para auditar os slides Beamer, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\check_slides.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:slidesroteiro
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para gerar o roteiro de fala dos slides, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\check_slides.js --no-build --roteiro %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:slidesclean
echo Limpando arquivos auxiliares dos slides (sem notas e com notas)...
latexmk -c -outdir=%BUILD_DIR%/apresentacao -cd %SLIDES_DIR%\%SLIDES_FILE%
latexmk -c -outdir=%BUILD_DIR%/notas -jobname=apresentacao-notas -cd %SLIDES_DIR%\%SLIDES_FILE%
for %%E in (aux bbl bcf blg fdb_latexmk fls log nav out run.xml snm toc vrb) do (
    if exist "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\*.%%E" del /q "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\*.%%E" >nul 2>nul
    if exist "%SLIDES_DIR%\%BUILD_DIR%\notas\*.%%E" del /q "%SLIDES_DIR%\%BUILD_DIR%\notas\*.%%E" >nul 2>nul
)
if exist "%SLIDES_DIR%\_notas_entry.tex" del /q "%SLIDES_DIR%\_notas_entry.tex" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%\*-SAVE-ERROR" del /q "%SLIDES_DIR%\%BUILD_DIR%\*-SAVE-ERROR" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\*-SAVE-ERROR" del /q "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\*-SAVE-ERROR" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%\notas\*-SAVE-ERROR" del /q "%SLIDES_DIR%\%BUILD_DIR%\notas\*-SAVE-ERROR" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%\previews" rmdir /s /q "%SLIDES_DIR%\%BUILD_DIR%\previews" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\previews" rmdir /s /q "%SLIDES_DIR%\%BUILD_DIR%\apresentacao\previews" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%\notas\previews" rmdir /s /q "%SLIDES_DIR%\%BUILD_DIR%\notas\previews" >nul 2>nul
echo Limpeza concluida (PDFs finais, midias de resources/ e roteiro-fala.md preservados).
goto :eof

:slidescleanall
echo Limpando toda a pasta %SLIDES_DIR%\%BUILD_DIR%\ (pasta %SLIDES_DIR%\resources\ preservada)...
if exist "%SLIDES_DIR%\_notas_entry.tex" del /q "%SLIDES_DIR%\_notas_entry.tex" >nul 2>nul
if exist "%SLIDES_DIR%\%BUILD_DIR%" rmdir /s /q "%SLIDES_DIR%\%BUILD_DIR%" >nul 2>nul
echo Limpeza total dos slides concluida.
goto :eof

:slidesall
set ALL_NOTES_MODE=secondscreen
set ALL_CHECK_ARGS=%2 %3 %4 %5 %6 %7 %8
if /i "%2"=="intercalado" (
    set ALL_NOTES_MODE=intercalado
    set ALL_CHECK_ARGS=%3 %4 %5 %6 %7 %8 %9
)
if /i "%2"=="secondscreen" (
    set ALL_NOTES_MODE=secondscreen
    set ALL_CHECK_ARGS=%3 %4 %5 %6 %7 %8 %9
)
echo === [1/5] Compilando Slides SEM Notas ===
call :slides
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Interrompendo slides-all em slides devido a erro.
    exit /b %ERRORLEVEL%
)
echo.
echo === [2/5] Compilando Slides COM Notas (modo: %ALL_NOTES_MODE%) ===
call :slidesnotas slides-notas %ALL_NOTES_MODE%
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Interrompendo slides-all em slides-notas devido a erro.
    exit /b %ERRORLEVEL%
)
echo.
echo === [3/5] Auditando Slides (normal + notas) ===
call :slidescheck slides-check --no-build --all %ALL_CHECK_ARGS%
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Interrompendo slides-all em slides-check devido a erro.
    exit /b %ERRORLEVEL%
)
echo.
echo === [4/5] Gerando Roteiro de Fala ===
call :slidesroteiro slides-roteiro %ALL_CHECK_ARGS%
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Interrompendo slides-all em slides-roteiro devido a erro.
    exit /b %ERRORLEVEL%
)
echo.
echo === [5/5] Limpando Arquivos Auxiliares dos Slides ===
call :slidesclean
echo.
echo ========================================================
echo Pipeline dos slides concluido com sucesso!
echo Sem notas: %SLIDES_DIR%\%BUILD_DIR%\apresentacao\apresentacao.pdf
echo Com notas: %SLIDES_DIR%\%BUILD_DIR%\notas\apresentacao-notas.pdf
echo Roteiro:   %SLIDES_DIR%\%BUILD_DIR%\roteiro-fala.md
echo ========================================================
goto :eof

:portal
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para gerar o portal web, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\build_portal.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:diff
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para gerar o relatorio de mudancas, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\diff_report.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:addref
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para importar referencias via DOI, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\add_doi.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:init
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    exit /b 1
)
node scripts\init_project.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:banca
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    exit /b 1
)
node scripts\banca.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:update
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] Node.js nao foi encontrado no sistema.
    echo Para atualizar o template automaticamente, instale o Node.js: https://nodejs.org/
    exit /b 1
)
node scripts\update_template.js %2 %3 %4 %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:clean
echo Limpando arquivos auxiliares...
latexmk -c -outdir=%BUILD_DIR% -cd %SRC_DIR%\%MAIN_FILE%
if exist "%SRC_DIR%\%BUILD_DIR%\*-SAVE-ERROR" del /q "%SRC_DIR%\%BUILD_DIR%\*-SAVE-ERROR" >nul 2>nul
if exist "%SRC_DIR%\%BUILD_DIR%\previews" rmdir /s /q "%SRC_DIR%\%BUILD_DIR%\previews" >nul 2>nul
echo Limpeza de arquivos auxiliares concluida.
goto :eof

:cleanall
echo Limpando todos os arquivos gerados (incluindo PDF)...
latexmk -C -outdir=%BUILD_DIR% -cd %SRC_DIR%\%MAIN_FILE%
if exist "%SRC_DIR%\%BUILD_DIR%\*-SAVE-ERROR" del /q "%SRC_DIR%\%BUILD_DIR%\*-SAVE-ERROR" >nul 2>nul
if exist "%SRC_DIR%\%BUILD_DIR%\previews" rmdir /s /q "%SRC_DIR%\%BUILD_DIR%\previews" >nul 2>nul
if exist "%SRC_DIR%\%BUILD_DIR%\.check-refs-cache.json" del /q "%SRC_DIR%\%BUILD_DIR%\.check-refs-cache.json" >nul 2>nul
if exist "%SRC_DIR%\%BUILD_DIR%\check-refs-report.md" del /q "%SRC_DIR%\%BUILD_DIR%\check-refs-report.md" >nul 2>nul
if exist "%SRC_DIR%\%BUILD_DIR%\check-refs-claims.md" del /q "%SRC_DIR%\%BUILD_DIR%\check-refs-claims.md" >nul 2>nul
echo Limpeza total concluida.
goto :eof

:help
echo ========================================================
echo  Opcoes do script make.bat:
echo ========================================================
echo   .\make.bat build           - Compila o LaTeX gerando o PDF final de forma enxuta.
echo   .\make.bat figures         - Compila os diagramas .mmd em PDF em src\figuras\
echo   .\make.bat check           - Executa o diagnostico de build, layout, geometria do PDF e ABNT.
echo   .\make.bat check-refs      - Audita DOIs, retratacoes e afirmacoes (--claims / --strict / --md).
echo   .\make.bat doctor          - Verifica todas as dependencias (LaTeX, Biber, Perl, Node, Poppler, Beamer).
echo   .\make.bat preview         - Renderiza paginas do PDF em PNG (ex: .\make.bat preview 14 ou --issues).
echo   .\make.bat slides          - Compila os slides SEM notas em slides\build\apresentacao\apresentacao.pdf.
echo   .\make.bat slides-notas    - Compila os slides COM notas em slides\build\notas\apresentacao-notas.pdf (secondscreen^|intercalado).
echo   .\make.bat slides-check    - Audita slides Beamer (--normal^|--notas^|--secondscreen^|--intercalado^|--all^|--strict).
echo   .\make.bat slides-roteiro  - Gera roteiro de fala em slides\build\roteiro-fala.md.
echo   .\make.bat slides-all      - Executa slides -^> slides-notas -^> slides-check -^> slides-roteiro -^> slides-clean.
echo   .\make.bat slides-clean    - Remove auxiliares e previews de ambos os builds (preserva PDFs, midias e roteiro).
echo   .\make.bat slides-cleanall - Remove toda a pasta slides\build\ (preserva slides\resources\).
echo   .\make.bat portal          - Gera o portal web interativo em public\ (GitHub Pages).
echo   .\make.bat diff            - Exibe word-diff por secao e gera relatorio visual (--html / --md).
echo   .\make.bat add-ref         - Importa referencia ABNT via DOI para src\referencias.bib.
echo   .\make.bat init            - Assistente de inicio (TCC 1 projeto ou TCC 2 final + README).
echo   .\make.bat banca           - Ecossistema da banca (init, fetch, import-lattes, sync, crossref).
echo   .\make.bat update          - Atualiza o template com seguranca (--auto / --dry-run / --prune-backups).
echo   .\make.bat all             - Executa figures -^> build -^> clean (pipeline completo)
echo   .\make.bat clean           - Remove arquivos temporarios (.aux, .log, etc) e previews.
echo   .\make.bat cleanall        - Remove todos os arquivos gerados (incluindo .pdf e previews).
echo   .\make.bat help            - Exibe esta mensagem de ajuda.
echo ========================================================
goto :eof
