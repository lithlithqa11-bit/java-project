@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

call build.bat
if errorlevel 1 exit /b 1

set "JAVA_CMD="
if defined JAVA_HOME (
    if exist "%JAVA_HOME%\bin\java.exe" (
        set "JAVA_CMD=%JAVA_HOME%\bin\java.exe"
    )
)
if not defined JAVA_CMD (
    for /d %%d in ("C:\Program Files\Java\jdk*") do (
        set "DIRNAME=%%~nxd"
        if not "!DIRNAME:jdk1.8=!"=="!DIRNAME!" (
            rem skip Java 8
        ) else if exist "%%d\bin\java.exe" (
            set "JAVA_CMD=%%d\bin\java.exe"
        )
    )
)
if not defined JAVA_CMD (
    for %%i in (java.exe) do set "JAVA_CMD=%%~$PATH:i"
)
if not defined JAVA_CMD (
    echo Error: Java 17+ was not found. Please install JDK 17+ or set JAVA_HOME.
    exit /b 1
)

echo Starting Clinic Management System...
"%JAVA_CMD%" --enable-native-access=ALL-UNNAMED -cp "out;lib/*" com.clinic.Main %*
if errorlevel 1 (
    echo Application exited with an error.
    if "%~1"=="" pause
    exit /b 1
)
