@echo off
setlocal enabledelayedexpansion

set "JAVAC_CMD="
if defined JAVA_HOME (
    if exist "%JAVA_HOME%\bin\javac.exe" (
        set "JAVAC_CMD=%JAVA_HOME%\bin\javac.exe"
    )
)
if not defined JAVAC_CMD (
    for %%i in (javac.exe) do set "JAVAC_CMD=%%~$PATH:i"
)
if not defined JAVAC_CMD (
    echo Error: javac.exe not found. Please install JDK 17+ or set JAVA_HOME.
    exit /b 1
)

if exist out rmdir /s /q out
mkdir out
if exist sources.txt del /q sources.txt
for /r src\main\java %%f in (*.java) do (
    set "SRC_LINE=%%f"
    echo "!SRC_LINE:\=/!" >> sources.txt
)

"%JAVAC_CMD%" --release 17 -encoding UTF-8 -cp "lib/*" -d out @sources.txt
if errorlevel 1 (
    del /q sources.txt 2>nul
    echo Build failed.
    exit /b 1
)
del /q sources.txt 2>nul

xcopy /y /e /i src\main\resources\* out\ >nul
echo Build succeeded.
