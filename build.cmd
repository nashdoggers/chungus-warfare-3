@echo off
rem Builds build\winmm.dll and build\ChungusWarfare3.exe (the launcher) and runs the tests. Needs Visual Studio or its Build Tools with C++ (any recent version).
rem   build.cmd            build and test
rem   build.cmd install    the same, then copies the DLL into the two test copies named in local\game.json
rem   build.cmd public     the same, but the launcher is the one for everybody, in build\public: without the group's logo, without the missions nobody has tried
rem Warnings count as errors. A part of the mod (see src\modules.c) without a file is left out. One that does not build
rem is left out too, so that the others can go on, but then the exit code is 2.
setlocal
cd /d "%~dp0"
if not exist build md build

rem One build at a time: this handle keeps build\lock open until we are done, and Windows closes it if we die.
set "GOT="
set /a TRIES=0
:again
(
  set GOT=1
  call :main %*
) 9>build\lock
if defined GOT exit /b %RC%
set /a TRIES+=1
if %TRIES% geq 60 echo Another build has been running for 2 minutes. Gave up. & exit /b 3
ping -n 3 127.0.0.1 >nul
goto again

:main
set RC=1
if /i "%VSCMD_ARG_TGT_ARCH%"=="x64" goto tools_ready
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "VSROOT="
if exist "%VSWHERE%" for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSROOT=%%i"
if not defined VSROOT echo No Visual C++ tools found. & exit /b
rem (vcvars64 looks for vswhere on the PATH)
set "PATH=%PATH%;%ProgramFiles(x86)%\Microsoft Visual Studio\Installer"
call "%VSROOT%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b
:tools_ready

if exist build\obj rd /s /q build\obj
if exist build\test rd /s /q build\test
md build\obj build\test || exit /b

set "CC=cl /nologo /std:c17 /utf-8 /W4 /WX /O2 /MT /Zi /Zo /GS /Gy /Fdbuild\obj\ /Fobuild\obj\"
set "LD=/link /nologo /WX /INCREMENTAL:NO /OPT:REF /OPT:ICF /PDBALTPATH:%%_PDB%%"
set "CORE=src\main.c src\mod.c src\proxy.c src\log.c src\crash.c src\hook.c src\x64len.c src\game.c src\commands.c src\delta.c"

echo [1/4] the core
ml64 /nologo /W3 /WX /c /Fobuild\obj\winmm_stubs.obj src\winmm_stubs.asm || exit /b
%CC% /c %CORE% || exit /b

echo [2/4] the parts of the mod, and winmm.dll
set PARTLIST="gates GATES" "lan LAN" "launch LAUNCH" "briefing BRIEFING" "films FILMS" "scripts SCRIPTS" "sight SIGHT" "bodies BODIES" "sync SYNC" "input INPUT" "saves SAVES" "parts PARTS" "pilot PILOT"
set "WITHOUT="
set "BROKEN="
for %%p in (%PARTLIST%) do call :missing %%~p
rem A part that uses another one checks CW3_NO_<NAME>. So when one turns out broken, the others are compiled again without it.
:parts_again
set "PARTS="
set "AGAIN="
for %%p in (%PARTLIST%) do call :part %%~p
if defined AGAIN goto parts_again
%CC% /LD src\modules.c %WITHOUT% build\obj\main.obj build\obj\mod.obj build\obj\proxy.obj build\obj\log.obj build\obj\crash.obj build\obj\hook.obj ^
  build\obj\x64len.obj build\obj\game.obj build\obj\commands.obj build\obj\delta.obj build\obj\winmm_stubs.obj %PARTS% ^
  /Febuild\obj\winmm.dll %LD% /DEF:src\winmm.def /IMPLIB:build\obj\winmm_ours.lib >build\obj\link.txt
if not errorlevel 1 goto linked
type build\obj\link.txt
for %%p in (%PARTLIST%) do call :blame %%~p
if defined AGAIN goto parts_again
exit /b
:linked

