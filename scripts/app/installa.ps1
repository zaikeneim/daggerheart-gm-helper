<#
  Installa Cuore della Tavola per l'utente di Windows corrente, staccata dalla cartella del progetto.

  1. Compila l'ultima versione committata (HEAD) in una cartella temporanea: le modifiche non
     committate, comprese quelle di altre sessioni in corso, non entrano nell'app installata.
  2. Copia l'app, il server locale e il disinstallatore in -Destinazione.
  3. Crea i collegamenti sul Desktop e nel menu Start e la voce in «App installate» di Windows.

  Rilanciarlo aggiorna l'installazione: all'avvio successivo l'app propone «Aggiorna».
  Serve Node.js solo qui, per la compilazione; l'app installata usa soltanto Windows ed Edge.
#>
param(
  [string]$Destinazione = (Join-Path $env:LOCALAPPDATA 'Programs\Cuore della Tavola'),
  [int]$Porta = 47821,
  # per le prove: niente collegamenti, niente voce in «App installate», niente finestra
  [switch]$SoloFile
)

$ErrorActionPreference = 'Stop'
$progetto = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$nome = 'Cuore della Tavola'
$chiaveDisinstalla = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\CuoreDellaTavola'

function Step([string]$testo) { Write-Host "- $testo" }

function Stop-InstalledServer([string]$cartella) {
  $script = Join-Path $cartella 'server.ps1'
  Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" |
    Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($script, [StringComparison]::OrdinalIgnoreCase) -ge 0 } |
    ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName Terminate | Out-Null }
}

