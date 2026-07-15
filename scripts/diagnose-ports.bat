@echo off
REM PetR&D 端口占用诊断(瘦包装,逻辑在 diagnose-ports.ps1)。
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnose-ports.ps1"