echo [3/4] tests
ml64 /nologo /W3 /WX /c /Fobuild\obj\test_targets.obj src\test\test_targets.asm || exit /b
%CC% src\test\test_hook.c src\hook.c src\x64len.c src\log.c src\crash.c src\commands.c build\obj\test_targets.obj ^
  /Febuild\test\test_hook.exe %LD% || exit /b
%CC% src\test\test_mod.c src\game.c src\hook.c src\x64len.c src\log.c ^
  /Febuild\test\test_mod.exe %LD% || exit /b
%CC% src\test\test_delta.c /Febuild\test\test_delta.exe %LD% || exit /b
%CC% src\test\test_log.c /Febuild\test\test_log.exe %LD% || exit /b
%CC% src\test\test_scripts.c /Febuild\test\test_scripts.exe %LD% || exit /b
%CC% src\test\test_input.c /Febuild\test\test_input.exe %LD% || exit /b
%CC% src\test\test_pilot.c /Febuild\test\test_pilot.exe %LD% || exit /b
%CC% src\test\test_sight.c /Febuild\test\test_sight.exe %LD% || exit /b
%CC% src\test\test_launch.c /Febuild\test\test_launch.exe %LD% || exit /b
%CC% src\test\test_parts.c /Febuild\test\test_parts.exe %LD% || exit /b
%CC% src\test\test_setup.c /Febuild\test\test_setup.exe %LD% || exit /b
%CC% src\test\test_change.c /Febuild\test\test_change.exe %LD% || exit /b
rem These play both PCs: the file is compiled once for each, and once as the test itself.
call :two_copies test_lan COPY || exit /b
call :two_copies test_sync SIDE || exit /b
call :two_copies test_saves COPY || exit /b
call :two_copies test_briefing COPY || exit /b
call :two_copies test_films COPY || exit /b
%CC% src\test\test_proxy.c /Febuild\test\other.exe %LD% winmm.lib || exit /b
copy /y build\test\other.exe build\test\iw5sp.exe >nul || exit /b

echo [4/4] running the tests
build\test\test_delta.exe || exit /b
build\test\test_setup.exe || exit /b
build\test\test_input.exe || exit /b
build\test\test_pilot.exe || exit /b
build\test\test_sight.exe || exit /b
build\test\test_parts.exe || exit /b
build\test\test_log.exe || exit /b
rd /s /q build\test\cw3coop
build\test\test_scripts.exe || exit /b
for %%s in (sync saves) do if not exist build\%%s-test md build\%%s-test
for %%t in (lan sync change saves launch briefing films) do (build\test\test_%%t.exe >build\obj\%%t.txt || (type build\obj\%%t.txt & exit /b 1)) & findstr /r /c:" 0 failed" build\obj\%%t.txt || exit /b 1
build\test\test_mod.exe || exit /b
rd /s /q build\test\cw3coop
build\test\test_hook.exe || exit /b
rd /s /q build\test\cw3coop
copy /y build\obj\winmm.dll build\test\winmm.dll >nul || exit /b
build\test\other.exe || exit /b
build\test\iw5sp.exe || exit /b
copy /y build\obj\winmm.dll build\winmm.dll >nul || exit /b
copy /y build\obj\winmm.pdb build\winmm.pdb >nul

rem The launcher. The mod itself works without it, so a mistake here does not stop the others.
rem Without the picture of the group's logo (or its icon) the launcher is always the public one.
md build\obj\launcher
set "LAUNCHER=build\ChungusWarfare3.exe"
set "LOOK="
if not exist src\launcher\logo.png set "LOOK=/DCW3_PUBLIC"
if not exist src\launcher\launcher.ico set "LOOK=/DCW3_PUBLIC"
if /i "%~1"=="public" set "LOOK=/DCW3_PUBLIC" & set "LAUNCHER=build\public\ChungusWarfare3.exe" & if not exist build\public md build\public
if defined LOOK echo   launcher: the public one, without the logo
rc /nologo %LOOK% /fo build\obj\launcher\launcher.res src\launcher\launcher.rc || goto no_launcher
cl /nologo /std:c17 /utf-8 /W4 /WX /O2 /MT /Zi /GS /Gy /DUNICODE /D_UNICODE %LOOK% /Fdbuild\obj\launcher\ /Fobuild\obj\launcher\ src\launcher\*.c build\obj\launcher\launcher.res ^
  /Febuild\obj\ChungusWarfare3.exe %LD% /SUBSYSTEM:WINDOWS /DEPENDENTLOADFLAG:0x800 || goto no_launcher
