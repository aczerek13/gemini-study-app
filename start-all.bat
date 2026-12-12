@echo off
title wezmnienaucz - Launcher
echo Uruchamianie serwera wezmnienaucz API (port 4000)...
start "wezmnienaucz Server" cmd /k "cd /d "%~dp0server" && npm.cmd run dev"

echo Uruchamianie aplikacji mobilnej Expo (wezmnienaucz)...
start "wezmnienaucz Mobile (Expo)" cmd /k "cd /d "%~dp0mobile" && npm.cmd start"

echo Gotowe! Zeskanuj kod QR w aplikacji Expo Go na telefonie lub nacisnij 'w' w oknie Expo, aby otworzyc podglad Web.
