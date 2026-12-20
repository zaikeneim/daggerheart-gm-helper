param(
  [ValidateRange(1, 65535)]
  [int]$Porta = 5173,
  [switch]$SenzaAprire
)

$ErrorActionPreference = 'Stop'
$progetto = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$nome = 'Cuore della Tavola'
$indirizzo = "http://127.0.0.1:$Porta/"
$mutex = [Threading.Mutex]::new($false, "Local\CuoreDellaTavola.Sviluppo.$Porta")
$proprietario = $false
$server = $null

function Test-AppReady {
  try {
    $risposta = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri ($indirizzo + 'manifest.webmanifest')
    $manifesto = [Text.Encoding]::UTF8.GetString($risposta.RawContentStream.ToArray()) | ConvertFrom-Json
    return $manifesto.name -eq $nome
  } catch {
    return $false
  }
}

function Wait-AppReady($processo) {
  $scadenza = [DateTime]::UtcNow.AddSeconds(25)
  do {
    if (Test-AppReady) { return }
    if ($processo -and $processo.HasExited) { break }
    Start-Sleep -Milliseconds 150
  } while ([DateTime]::UtcNow -lt $scadenza)
  throw "Impossibile avviare $nome sulla porta $Porta. Verifica che la porta sia libera e che Vite sia installato."
}

function Open-App {
  $programmi = [Environment]::GetFolderPath('Programs')
  $shell = New-Object -ComObject WScript.Shell
  # Il collegamento creato da Firefox conserva l'identità dell'app e il profilo che la possiede.
  foreach ($file in Get-ChildItem -LiteralPath $programmi -Filter "$nome*.lnk" -Recurse -File) {
    $link = $shell.CreateShortcut($file.FullName)
    if ([IO.Path]::GetFileName($link.TargetPath) -ieq 'firefox.exe' -and
        $link.Arguments -match '\s?"?-taskbar-tab"?\s' -and
        $link.Arguments.Contains('"' + $indirizzo + '"')) {
      Start-Process -FilePath $file.FullName
      return
    }
  }
  Start-Process $indirizzo
}

function Wait-AppClosed($processo) {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $root = [Windows.Automation.AutomationElement]::RootElement
  $property = [Windows.Automation.AutomationElement]::ClassNameProperty
  $firefox = [Windows.Automation.PropertyCondition]::new($property, 'MozillaWindowClass')
  $chromium = [Windows.Automation.PropertyCondition]::new($property, 'Chrome_WidgetWin_1')
  $browsers = [Windows.Automation.OrCondition]::new($firefox, $chromium)
  $scadenza = [DateTime]::UtcNow.AddMinutes(1)
  while (-not $processo.WaitForExit(3000)) {
    $finestre = $root.FindAll([Windows.Automation.TreeScope]::Children, $browsers)
    foreach ($finestra in $finestre) {
      try {
        if ($finestra.Current.Name -like "*$nome*" -or $finestra.Current.Name -like '*Schermo giocatori*') {
          $scadenza = [DateTime]::UtcNow.AddMinutes(1)
          break
        }
      } catch [Windows.Automation.ElementNotAvailableException] {
        # La finestra è stata chiusa durante il controllo.
      }
    }
    if ([DateTime]::UtcNow -ge $scadenza) { return }
  }
}

try {
  try { $proprietario = $mutex.WaitOne(0) }
  catch [Threading.AbandonedMutexException] { $proprietario = $true }
  if (-not $proprietario) {
    Wait-AppReady
    if (-not $SenzaAprire) { Open-App }
    return
  }

  if (-not (Test-AppReady)) {
    $vite = Join-Path $progetto 'node_modules\vite\bin\vite.js'
    if (-not (Test-Path -LiteralPath $vite -PathType Leaf)) { throw "Dipendenze mancanti. Esegui npm install nella cartella del progetto." }
    $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    $server = Start-Process -FilePath $node -WorkingDirectory $progetto -ArgumentList "`"$vite`" --host 127.0.0.1 --port $Porta --strictPort" -WindowStyle Hidden -PassThru
    Wait-AppReady $server
  }

  if ($SenzaAprire) {
    if ($server) { $server.WaitForExit() }
  } else {
    Open-App
    if ($server) { Wait-AppClosed $server }
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  if (-not $SenzaAprire) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, $nome)
  }
  exit 1
} finally {
  if ($server) {
    if (-not $server.HasExited) { $server.Kill() }
    $server.Dispose()
  }
  if ($proprietario) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}
