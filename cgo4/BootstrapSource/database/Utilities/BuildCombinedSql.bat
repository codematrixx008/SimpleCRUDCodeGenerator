@echo off
setlocal EnableExtensions
node "%~dp0..\..\scripts\rebuild-combined.mjs"
exit /b %ERRORLEVEL%
