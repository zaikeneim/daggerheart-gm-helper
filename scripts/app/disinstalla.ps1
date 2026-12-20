<#
  Disinstalla Cuore della Tavola: collegamenti, voce in «App installate» e cartella dell'app.
  I dati salvati in Edge (http://localhost:47821) restano: si tolgono da Edge, Impostazioni ›
  Cookie e autorizzazioni sito › Gestisci ed elimina cookie e dati del sito.
#>
param([switch]$SenzaConferma)

$ErrorActionPreference = 'Stop'
$cartella = $PSScriptRoot
$nome = 'Cuore della Tavola'

if (-not (Test-Path -LiteralPath (Join-Path $cartella 'app\index.html'))) {
  Write-Host "Questa cartella non contiene $nome installata: nulla da fare."
  exit 1
}
if (-not $SenzaConferma) {
  $risposta = Read-Host "Disinstallare $nome da $cartella? I dati salvati nel browser restano. (s/n)"
  if ($risposta -notmatch '^[sS]') { exit 0 }
}

$script = Join-Path $cartella 'server.ps1'
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($script, [StringComparison]::OrdinalIgnoreCase) -ge 0 } |
  ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null }

# solo i collegamenti creati dall'installazione di questa cartella: quelli della versione di sviluppo restano
$shell = New-Object -ComObject WScript.Shell
foreach ($link in (Join-Path ([Environment]::GetFolderPath('Desktop')) "$nome.lnk"), (Join-Path ([Environment]::GetFolderPath('Programs')) "$nome.lnk")) {
  if ((Test-Path -LiteralPath $link) -and $shell.CreateShortcut($link).Arguments.IndexOf($script, [StringComparison]::OrdinalIgnoreCase) -ge 0) { Remove-Item -LiteralPath $link -Force }
}
$chiave = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\CuoreDellaTavola'
if (Test-Path $chiave) {
  # la voce si toglie solo se indica proprio questa cartella
  if ((Get-ItemProperty $chiave).InstallLocation -eq $cartella) { Remove-Item -Path $chiave -Force }
}

Set-Location ([IO.Path]::GetTempPath())
[Environment]::CurrentDirectory = [IO.Path]::GetTempPath()
Remove-Item -LiteralPath $cartella -Recurse -Force
Write-Host "$nome è stata disinstallata."
if (-not $SenzaConferma) { Read-Host 'Premi Invio per chiudere' | Out-Null }