function New-Shortcut([string]$percorso, [string]$cartella) {
  $shell = New-Object -ComObject WScript.Shell
  $server = Join-Path $cartella 'server.ps1'
  if (Test-Path -LiteralPath $percorso) {
    $vecchio = $shell.CreateShortcut($percorso)
    if ($vecchio.Arguments.IndexOf($server, [StringComparison]::OrdinalIgnoreCase) -lt 0) {
      # un collegamento con lo stesso nome ma un'altra destinazione (di solito la versione di sviluppo, con i suoi dati): si conserva rinominato
      $etichetta = if ($vecchio.TargetPath -like '*Avvia Cuore della Tavola.cmd') { 'sviluppo' } else { 'precedente' }
      $base = [IO.Path]::GetFileNameWithoutExtension($percorso)
      $nuovo = Join-Path (Split-Path -Parent $percorso) "$base ($etichetta).lnk"
      for ($i = 2; Test-Path -LiteralPath $nuovo; $i++) { $nuovo = Join-Path (Split-Path -Parent $percorso) "$base ($etichetta $i).lnk" }
      Move-Item -LiteralPath $percorso -Destination $nuovo
      Step "collegamento esistente conservato come «$([IO.Path]::GetFileNameWithoutExtension($nuovo))»"
    }
  }
  $link = $shell.CreateShortcut($percorso)
  $link.TargetPath = Join-Path $env:SystemRoot 'System32\conhost.exe'
  # conhost senza finestra: nessuna console visibile, apre solo la finestra dell'app
  $link.Arguments = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$server`" -Apri -Porta $Porta"
  $link.WorkingDirectory = $cartella
  $link.IconLocation = "$(Join-Path $cartella 'app\cuore-della-tavola.ico'),0"
  $link.Description = 'Compagno di tavolo per il Game Master di Daggerheart'
  $link.Save()
}

Write-Host "Installazione di $nome"

# 1. versione da installare
Push-Location $progetto
try {
  $commit = (git rev-parse --short HEAD)
  if ($LASTEXITCODE -ne 0) { throw 'Questa cartella non è un repository git: impossibile scegliere la versione da installare.' }
  $data = (git log -1 --format=%cs)
  $modifiche = @(git status --porcelain).Count
} finally {
  Pop-Location
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Serve Node.js per compilare l''app: installalo da https://nodejs.org e riprova.' }
if (-not (Test-Path (Join-Path $progetto 'node_modules\vite\bin\vite.js'))) { throw 'Mancano le dipendenze: esegui prima «npm install» nella cartella del progetto.' }
Step "versione $commit del $data"
if ($modifiche -gt 0) { Step "$modifiche file con modifiche non committate restano fuori dall'installazione" }

# 2. compilazione in una cartella temporanea
$lavoro = Join-Path ([IO.Path]::GetTempPath()) ('cuore-della-tavola-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$sorgenti = Join-Path $lavoro 'sorgenti'
$moduli = Join-Path $sorgenti 'node_modules'
New-Item -ItemType Directory -Force -Path $sorgenti | Out-Null
try {
  Step 'compilazione'
  $archivio = Join-Path $lavoro 'sorgenti.tar'
  git -C $progetto archive --format=tar -o $archivio HEAD
  if ($LASTEXITCODE -ne 0) { throw 'git archive non riuscito' }
  # il tar di Windows: quello di Git leggerebbe «C:» come nome di un server remoto
  & (Join-Path $env:SystemRoot 'System32\tar.exe') -xf $archivio -C $sorgenti
  if ($LASTEXITCODE -ne 0) { throw 'Estrazione dei sorgenti non riuscita' }
  # le dipendenze del progetto, senza copiarle
  New-Item -ItemType Junction -Path $moduli -Target (Join-Path $progetto 'node_modules') | Out-Null
  Push-Location $sorgenti
  try {
    & node (Join-Path $progetto 'node_modules\vite\bin\vite.js') build --logLevel error
    if ($LASTEXITCODE -ne 0) { throw 'Compilazione non riuscita' }
  } finally {
    Pop-Location
  }
  $dist = Join-Path $sorgenti 'dist'
  if (-not (Test-Path (Join-Path $dist 'sw.js'))) { throw 'La compilazione non ha prodotto il service worker' }

  # 3. copia nella cartella dell'app
  Step "copia in $Destinazione"
  New-Item -ItemType Directory -Force -Path $Destinazione | Out-Null
  $destAssoluta = [IO.Path]::GetFullPath($Destinazione).TrimEnd('\')
  if ((Get-Item -LiteralPath $Destinazione).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'La destinazione non può essere un collegamento o una junction.' }
  $app = Join-Path $Destinazione 'app'
  $nuovaApp = Join-Path $destAssoluta ('app.nuova-' + [Guid]::NewGuid().ToString('N'))
  $vecchiaApp = Join-Path $destAssoluta ('app.precedente-' + [Guid]::NewGuid().ToString('N'))
  foreach ($target in @($app, $nuovaApp, $vecchiaApp)) {
    if (-not [IO.Path]::GetFullPath($target).StartsWith($destAssoluta + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Percorso di installazione fuori dalla destinazione prevista.' }
    if ((Test-Path -LiteralPath $target) -and ((Get-Item -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'La cartella dell''app non può essere una junction.' }
  }
  try {
    Copy-Item -LiteralPath $dist -Destination $nuovaApp -Recurse
    if (-not (Test-Path -LiteralPath (Join-Path $nuovaApp 'index.html')) -or -not (Test-Path -LiteralPath (Join-Path $nuovaApp 'sw.js'))) { throw 'Copia incompleta: la versione installata resta intatta.' }
    Stop-InstalledServer $Destinazione
    if (Test-Path -LiteralPath $app) { Rename-Item -LiteralPath $app -NewName ([IO.Path]::GetFileName($vecchiaApp)) }
    try { Rename-Item -LiteralPath $nuovaApp -NewName 'app' }
    catch {
      if ((Test-Path -LiteralPath $vecchiaApp) -and -not (Test-Path -LiteralPath $app)) { Rename-Item -LiteralPath $vecchiaApp -NewName 'app' }
      throw
    }
    if (Test-Path -LiteralPath $vecchiaApp) { Remove-Item -LiteralPath $vecchiaApp -Recurse -Force }
  } finally {
    if (Test-Path -LiteralPath $nuovaApp) { Remove-Item -LiteralPath $nuovaApp -Recurse -Force }
  }
  foreach ($file in 'server.ps1', 'disinstalla.ps1') { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $Destinazione -Force }
  $avvio = "@echo off`r`nstart `"`" `"%SystemRoot%\System32\conhost.exe`" --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"%~dp0server.ps1`" -Apri -Porta $Porta`r`n"
  [IO.File]::WriteAllText((Join-Path $Destinazione "$nome.cmd"), $avvio, [Text.Encoding]::ASCII)
  # fuori dalla cartella prima di cancellarla: Windows non elimina la cartella corrente di un processo
  $togli = "@echo off`r`ncd /d `"%TEMP%`"`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -File `"%~dp0disinstalla.ps1`" & exit /b`r`n"
  [IO.File]::WriteAllText((Join-Path $Destinazione "Disinstalla $nome.cmd"), $togli, [Text.Encoding]::ASCII)
  $leggimi = @"
$nome, versione $commit del $data

Avvio: collegamento «$nome» sul Desktop o nel menu Start, oppure «$nome.cmd» in questa cartella.
L'app si apre in una finestra di Microsoft Edge all'indirizzo http://localhost:$Porta/
Un piccolo server locale (PowerShell) serve i file solo a questo PC e si chiude da solo dopo
10 minuti senza richieste: l'app resta utilizzabile anche senza, dalla cache del browser.

I dati (PG, campagne, manuali importati) restano in Edge, legati a http://localhost:$Porta.
Esporta un backup ogni tanto da «Dati e backup». Per portare qui i dati di un'altra copia
dell'app: nella vecchia «Esporta backup completo», qui «Ripristina backup…». I manuali PDF
e le carte stampabili non sono nel backup: importali di nuovo.

Aggiornamento: rilancia «Installa Cuore della Tavola.cmd» dalla cartella del progetto.
Disinstallazione: «Disinstalla $nome.cmd» qui, oppure Impostazioni › App installate.
I dati salvati in Edge non vengono cancellati dalla disinstallazione.
"@
  [IO.File]::WriteAllText((Join-Path $Destinazione 'LEGGIMI.txt'), $leggimi, (New-Object Text.UTF8Encoding $true))

  # 4. collegamenti e voce in «App installate»
  if (-not $SoloFile) {
    Step 'collegamenti sul Desktop e nel menu Start'
    New-Shortcut (Join-Path ([Environment]::GetFolderPath('Desktop')) "$nome.lnk") $Destinazione
    New-Shortcut (Join-Path ([Environment]::GetFolderPath('Programs')) "$nome.lnk") $Destinazione
    $dimensione = [int]((Get-ChildItem -LiteralPath $Destinazione -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1KB)
    New-Item -Path $chiaveDisinstalla -Force | Out-Null
    $voci = @{
      DisplayName = $nome
      DisplayVersion = $commit
      Publisher = 'Cuore della Tavola'
      DisplayIcon = (Join-Path $Destinazione 'app\cuore-della-tavola.ico')
      InstallLocation = $Destinazione
      UninstallString = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $Destinazione 'disinstalla.ps1')`""
    }
    foreach ($voce in $voci.GetEnumerator()) { New-ItemProperty -Path $chiaveDisinstalla -Name $voce.Key -Value $voce.Value -PropertyType String -Force | Out-Null }
    foreach ($voce in @{ NoModify = 1; NoRepair = 1; EstimatedSize = $dimensione }.GetEnumerator()) { New-ItemProperty -Path $chiaveDisinstalla -Name $voce.Key -Value $voce.Value -PropertyType DWord -Force | Out-Null }
  }
} finally {
  # prima il collegamento alle dipendenze, così la pulizia non entra nei node_modules del progetto
  if (Test-Path -LiteralPath $moduli) { [IO.Directory]::Delete($moduli) }
  if (-not (Test-Path -LiteralPath $moduli)) { Remove-Item -LiteralPath $lavoro -Recurse -Force -ErrorAction SilentlyContinue }
  else { Write-Warning "Cartella temporanea non rimossa: $lavoro" }
}

Write-Host ''
Write-Host "$nome è installata in $Destinazione"
if (-not $SoloFile) {
  Write-Host "Si apre dal collegamento «$nome» sul Desktop o nel menu Start."
  Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\conhost.exe') -ArgumentList '--headless', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$(Join-Path $Destinazione 'server.ps1')`"", '-Apri', '-Porta', $Porta
}
