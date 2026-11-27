@echo off
setlocal
cd /d "%~dp0"
title Aetheria - Estudo de arte procedural
echo.
echo AETHERIA - BOSQUE DE FORMAS
echo.
echo A demonstracao sera aberta automaticamente no navegador.
echo A porta inicial e 5180. Se estiver ocupada, outra sera escolhida.
echo Se o navegador nao abrir, use o endereco "Local" mostrado abaixo
echo e acrescente /procedural-art.html ao final.
echo.
echo Mantenha esta janela aberta enquanto usar a demonstracao.
echo Para encerrar, pressione Ctrl+C.
echo.
call "%~dp0pnpm.cmd" --filter @aetheria/client exec vite --mode art-study
echo.
echo O servidor foi encerrado. Se houve erro, consulte a mensagem acima.
pause
