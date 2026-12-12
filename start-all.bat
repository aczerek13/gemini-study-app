@echo off
title Gemini Akademia AI - Launcher
echo Uruchamianie serwera Gemini Study API (port 4000)...
start "Gemini Study Server" cmd /k "cd /d "%~dp0server" && npm.cmd run dev"

echo Uruchamianie aplikacji mobilnej Expo...
start "Gemini Akademia Mobile (Expo)" cmd /k "cd /d "%~dp0mobile" && npm.cmd start"

echo Gotowe! Zeskanuj kod QR w aplikacji Expo Go na telefonie lub nacisnij 'w' w oknie Expo, aby otworzyc podglad Web.