copy /y build\obj\ChungusWarfare3.exe %LAUNCHER% >nul && goto launcher_done
:no_launcher
set "BROKEN=%BROKEN% launcher"
:launcher_done

if /i not "%~1"=="install" goto built
rem Without its first part the mod would let the game go online.
echo %BROKEN% | findstr /c:" gates " >nul && (echo Not installed: the part that keeps the game offline is broken. & exit /b)
call :install A || exit /b
call :install B || exit /b
:built
echo Done: build\winmm.dll and %LAUNCHER%
if defined BROKEN echo WARNING: left out because they do not build:%BROKEN%
set RC=0
if defined BROKEN set RC=2
exit /b

:missing
if exist src\%1.c exit /b
echo   %1: not there yet, left out
set "WITHOUT=%WITHOUT% /DCW3_NO_%2"
exit /b

rem Which part does not link? Usually it calls something another part does not have.
:blame
findstr /b /i /r /c:"%1\.obj : error" /c:"%1_[a-z0-9_]*\.obj : error" build\obj\link.txt >nul || exit /b
echo   %1: DOES NOT LINK, left out
call :leave_out %1 %2
exit /b

:leave_out
set "WITHOUT=%WITHOUT% /DCW3_NO_%2"
set "BROKEN=%BROKEN% %1"
set "AGAIN=1"
exit /b

rem Compiles src\<name>.c and src\<name>_*.c. The objects of a part get a folder of their own.
:part
if not exist src\%1.c exit /b
echo %BROKEN% | findstr /c:" %1 " >nul && exit /b
if exist build\obj\%1 rd /s /q build\obj\%1
md build\obj\%1
set "FILES=src\%1.c"
if exist src\%1_*.c set "FILES=%FILES% src\%1_*.c"
cl /nologo /c /std:c17 /utf-8 /W4 /WX /O2 /MT /Zi /Zo /GS /Gy %WITHOUT% /Fdbuild\obj\%1\ /Fobuild\obj\%1\ %FILES% >build\obj\%1\messages.txt
if errorlevel 1 (
  type build\obj\%1\messages.txt
  echo   %1: DOES NOT COMPILE, left out
  call :leave_out %1 %2
  exit /b
)
echo   %1: in
set "PARTS=%PARTS% build\obj\%1\*.obj"
exit /b

:install
set "COPY="
for /f "delims=" %%i in ('node -p "require('./local/game.json').copies.%1"') do set "COPY=%%i"
if not defined COPY echo local\game.json does not name copy %1. & exit /b 1
set "COPY=%COPY:/=\%"
if not "%COPY:steamapps=%"=="%COPY%" echo Copy %1 is inside a Steam library. Never install there. & exit /b 1
if not exist "%COPY%\iw5sp.exe" echo Copy %1 has no iw5sp.exe. & exit /b 1
copy /y build\winmm.dll "%COPY%\winmm.dll" >nul || (echo Copy %1: the DLL is in use. Is the game running? & exit /b 1)
echo Installed in copy %1.
exit /b 0

:two_copies
cl /nologo /c /std:c17 /utf-8 /W4 /WX /O2 /MT /Zi /Zo /D%2=0 src\test\%1.c /Fdbuild\obj\ /Fobuild\obj\%1_0.obj || exit /b
cl /nologo /c /std:c17 /utf-8 /W4 /WX /O2 /MT /Zi /Zo /D%2=1 src\test\%1.c /Fdbuild\obj\ /Fobuild\obj\%1_1.obj || exit /b
%CC% src\test\%1.c build\obj\%1_0.obj build\obj\%1_1.obj /Febuild\test\%1.exe %LD%
exit /b
