# Puts a "Solitaire Lounge" shortcut on the Windows desktop that starts the
# game from this checkout (see launch.pyw). Run it again after moving the
# folder or reinstalling Python.
#
#   powershell -ExecutionPolicy Bypass -File tools\desktop\install-shortcut.ps1

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = (Resolve-Path (Join-Path $here '..\..')).Path

$pythonw = (Get-Command pythonw.exe -ErrorAction SilentlyContinue).Source
if (-not $pythonw) { $pythonw = (Get-Command pyw.exe -ErrorAction SilentlyContinue).Source }
if (-not $pythonw) { throw 'Python was not found. Install it from python.org, then run this again.' }

$desktop = [Environment]::GetFolderPath('Desktop')
$link = Join-Path $desktop 'Solitaire Lounge.lnk'

$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($link)
$s.TargetPath = $pythonw
$s.Arguments = '"' + (Join-Path $here 'launch.pyw') + '"'
$s.WorkingDirectory = $root
$s.IconLocation = (Join-Path $here 'solitaire.ico') + ',0'
$s.Description = 'Play Solitaire Lounge'
$s.Save()

Write-Output "Shortcut created: $link"
